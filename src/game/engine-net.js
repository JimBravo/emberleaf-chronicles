// Networking mixin for the Game class: hosting, joining, snapshots, client requests and
// host-side reward resolution for co-op.

import { TILE, TOWNS, REGIONS, DUNGEON_BY_ID } from '../data/worlddata.js';
import { canWalkFoot, regionAt } from './world.js';
import { syncGatherQuests } from '../data/quests.js';
import { gearLook, createProfile, applyAppearance, maxHp } from './inventory.js';
import { recordDungeonClear, dungeonName } from './time.js';
import * as UI from './ui.js';
import * as Menus from './menus.js';
import * as Combat from './combat.js';
import { makeRoomCode, normalizeCode, clamp } from '../core/utils.js';

const COLOR_POOL = ['#6fe6ff', '#ffb86b', '#c79bff', '#8cff9a'];
const DIRS = ['down', 'up', 'left', 'right'];

export const netMixin = {
  // -------------------------------------------------------------------------
  // World flags
  // -------------------------------------------------------------------------

  buildWf() {
    const p = this.profile;
    return {
      b: { ...(p?.flags?.beacons || {}) },
      c: { ...(p?.flags?.chests || {}) },
      dc: { ...this.dungeonChests },
    };
  },

  mergeWf(wf) {
    if (!wf) return;
    this.wf = { b: wf.b || {}, c: wf.c || {}, dc: wf.dc || {} };
    const key = this.scene.k === 'd' ? this.scene.room?.chestFlag : null;
    if (key) this.scene.chestOpened = !!this.wf.dc[key];
  },

  worldFlags() {
    if (this.role === 'client') return { b: this.wf?.b || {}, c: this.wf?.c || {}, dc: this.wf?.dc || {} };
    const p = this.profile;
    return { b: p?.flags?.beacons || {}, c: p?.flags?.chests || {}, dc: this.dungeonChests };
  },

  // -------------------------------------------------------------------------
  // Hosting
  // -------------------------------------------------------------------------

  async startHosting(openPanel) {
    if (!this.profile || this.role === 'client') return;
    this.audio.init();
    UI.showVeil('Opening a co-op room…');
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = makeRoomCode(5);
      try {
        await this.net.host(code, { name: this.profile.name, look: gearLook(this.profile) });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        // A taken room code is retried with a new code; other errors stop immediately.
        if (err && (err.type === 'unavailable-id' || err.type === 'timeout')) continue;
        break;
      }
    }
    UI.hideVeil();
    if (lastErr) {
      if (this.role === 'host') { this.role = 'single'; this.myId = 'host'; }
      const why = lastErr.type === 'timeout' ? 'The co-op signaling server did not answer. Check your connection and try again.' : `Could not open a room (${lastErr.type || 'network error'}).`;
      UI.toast(why, 'warn', 5600);
      return;
    }
    this.role = 'host';
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.netStatus = '';
    UI.toast(`Room ${this.net.code} is open. Share the code so friends can join.`, 'coop', 5600);
    this.addChatSys(`Room ${this.net.code} opened. Friends can join at any time with this code.`);
    this.saveGame();
    if (openPanel) { this.coopModalOpen = true; this.openCoopModal(); }
  },

  hostPeerJoined(id, info) {
    if (!this.profile || this.role !== 'host') return;
    const used = new Set([...this.remotePlayers.values()].map((r) => r.color));
    const color = COLOR_POOL.find((c) => !used.has(c)) || COLOR_POOL[0];
    const hx = this.player.x;
    const hy = this.player.y;
    const rp = {
      id, name: String(info?.name || 'Wanderer').slice(0, 16), look: info?.look || null, color,
      x: hx - 14, y: hy + 12, tx: hx - 14, ty: hy + 12, dir: 'down', moving: false, attackT: 0, attackDir: null,
      _lastA: null, boat: false, voiceOn: false, connected: true, _guest: true,
    };
    this.remotePlayers.set(id, rp);
    const peers = this.net.getHostPeers().filter((p) => p.id !== id && p.connected).map((p) => ({ id: p.id, name: p.name }));
    this.net.sendTo(id, {
      t: 'welcome', code: this.net.code, hostId: 'host', hostName: this.profile.name, peers,
      snapshot: Combat.buildSnapshot(this), wf: this.buildWf(), chat: this.chatMessages.slice(-20),
    });
    this.addChatSys(`${rp.name} joined the adventure.`);
    UI.toast(`${rp.name} joined the party!`, 'coop', 3600);
    this.audio.sfx('pickup');
    this.refreshCoopModal();
  },

  hostPeerLeft(id) {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.remotePlayers.delete(id);
    this.clientVoice.delete(id);
    if (this.clientAtkCd) this.clientAtkCd.delete(id);
    this.addChatSys(`${rp.name} left the party.`);
    UI.toast(`${rp.name} left the party.`, 'info', 3000);
    this.refreshCoopModal();
  },

  endHostSession(silent = false) {
    if (this.role !== 'host') return;
    this.net.broadcast({ t: 'session-ended' });
    this.net.leave(true);
    this.role = 'single';
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.remotePlayers.clear();
    this.clientVoice.clear();
    this.coopModalOpen = false;
    this.netStatus = '';
    UI.closeModal({ silent: true });
    if (!silent) {
      UI.toast('Co-op session ended. You are back to solo play.', 'coop', 3600);
      this.addChat({ sys: true, text: 'Co-op session ended.' });
    }
    this.saveGame();
  },

  // -------------------------------------------------------------------------
  // Joining
  // -------------------------------------------------------------------------

  openJoinModal() {
    Menus.showJoin({ onJoin: (code) => this.joinWithCode(code) });
  },

  joinWithCode(code) {
    const c = normalizeCode(code);
    if (!c || c.length !== 5) { UI.toast('Enter the 5-character room code from the host.', 'warn', 3400); return; }
    UI.closeModal({ silent: true });
    const saved = this.loadSavedProfile();
    UI.openCreator({
      title: 'Join the Adventure',
      subtitle: `Room ${c}. ${saved ? 'You bring your saved hero, gear, quests and story.' : 'Create the hero your friends will see.'}`,
      submitLabel: 'Join Room',
      name: saved?.name || '',
      initial: saved?.appearance || {},
      onSubmit: ({ name, appearance }) => {
        let profile;
        if (saved) {
          profile = saved;
          profile.name = name;
          applyAppearance(profile, appearance);
        } else {
          profile = createProfile({ name, appearance });
        }
        this.connectAsClient(c, profile);
      },
      onCancel: () => {},
    });
  },

  async connectAsClient(code, profile) {
    this.profile = profile;
    this.dungeonChests = {};
    this.savedProfile = this.loadSavedProfile();
    this.role = 'client';
    Combat.resetTransient(this);
    this.enemies = [];
    this.state = 'connecting';
    this.chatMessages = [];
    this.scene = { k: 'ow' };
    UI.hideTitle();
    UI.setHudVisible(false);
    UI.showVeil(`Joining room ${code}…`);
    let err = null;
    try {
      await this.net.join(code, { name: profile.name, look: gearLook(profile) });
    } catch (e) { err = e; }
    if (this.role !== 'client') { UI.hideVeil(); return; }
    if (err) {
      UI.hideVeil();
      this.role = 'single';
      this.state = 'title';
      UI.showTitle();
      UI.setContinueAvailable(!!this.savedProfile);
      const why = err.type === 'peer-unavailable' ? 'No open room uses that code. Check the code and that the host is still playing.'
        : err.type === 'timeout' ? 'No room answered with that code. Check the code and that the host is still playing.'
          : 'Could not reach the room. Check your connection and try again.';
      UI.titleNotice(why, 5600);
      UI.toast(why, 'warn', 5600);
      return;
    }
    UI.showVeil('Waiting for the host…');
    clearTimeout(this._welcomeTimer);
    this._welcomeTimer = setTimeout(() => {
      if (this.role === 'client' && this.state === 'connecting') {
        this.net.leave(true);
        UI.hideVeil();
        this.role = 'single';
        this.state = 'title';
        UI.showTitle();
        UI.setContinueAvailable(!!this.savedProfile);
        UI.titleNotice('The host did not answer in time. Try again.', 5200);
      }
    }, 10000);
  },

  beginClientSession(w) {
    clearTimeout(this._welcomeTimer);
    this.role = 'client';
    this.myId = this.net.myId;
    this.myColor = this.myColor || '#6fe6ff';
    this.chatMessages = Array.isArray(w.chat) ? w.chat.slice(-40) : [];
    this.dungeonChests = {};
    this.wf = w.wf || { b: {}, c: {}, dc: {} };
    Combat.resetTransient(this);
    this.enemies = [];
    this.scene = { k: 'ow' };
    this.player = this.makePlayer(0, 0);
    this.camInit = false;
    this.state = 'playing';
    this.chatOpen = false;
    this.chatMessages = this.chatMessages.slice();
    this.audio.init();
    UI.hideVeil();
    UI.hideTitle();
    UI.setHudVisible(true);
    UI.closeModal({ silent: true });
    UI.closeCreator(true);
    UI.closeDialogue();
    UI.openChatBoxUI(false);
    if (w.snapshot) Combat.applySnapshotClient(this, w.snapshot, { initial: true });
    this.net.addMeshPeers(w.peers || []);
    this.net.info = { name: this.profile.name, look: gearLook(this.profile) };
    this.net.sendToHost({ t: 'hello', name: this.profile.name, look: gearLook(this.profile) });
    this.curRegion = null;
    this.curTown = null;
    if (this.scene.k !== 'd') this.updateRegion(true);
    this.audio.setTrack(this.scene.k === 'd' ? 'dungeon' : 'overworld');
    UI.renderChat(this.chatMessages, false);
    UI.showLocationBanner(`${w.hostName || 'Host'}'s Adventure`, `Room ${w.code} · You joined as a guest`);
    this.addChat({ sys: true, text: `You joined ${w.hostName || 'the host'}'s room (${w.code}). Press T to chat.` });
    this.saveGame();
    this.updateHud();
  },

  leaveClientSession(silent = false) {
    if (this.role !== 'client') return;
    clearTimeout(this._welcomeTimer);
    if (this.profile) this.saveGame();
    this.net.leave(true);
    this.role = 'single';
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.remotePlayers.clear();
    this.clientVoice.clear();
    this.coopModalOpen = false;
    this.netStatus = '';
    Combat.resetTransient(this);
    this.enemies = [];
    this.scene = { k: 'ow' };
    this.chatOpen = false;
    UI.openChatBoxUI(false);
    UI.closeModal({ silent: true });
    UI.closeDialogue();
    if (this.state === 'playing' && this.profile) {
      const sp = this.profile.safePos;
      this.player.boat = false;
      if (sp && canWalkFoot(this.world, sp.x, sp.y)) this.placeLocalPlayer(sp.x, sp.y);
      else this.placeAtEmberfall();
      this.camInit = false;
      this.curRegion = null;
      this.curTown = null;
      this.updateRegion(true);
      this.audio.setTrack('overworld');
      if (!silent) {
        UI.toast('You left the party. You are back in your own Emberleaf.', 'coop', 4400);
        this.addChat({ sys: true, text: 'You left the co-op session.' });
      }
      this.saveGame();
      this.updateHud();
    }
  },

  onHostLeft() {
    if (this.role !== 'client') return;
    clearTimeout(this._welcomeTimer);
    if (this.state === 'connecting') {
      this.net.leave(true);
      this.role = 'single';
      this.state = 'title';
      UI.hideVeil();
      UI.showTitle();
      UI.setContinueAvailable(!!this.savedProfile);
      UI.titleNotice('The room could not be joined.', 5000);
      return;
    }
    this.leaveClientSession(true);
    UI.toast('The host ended the session. You are back in your own Emberfall.', 'warn', 5600);
  },

  // -------------------------------------------------------------------------
  // Messaging
  // -------------------------------------------------------------------------

  onNetData(from, msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    try {
      if (this.role === 'host') this.hostOnData(from, msg);
      else if (this.role === 'client' && from === 'host') this.clientOnData(msg);
    } catch (err) {
      console.warn('[emberleaf] net message failed', msg.t, err);
    }
  },

  deny(from, text) {
    this.net.sendTo(from, { t: 'deny', msg: text });
  },

  hostOnData(from, msg) {
    const rp = this.remotePlayers.get(from);
    switch (msg.t) {
      case 'hello': {
        if (!rp) return;
        if (typeof msg.name === 'string' && msg.name.trim()) rp.name = msg.name.trim().slice(0, 16);
        if (msg.look) rp.look = msg.look;
        this.net.broadcast({ t: 'peer', id: from, name: rp.name, look: rp.look, color: rp.color }, from);
        this.refreshCoopModal();
        break;
      }
      case 'state': {
        if (!rp) return;
        const ww = this.world.w * TILE;
        const wh = this.world.h * TILE;
        if (Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
          rp.tx = clamp(msg.x, 8, ww - 8);
          rp.ty = clamp(msg.y, 8, wh - 8);
        }
        if (DIRS.includes(msg.d)) rp.dir = msg.d;
        rp.moving = !!msg.m;
        rp.boat = !!msg.boat;
        if (msg.a && DIRS.includes(msg.a)) {
          if (rp._lastA !== msg.a || rp.attackT <= 0.02) rp.attackT = 0.16;
          rp.attackDir = msg.a;
        }
        rp._lastA = msg.a || null;
        break;
      }
      case 'attack':
        if (rp) Combat.handleClientAttackHost(this, from, msg);
        break;
      case 'chat': {
        if (!rp) return;
        const text = String(msg.text || '').trim().slice(0, 180);
        if (!text) return;
        this.addChat({ from: rp.name, color: rp.color, text });
        this.net.broadcast({ t: 'chat', from: rp.name, color: rp.color, text }, from);
        break;
      }
      case 'voice': {
        if (!rp) return;
        const on = !!msg.on;
        this.clientVoice.set(from, { on });
        rp.voiceOn = on;
        this.net.broadcast({ t: 'voice', id: from, on }, from);
        this.refreshCoopModal();
        break;
      }
      case 'req-enter': {
        if (!rp) return;
        const d = DUNGEON_BY_ID[msg.dungeonId];
        if (!d) return;
        if (this.scene.k !== 'ow') { this.deny(from, 'The party is already inside a dungeon.'); return; }
        const portal = this.world.portals.find((p) => p.dungeonId === d.id);
        if (!portal) return;
        if (Math.hypot(rp.x - portal.x, rp.y - portal.y) > 80) { this.deny(from, 'Stand at the dungeon entrance to enter.'); return; }
        if (this.player.boat) { this.deny(from, 'The host is on a boat right now. Try again in a moment.'); return; }
        this.enterDungeon(d.id);
        break;
      }
      case 'req-exit': {
        if (this.scene.k !== 'd' || !this.scene.room) return;
        const room = this.scene.room;
        if (msg.act === 'leave') {
          if (room.kind === 'start' || room.isCleared) {
            this.audio.sfx('open');
            UI.fadeScreen(() => { this.finishDungeonRun(); UI.showLocationBanner('Back on the Surface', REGIONS[this.curRegion]?.name || ''); }, 'Leaving…');
          } else this.deny(from, 'Defeat the guardians before leaving.');
          return;
        }
        if (!room.isCleared) { this.deny(from, 'The way is sealed. Defeat every guardian first.'); return; }
        this.audio.sfx('open');
        if (room.kind === 'boss') {
          UI.fadeScreen(() => { this.finishDungeonRun(); UI.showLocationBanner('Back on the Surface', REGIONS[this.curRegion]?.name || ''); }, 'Leaving…');
        } else {
          this.advanceRoom();
        }
        break;
      }
      case 'req-chest': {
        if (!rp) return;
        if (msg.kind === 'world') {
          const chest = this.world.chests.find((c) => c.id === msg.id);
          if (!chest || this.profile.flags.chests[chest.id]) return;
          if (Math.hypot(rp.x - chest.x, rp.y - chest.y) > 70) { this.deny(from, 'Move closer to the chest.'); return; }
          this.hostOpenWorldChest(chest.id, from);
        } else if (msg.kind === 'dungeon') {
          const room = this.scene.k === 'd' ? this.scene.room : null;
          if (!room?.chest || room.chestFlag !== msg.key) return;
          if (Math.hypot(rp.x - room.chest.x, rp.y - room.chest.y) > 70) { this.deny(from, 'Move closer to the chest.'); return; }
          this.hostOpenDungeonChest(msg.key, from);
        }
        break;
      }
      case 'req-beacon': {
        if (!rp) return;
        const b = this.world.beacons.find((x) => x.id === msg.id);
        if (!b || this.profile.flags.beacons[b.id]) return;
        if (Math.hypot(rp.x - b.x, rp.y - b.y) > 84) { this.deny(from, 'Stand beside the beacon to light it.'); return; }
        this.hostLightBeacon(b.id, from);
        break;
      }
      default: break;
    }
  },

  clientOnData(msg) {
    switch (msg.t) {
      case 'welcome': this.beginClientSession(msg); break;
      case 's': Combat.applySnapshotClient(this, msg); break;
      case 'grant': {
        if (!msg.loot) return;
        const quiet = !msg.label && msg.loot.coins && !msg.loot.gear && !msg.loot.materials && !msg.loot.consumables;
        if (quiet) this.giveLocalQuiet(msg.loot);
        else this.giveLocal(msg.loot, msg.label || 'Reward');
        break;
      }
      case 'dungeon-clear': this.clientDungeonClear(msg); break;
      case 'enemy-died':
        if (msg.killer === this.myId && msg.enemy) this.questEvent({ type: 'kill', enemy: msg.enemy });
        break;
      case 'beacon':
        this.clientLightBeaconLocal(msg.id, null, false);
        break;
      case 'chat':
        if (msg.sys) this.addChat({ sys: true, text: String(msg.text || '') });
        else this.addChat({ from: String(msg.from || 'Adventurer'), color: msg.color, text: String(msg.text || '') });
        break;
      case 'peer': {
        const rp = this.remotePlayers.get(msg.id);
        if (rp) {
          if (msg.name) rp.name = msg.name;
          if (msg.look) rp.look = msg.look;
          if (msg.color) rp.color = msg.color;
        }
        break;
      }
      case 'voice': {
        const rp = this.remotePlayers.get(msg.id);
        if (rp) rp.voiceOn = !!msg.on;
        break;
      }
      case 'deny':
        UI.toast(msg.msg || 'Not possible right now.', 'warn', 3200);
        this.audio.sfx('no');
        break;
      case 'session-ended': this.onHostLeft('ended'); break;
      default: break;
    }
  },

  sendClientState() {
    if (this.role !== 'client' || !this.net.isConnected) return;
    const p = this.player;
    this.net.sendToHost({
      t: 'state', x: Math.round(p.x), y: Math.round(p.y), d: p.dir,
      m: !this.isLocalBlocked() && p.moving, boat: p.boat, a: p.attackT > 0 ? p.attackDir : null,
    });
  },

  hostSnapshotTick(dt) {
    if (this.role !== 'host' || this.net.clientCount === 0) return;
    this.snapAcc += dt;
    if (this.snapAcc < 0.08) return;
    this.snapAcc = 0;
    this.net.broadcast(Combat.buildSnapshot(this));
  },

  onClientSceneChanged(reason) {
    if (reason === 'dungeon') {
      this.audio.setTrack(this.scene.room?.kind === 'boss' ? 'boss' : 'dungeon');
      const d = DUNGEON_BY_ID[this.scene.id];
      if (d) UI.showLocationBanner(d.name, `Tier ${d.tier}`);
      this.promptAcc = 1;
      this.chatOpen = false;
      UI.openChatBoxUI(false);
    } else {
      this.audio.setTrack('overworld');
      this.curRegion = null;
      this.curTown = null;
      this.updateRegion(true);
      this.promptAcc = 1;
    }
  },

  onClientRoomOpened() {
    this.audio.sfx('open');
    UI.toast('The seal breaks! The way opens.', 'info', 2600);
  },

  // -------------------------------------------------------------------------
  // Host-side rewards
  // -------------------------------------------------------------------------

  updateOverworldSpawns(dt) {
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.9;
    const pl = this.player;
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    // Despawn monsters that wandered far behind.
    this.enemies = this.enemies.filter((e) => e.boss || Math.hypot(e.x - pl.x, e.y - pl.y) < 520);
    if (this.enemies.length >= 6) return;
    const ptx = pl.x / TILE;
    const pty = pl.y / TILE;
    for (const t of TOWNS) if (Math.hypot(ptx - t.tx, pty - t.ty) < t.radius + 3.5) return;
    const rid = regionAt(Math.floor(ptx), Math.floor(pty));
    const reg = REGIONS[rid] || REGIONS.vale;
    const tier = Math.max(1, (reg.tier || 1) - (Math.random() < 0.5 ? 1 : 0));
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = 200 + Math.random() * 80;
      const x = pl.x + Math.cos(a) * d;
      const y = pl.y + Math.sin(a) * d;
      if (!canWalkFoot(this.world, x, y, 7)) continue;
      if (this.world.portals.some((o) => Math.hypot(o.x - x, o.y - y) < 76)) continue;
      if (this.world.docks.some((o) => Math.hypot(o.x - x, o.y - y) < 70)) continue;
      if (this.world.beacons.some((o) => Math.hypot(o.x - x, o.y - y) < 60)) continue;
      if (TOWNS.some((t) => Math.hypot(t.tx * TILE + 8 - x, t.ty * TILE + 8 - y) < (t.radius + 4.5) * TILE)) continue;
      const type = reg.enemies[Math.floor(Math.random() * reg.enemies.length)];
      Combat.spawnEnemy(this, { type, x, y, tier, elite: Math.random() < 0.07 });
      if (Math.random() < 0.5) break;
    }
  },

  onEnemyKilled(e, opts = {}) {
    const killer = opts.by || 'host';
    const dungeon = this.scene.k === 'd' ? DUNGEON_BY_ID[this.scene.id] : null;
    if (e.boss) {
      this.spawnBossDrops(e, dungeon);
    } else {
      const range = Array.isArray(e.coins) ? e.coins : [2, 5];
      const coins = Math.max(1, Math.floor(range[0] + Math.random() * (range[1] - range[0] + 1)));
      this.drops.push({ id: this.nextDropId++, x: e.x + (Math.random() * 8 - 4), y: e.y + (Math.random() * 8 - 4), kind: 'coin', val: coins, ttl: 34 });
      if (e.mat && Math.random() < 0.32) this.drops.push({ id: this.nextDropId++, x: e.x + (Math.random() * 10 - 5), y: e.y + (Math.random() * 10 - 5), kind: 'mat', item: e.mat, val: 1, ttl: 34 });
      if (Math.random() < 0.06) this.drops.push({ id: this.nextDropId++, x: e.x + 4, y: e.y + 2, kind: 'heal', val: 6, ttl: 34 });
    }
    const p = this.profile;
    if (p) p.stats.kills[e.type] = (p.stats.kills[e.type] || 0) + 1;
    if (killer === 'host') this.questEvent({ type: 'kill', enemy: e.type });
    if (this.role === 'host' && this.net.clientCount) {
      this.net.broadcast({ t: 'enemy-died', enemy: e.type, boss: !!e.boss, killer });
    }
    if (e.boss) this.onBossDefeated(e, dungeon);
  },

  spawnBossDrops(e, dungeon) {
    const coins = dungeon?.bossCoins || 60;
    const parts = 5;
    for (let i = 0; i < parts; i++) {
      const a = (i / parts) * Math.PI * 2;
      this.drops.push({
        id: this.nextDropId++, x: clamp(e.x + Math.cos(a) * 26, 34, 446), y: clamp(e.y + Math.sin(a) * 24, 44, 214),
        kind: 'coin', val: Math.max(1, Math.round(coins / parts)), ttl: 45,
      });
    }
    this.drops.push({ id: this.nextDropId++, x: clamp(e.x, 34, 446), y: clamp(e.y - 8, 44, 208), kind: 'ore', val: 1, ttl: 60 });
  },

  onBossDefeated(e, dungeon) {
    if (!dungeon) return;
    const p = this.profile;
    const eligible = recordDungeonClear(p, dungeon.id, this.scene.run || 0, false);
    this.questEvent({ type: 'dungeon', dungeonId: dungeon.id });
    if (eligible) {
      this.giveLocal({
        materials: { ember_ore: dungeon.bossOre || 1 },
        gear: dungeon.rewardGear ? [dungeon.rewardGear] : undefined,
        consumables: { tonic: 1 },
      }, `First-clear reward · ${dungeon.name}`);
    } else {
      UI.toast(`${dungeon.name} cleared again. The boss drops coins and ore; epic gear stays a first-clear reward.`, 'info', 5200);
    }
    if (this.role === 'host') {
      this.net.broadcast({
        t: 'dungeon-clear', dungeonId: dungeon.id, run: this.scene.run || 0,
        coins: dungeon.bossCoins || 60, ore: dungeon.bossOre || 1,
        gear: dungeon.rewardGear || null, eligible: true,
      });
    }
    this.audio.sfx('level');
    UI.toast(`${dungeon.name} cleared!`, 'main', 4600);
    this.addChatSys(`${e.name || dungeon.boss?.name || 'The guardian'} was defeated in ${dungeon.name}!`);
    this.checkMain();
    this.saveGame();
  },

  clientDungeonClear(msg) {
    const p = this.profile;
    if (!p || !DUNGEON_BY_ID[msg.dungeonId]) return;
    const d = DUNGEON_BY_ID[msg.dungeonId];
    const eligible = recordDungeonClear(p, msg.dungeonId, msg.run || 0, true);
    const coins = Math.max(1, Math.round(msg.coins || 60));
    const loot = { heal: 9999 };
    if (eligible) {
      loot.coins = coins;
      if (msg.ore) loot.materials = { ember_ore: msg.ore };
      if (msg.gear) loot.gear = [msg.gear];
    } else {
      loot.coins = Math.max(1, Math.floor(coins / 4));
    }
    this.giveLocal(loot, eligible ? `${dungeonName(d.id)} first-clear reward` : `${dungeonName(d.id)} clear`);
    if (!eligible) UI.toast('You already earned this dungeon’s epic gear for this run. Coins and ore are still yours!', 'info', 4800);
    this.questEvent({ type: 'dungeon', dungeonId: msg.dungeonId });
    this.audio.sfx('level');
    this.checkMain();
    this.saveGame();
  },

  giveLocalQuiet(loot) {
    const lines = this.applyLoot(this.profile, loot);
    if (loot?.materials) {
      const comp = syncGatherQuests(this.profile);
      this.announceSide(comp);
      for (const [id] of Object.entries(loot.materials)) {
        const name = id === 'ember_ore' ? 'Ember Ore' : (MATERIALS_NAME(id) || 'item');
        this.addFx(this.player.x, this.player.y - 26, `+ ${name}`, '#9fe8ff', 1.1);
      }
    }
    if (loot?.coins) this.addFx(this.player.x, this.player.y - 26, `+${Math.round(loot.coins)}`, '#ffd34d', 0.7);
    const now = performance.now();
    if (!this._lastPickupSfx || now - this._lastPickupSfx > 110) { this._lastPickupSfx = now; this.audio.sfx('coin'); }
    return lines;
  },

  giveDrop(taker, d) {
    if (!d) return;
    if (taker === 'host') {
      if (d.kind === 'coin') this.giveLocalQuiet({ coins: Math.max(1, d.val || 1) });
      else if (d.kind === 'mat') this.giveLocalQuiet({ materials: { [d.item]: 1 } });
      else if (d.kind === 'ore') this.giveLocalQuiet({ materials: { ember_ore: 1 } });
      else if (d.kind === 'heal') {
        this.profile.hp = Math.min(maxHp(this.profile), this.profile.hp + (d.val || 6));
        this.addFx(this.player.x, this.player.y - 26, '+♥', '#ff9ab0', 0.9);
        this.audio.sfx('heal');
      }
      return;
    }
    let loot = null;
    if (d.kind === 'coin') loot = { coins: Math.max(1, d.val || 1) };
    else if (d.kind === 'mat') loot = { materials: { [d.item]: 1 } };
    else if (d.kind === 'ore') loot = { materials: { ember_ore: 1 } };
    else if (d.kind === 'heal') loot = { heal: d.val || 6 };
    if (loot) this.net.sendTo(taker, { t: 'grant', loot, label: '' });
  },

  // -------------------------------------------------------------------------
  // Co-op panel & voice
  // -------------------------------------------------------------------------

  shareUrl() {
    const code = this.net.code || '';
    try { return `${location.origin}${location.pathname}?join=${code}`; } catch { return `?join=${code}`; }
  },

  openCoopModal() {
    this.coopModalOpen = true;
    const h = {
      host: () => {
        if (this.role === 'host') return;
        if (this.role === 'client') { UI.toast('Leave your current party before hosting.', 'warn'); return; }
        UI.closeModal({ silent: true });
        this.coopModalOpen = false;
        this.startHosting(true);
      },
      join: () => {
        if (this.role === 'client') { UI.toast('Leave your current party before joining another.', 'warn'); return; }
        UI.closeModal({ silent: true });
        this.coopModalOpen = false;
        if (this.role === 'host') this.endHostSession(true);
        this.openJoinModal();
      },
      'copy-code': () => this.copyText(this.net.code || '', `Room code ${this.net.code} copied!`),
      'copy-link': () => this.copyText(this.shareUrl(), 'Invite link copied! Share it with a friend.'),
      'voice-on': () => this.toggleVoice(true),
      'voice-off': () => this.toggleVoice(false),
      mute: () => { this.net.toggleMute(); this.refreshCoopModal(); },
      'end-session': () => { UI.closeModal({ silent: true }); this.coopModalOpen = false; this.endHostSession(false); },
      'leave-session': () => { UI.closeModal({ silent: true }); this.coopModalOpen = false; this.leaveClientSession(false); },
      onClose: () => { this.coopModalOpen = false; },
    };
    const isHost = this.role === 'host';
    const isClient = this.role === 'client';
    const vs = this.net.voiceSummary;
    const voiceSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
    Menus.showCoop({
      code: this.net.code || '',
      shareUrl: this.shareUrl(),
      party: this.partyList(),
      isHost,
      isClient,
      status: this.netStatus,
      voice: { on: vs.on, muted: vs.muted, heard: vs.heard },
      voiceSupported,
    }, h);
  },

  refreshCoopModal() {
    if (!this.coopModalOpen) return;
    if (!UI.isModalOpen()) { this.coopModalOpen = false; return; }
    this.openCoopModal();
  },

  copyText(text, okMsg) {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text).then(
        () => UI.toast(okMsg, 'coop', 3000),
        () => UI.toast(text, 'info', 5600),
      );
    } catch {
      UI.toast(text, 'info', 5600);
    }
  },

  async toggleVoice(on) {
    if (this.role === 'single') return;
    if (on) {
      try {
        await this.net.enableVoice();
        if (this.role === 'client') this.net.sendToHost({ t: 'voice', on: true });
      } catch (err) {
        UI.toast(err?.message || 'Voice chat is not available right now.', 'warn', 4800);
      }
    } else {
      this.net.disableVoice();
      if (this.role === 'client') this.net.sendToHost({ t: 'voice', on: false });
    }
    this.refreshCoopModal();
  },
};

function MATERIALS_NAME(id) {
  const m = { ember_ore: 'Ember Ore' };
  return m[id] || '';
}
