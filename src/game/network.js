// Co-op networking built on PeerJS (WebRTC data + optional voice).
// The host is authoritative for enemies, drops, scene changes and shared world flags.
// Clients connect directly to the host with a short room code. A lightweight mesh of data
// connections between clients exists only so voice calls can reach every party member.

import Peer from 'peerjs';
import { normalizeCode, uid } from '../core/utils.js';

export const PEER_PREFIX = 'emberleaf-v1-';

export function peerIdFor(code) {
  return `${PEER_PREFIX}${normalizeCode(code)}`;
}

export class Network {
  /**
   * handlers: {
   *   onPeerJoin({id, info}), onPeerLeft(id), onData(fromId, msg),
   *   onHostLeft(reason), onStatus(text), onVoice({on, muted, error})
   * }
   */
  constructor(handlers = {}) {
    this.h = handlers;
    this.role = null; // 'host' | 'client'
    this.peer = null;
    this.code = null;
    this.hostId = null;
    this.conn = null; // client's connection to host
    this.hostConns = new Map(); // host: peerId -> DataConnection
    this.peerInfo = new Map(); // host: peerId -> metadata
    this.meshConns = new Map(); // client: other client peerId -> DataConnection
    this.calls = new Map(); // peerId -> MediaConnection
    this.remoteAudio = new Map();
    this.localStream = null;
    this.voiceOn = false;
    this.muted = false;
    this.info = { name: 'Wanderer', look: null };
    this.destroyed = false;
    this._rejectPeer = null;
  }

  _setStatus(text) {
    this.h.onStatus?.(text);
  }

  _newPeer(id = undefined) {
    this.peer = id ? new Peer(id, { debug: 1 }) : new Peer({ debug: 1 });
    this.peer.on('call', (call) => this._incomingCall(call));
    this.peer.on('disconnected', () => {
      if (this.role === 'host') this._setStatus('Signaling server disconnected. Trying to reconnect…');
      try { this.peer?.reconnect(); } catch { /* ignore */ }
    });
    this.peer.on('error', (err) => {
      if (this._rejectPeer) {
        const rej = this._rejectPeer;
        this._rejectPeer = null;
        rej(err);
      }
    });
    return this.peer;
  }

  /** Host a room. Resolves when the room code is live on the signaling server. */
  host(code, info = {}) {
    return new Promise((resolve, reject) => {
      this.leave(true);
      this.role = 'host';
      this.code = normalizeCode(code);
      this.hostId = peerIdFor(this.code);
      this.info = info;
      const peer = this._newPeer(this.hostId);
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        this._rejectPeer = null;
        this.leave(true);
        reject({ type: 'timeout' });
      }, 14000);
      this._rejectPeer = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(err);
      };
      peer.on('open', (id) => {
        if (settled) return;
        settled = true;
        this.myId = id || this.hostId;
        clearTimeout(timeout);
        this._rejectPeer = null;
        resolve({ code: this.code, peerId: this.hostId });
      });
      peer.on('connection', (conn) => this._hostIncoming(conn));
    });
  }

  _hostIncoming(conn) {
    if (this.role !== 'host' || this.destroyed) return;
    conn.on('open', () => {
      const meta = conn.metadata || {};
      const info = { name: String(meta.name || 'Wanderer').slice(0, 16), look: meta.look || null, key: meta.key || uid('p') };
      const id = conn.peer;
      // A reconnect from the same peer replaces the old connection.
      const old = this.hostConns.get(id);
      if (old && old !== conn) { try { old.close(); } catch { /* ignore */ } }
      this.hostConns.set(id, conn);
      this.peerInfo.set(id, info);
      conn.on('data', (msg) => this._hostData(id, msg));
      conn.on('close', () => this._hostPeerLeft(id, conn));
      conn.on('error', () => this._hostPeerLeft(id, conn));
      // Tell existing clients about the newcomer so they can open voice lanes.
      for (const [pid, c] of this.hostConns) {
        if (pid === id) continue;
        try { c.send({ t: '_mesh', id, info }); } catch { /* ignore */ }
      }
      this.h.onPeerJoin?.({ id, info });
    });
    conn.on('error', () => { /* handled after open */ });
  }

  _hostData(id, msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    if (msg.t === '_mesh' || msg.t === '_ping') return;
    this.h.onData?.(id, msg);
  }

  _hostPeerLeft(id, conn) {
    if (this.hostConns.get(id) !== conn) return;
    this.hostConns.delete(id);
    this.peerInfo.delete(id);
    for (const [pid, c] of this.hostConns) {
      try { c.send({ t: '_peer_left', id }); } catch { /* ignore */ }
    }
    this.h.onPeerLeft?.(id);
  }

  getHostPeers() {
    const out = [];
    for (const [id, conn] of this.hostConns) {
      const info = this.peerInfo.get(id) || {};
      out.push({ id, name: info.name || 'Wanderer', look: info.look || null, connected: conn.open });
    }
    return out;
  }

  /**
   * Join a hosted room. Resolves once the reliable data channel to the host is open.
   */
  join(code, info = {}) {
    return new Promise((resolve, reject) => {
      this.leave(true);
      this.role = 'client';
      this.code = normalizeCode(code);
      this.hostId = peerIdFor(this.code);
      this.info = info;
      const peer = this._newPeer();
      let settled = false;
      let conn = null;
      const cleanupReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this._rejectPeer = null;
        if (conn) { try { conn.close(); } catch { /* ignore */ } }
        this.leave(true);
        reject(err);
      };
      const timeout = setTimeout(() => cleanupReject({ type: 'timeout' }), 14000);
      this._rejectPeer = (err) => cleanupReject(err);
      peer.on('open', (id) => {
        this.myId = id;
        try {
          conn = peer.connect(this.hostId, {
            reliable: true,
            metadata: { name: info.name, look: info.look, key: info.key || uid('p') },
          });
        } catch (e) {
          cleanupReject({ type: 'connect-failed' });
          return;
        }
        this.conn = conn;
        conn.on('open', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          this._rejectPeer = null;
          resolve({ code: this.code, peerId: id });
        });
        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === '_mesh') { this.addMeshPeer(msg.id, msg.info); return; }
          if (msg.t === '_peer_left') { this.removeMeshPeer(msg.id); return; }
          this.h.onData?.('host', msg);
        });
        conn.on('close', () => {
          if (this.role === 'client' && !this.destroyed) this.h.onHostLeft?.('closed');
        });
        conn.on('error', () => {
          if (!settled) cleanupReject({ type: 'connect-failed' });
          else if (this.role === 'client' && !this.destroyed) this.h.onHostLeft?.('error');
        });
      });
      peer.on('connection', (c) => {
        // Mesh connections from other clients.
        c.on('open', () => {
          const meta = c.metadata || {};
          if (meta.mesh) this._registerMeshConn(c.peer, meta.info);
        });
        c.on('error', () => { /* ignore */ });
      });
    });
  }

  /** Called after welcome: open mesh data connections to other clients (not the host). */
  addMeshPeers(peers = []) {
    for (const p of peers) this.addMeshPeer(p.id, { name: p.name });
  }

  addMeshPeer(peerId, info = {}) {
    if (this.role !== 'client' || !peerId || peerId === this.myId || peerId === this.hostId) return;
    if (this.meshConns.has(peerId)) return;
    try {
      const conn = this.peer.connect(peerId, { reliable: true, metadata: { mesh: true, info: { name: this.info.name }, name: this.info.name } });
      this.meshConns.set(peerId, conn);
      conn.on('open', () => {
        if (this.localStream && this.myId < peerId) this._callPeer(peerId, true);
      });
      conn.on('close', () => { if (this.meshConns.get(peerId) === conn) this.meshConns.delete(peerId); });
      conn.on('error', () => { if (this.meshConns.get(peerId) === conn) this.meshConns.delete(peerId); });
    } catch { /* ignore */ }
  }

  _registerMeshConn(peerId, info) {
    if (this.meshConns.has(peerId)) return;
    const conn = this.peer.connections?.[peerId]?.[0] || null;
    const dummy = { close: () => {} };
    this.meshConns.set(peerId, conn || dummy);
    if (this.localStream && this.myId < peerId) this._callPeer(peerId, true);
  }

  removeMeshPeer(peerId) {
    const c = this.meshConns.get(peerId);
    if (c) { try { c.close(); } catch { /* ignore */ } }
    this.meshConns.delete(peerId);
    this._closeCall(peerId);
  }

  // ---- messaging ----

  sendToHost(msg) {
    if (this.role === 'client' && this.conn?.open) {
      try { this.conn.send(msg); } catch { /* ignore */ }
    }
  }

  sendTo(peerId, msg) {
    if (this.role !== 'host') return false;
    const c = this.hostConns.get(peerId);
    if (!c || !c.open) return false;
    try { c.send(msg); return true; } catch { return false; }
  }

  broadcast(msg, exceptId = null) {
    if (this.role !== 'host') return 0;
    let n = 0;
    for (const [id, c] of this.hostConns) {
      if (id === exceptId || !c.open) continue;
      try { c.send(msg); n++; } catch { /* ignore */ }
    }
    return n;
  }

  get clientCount() {
    return this.hostConns?.size || 0;
  }

  get isConnected() {
    return this.role === 'client' ? !!this.conn?.open : false;
  }

  // ---- voice chat ----

  _voicePeers() {
    if (this.role === 'host') return [...this.hostConns.keys()];
    if (this.role === 'client') return [this.hostId, ...this.meshConns.keys()].filter(Boolean);
    return [];
  }

  async enableVoice() {
    if (!this.peer || !this.role) throw new Error('Not connected to a room.');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Voice chat needs HTTPS and a browser with microphone access.');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (e) {
      throw new Error('Microphone permission was denied or no microphone was found.');
    }
    this.localStream = stream;
    this.voiceOn = true;
    this.muted = false;
    this.h.onVoice?.({ on: true, muted: false });
    // Deterministic caller: the lexicographically smaller peer id starts the call when no call exists.
    // If a call already exists from when the other side had its mic on, replace it with a two-way call.
    for (const pid of this._voicePeers()) {
      if (!pid) continue;
      if (this.calls.has(pid) || (this.myId && this.myId < pid)) this._callPeer(pid, true);
    }
  }

  disableVoice() {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.voiceOn = false;
    this.muted = false;
    for (const pid of [...this.calls.keys()]) this._closeCall(pid);
    this.h.onVoice?.({ on: false, muted: false });
  }

  toggleMute() {
    if (!this.localStream) return false;
    this.muted = !this.muted;
    this.localStream.getAudioTracks().forEach((t) => { t.enabled = !this.muted; });
    this.h.onVoice?.({ on: true, muted: this.muted });
    return this.muted;
  }

  _callPeer(peerId, replace = false) {
    if (!this.peer || !this.localStream || !peerId) return;
    if (this.calls.has(peerId)) {
      if (!replace) return;
      this._closeCall(peerId);
    }
    try {
      const call = this.peer.call(peerId, this.localStream, { metadata: { mesh: true, info: { name: this.info.name } } });
      if (!call) return;
      this.calls.set(peerId, call);
      this._wireCall(call, peerId);
    } catch { /* voice is optional */ }
  }

  _incomingCall(call) {
    if (!this.role) { try { call.close(); } catch { /* ignore */ } return; }
    const peerId = call.peer;
    // When this peer enables its mic after the other side already called, prefer the newest call.
    if (this.calls.has(peerId)) this._closeCall(peerId, false);
    try {
      if (this.localStream) call.answer(this.localStream);
      else call.answer();
    } catch {
      return;
    }
    this.calls.set(peerId, call);
    this._wireCall(call, peerId);
  }

  _wireCall(call, peerId) {
    call.on('stream', (remoteStream) => {
      this._attachAudio(peerId, remoteStream);
      this.h.onVoice?.({ on: this.voiceOn, muted: this.muted });
    });
    call.on('close', () => {
      if (this.calls.get(peerId) === call) this._closeCall(peerId, false);
    });
    call.on('error', () => {
      if (this.calls.get(peerId) === call) this._closeCall(peerId, false);
    });
  }

  _closeCall(peerId, closeRemote = true) {
    const call = this.calls.get(peerId);
    this.calls.delete(peerId);
    if (closeRemote && call) { try { call.close(); } catch { /* ignore */ } }
    const audio = this.remoteAudio.get(peerId);
    if (audio) {
      try { audio.srcObject = null; audio.remove(); } catch { /* ignore */ }
      this.remoteAudio.delete(peerId);
    }
  }

  _attachAudio(peerId, stream) {
    let audio = this.remoteAudio.get(peerId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.dataset.peer = peerId;
      audio.style.display = 'none';
      document.body.appendChild(audio);
      this.remoteAudio.set(peerId, audio);
    }
    audio.srcObject = stream;
    audio.play?.().catch(() => { /* user gesture or autoplay policy */ });
  }

  get voiceSummary() {
    if (!this.voiceOn) return { on: false, muted: false, heard: 0 };
    return { on: true, muted: this.muted, heard: this.remoteAudio.size };
  }

  // ---- teardown ----

  leave(silent = false) {
    this.destroyed = true;
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.voiceOn = false;
    for (const pid of [...this.calls.keys()]) this._closeCall(pid);
    for (const a of this.remoteAudio.values()) { try { a.remove(); } catch { /* ignore */ } }
    this.remoteAudio.clear();
    try { this.conn?.close(); } catch { /* ignore */ }
    for (const c of this.meshConns.values()) { try { c.close?.(); } catch { /* ignore */ } }
    for (const c of this.hostConns.values()) { try { c.close(); } catch { /* ignore */ } }
    this.conn = null;
    this.meshConns.clear();
    this.hostConns.clear();
    this.peerInfo.clear();
    this.calls.clear();
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.peer = null;
    this.role = null;
    this.code = null;
    this.hostId = null;
    this.myId = null;
    this._rejectPeer = null;
    if (!silent) this.h.onVoice?.({ on: false, muted: false });
    // Allow the object to be reused after leaving.
    this.destroyed = false;
  }
}
