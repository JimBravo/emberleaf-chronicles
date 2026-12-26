// Core game engine: state, frame loop, input, local movement, camera, rendering and HUD.
// Gameplay interactions live in engine-play.js; networking lives in engine-net.js.

import {
  TILE, TOWNS, TOWN_BY_ID, REGIONS, DUNGEON_BY_ID,
} from '../data/worlddata.js';
import { canWalkFoot, canSail, regionAt, generateWorld } from './world.js';
import { canWalkRoom } from './dungeon.js';
import { computeStats, gearLook, SAVE_KEY, SETTINGS_KEY } from './inventory.js';
import { dayLabel } from './time.js';
import * as UI from './ui.js';
import * as Combat from './combat.js';
import { AudioEngine } from './audio.js';
import { Network } from './network.js';
import {
  drawOverworld, drawDungeonRoom, drawHero, drawEnemy, drawBossBar, drawSlash, drawBoat, drawNpc,
  VIEW_W, VIEW_H, RARITY,
} from './render.js';
import { playMixin } from './engine-play.js';
import { netMixin } from './engine-net.js';
import { setupTouchControls } from './touch.js';
import { clamp, loadJSON, saveJSON, esc } from '../core/utils.js';
import { activeSideCount, currentMain } from '../data/quests.js';

void TOWN_BY_ID;

const KEY_BLOCK = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ']);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = generateWorld();
    this.audio = new AudioEngine();
    this.state = 'title';
    this.role = 'single'; // 'single' | 'host' | 'client'
    this.profile = null;
    this.savedProfile = null;
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.remotePlayers = new Map();
    this.clientVoice = new Map();
    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.localProjectiles = [];
    this.localBoomerangs = [];
    this.drops = [];
    this.fx = [];
    this.pendingFx = [];
    this.scene = { k: 'ow' };
    this.cam = { x: 1700, y: 1240 };
    this.player = this.makePlayer(1808, 1336);
    this.keys = new Set();
    this.chatOpen = false;
    this.chatMessages = [];
    this.fishing = null;
    this.time = 0;
    this.titleTime = 0;
    this.shake = 0;
    this.nextEnemyId = 1;
    this.nextProjId = 1;
    this.nextDropId = 1;
    this.wf = { b: {}, c: {}, dc: {} };
    this.dungeonChests = {};
    this.curRegion = null;
    this.curTown = null;
    this.fishingCd = 0;
    this.netStatus = '';
    this.snapAcc = 0;
    this.saveAcc = 0;
    this.hudAcc = 0;
    this.promptAcc = 0;
    this.spawnT = 0.4;
    this.pendingJoinCode = null;
    this.curioTab = 'buy';
    this.coopModalOpen = false;
    this.endingShown = false;
    this.pendingEnding = false;
    this.last = 0;
    this.settings = { music: true, sfx: true, volume: 0.6 };
    this.net = new Network({
      onPeerJoin: ({ id, info }) => this.hostPeerJoined(id, info),
      onPeerLeft: (id) => this.hostPeerLeft(id),
      onData: (from, msg) => this.onNetData(from, msg),
      onHostLeft: (reason) => this.onHostLeft(reason),
      onStatus: (text) => { this.netStatus = text; },
      onVoice: (v) => this.onVoiceChange(v),
    });
  }

  makePlayer(x, y) {
    return {
      x, y, dir: 'down', moving: false, animT: 0, attackCd: 0, bowCd: 0, boomCd: 0, attackT: 0, attackDir: 'down',
      invuln: 0, hurtT: 0, boat: false, boatFrom: null,
    };
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  init() {
    UI.initUI({ onHud: (a) => this.onHudAction(a), onTitle: (a) => this.onTitleAction(a) });
    UI.bindChat({ onSend: (t) => this.sendChat(t), onClose: () => this.closeChat() });
    this.loadSettings();
    this.bindInput();
    this.touch = setupTouchControls(this);
    const unlock = () => this.audio.init();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    try {
      const q = new URLSearchParams(location.search).get('join');
      if (q) this.pendingJoinCode = q.trim().toUpperCase().slice(0, 6);
    } catch { /* ignore */ }
    this.showTitle();
    window.__emberleaf = this;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  loadSettings() {
    const s = loadJSON(SETTINGS_KEY, null);
    if (s && typeof s === 'object') {
      this.settings = { music: s.music !== false, sfx: s.sfx !== false, volume: typeof s.volume === 'number' ? s.volume : 0.6 };
    }
    this.audio.musicOn = this.settings.music;
    this.audio.sfxOn = this.settings.sfx;
    this.audio.volume = this.settings.volume;
  }

  saveSettings() {
    saveJSON(SETTINGS_KEY, this.settings);
  }

  // -------------------------------------------------------------------------
  // Frame loop
  // -------------------------------------------------------------------------

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.state === 'title') this.titleTime += dt;
    try {
      if (this.state === 'playing') this.update(dt);
      this.touch?.sync();
      this.render();
    } catch (err) {
      // Keep the loop alive and surface the problem once.
      if (!this._errShown) {
        this._errShown = true;
        console.error('[emberleaf] update/render error', err);
        UI.toast('A hiccup occurred — check the console for details.', 'warn', 6000);
      }
    }
  }

  simRunning() {
    if (this.role === 'client') return false;
    if (this.role === 'host' && this.net.clientCount > 0) return true;
    return !this.isLocalBlocked();
  }

  update(dt) {
    const p = this.profile;
    if (!p) return;
    p.stats.playtime = (p.stats.playtime || 0) + dt;
    const blocked = this.isLocalBlocked();
    const sim = this.simRunning();

    // Timers that always tick.
    const pl = this.player;
    pl.attackCd = Math.max(0, pl.attackCd - dt);
    pl.bowCd = Math.max(0, pl.bowCd - dt);
    pl.boomCd = Math.max(0, pl.boomCd - dt);
    pl.invuln = Math.max(0, pl.invuln - dt);
    pl.hurtT = Math.max(0, pl.hurtT - dt);
    if (pl.attackT > 0) pl.attackT = Math.max(0, pl.attackT - dt);
    this.shake = Math.max(0, this.shake - dt * 18);

    if (this.fishing) {
      if (!UI.isFishingUIOpen()) this.fishing = null;
      else this.updateFishing(dt);
    }

    if (!blocked && !this.fishing) this.moveLocal(dt);
    else pl.moving = false;

    if (sim) {
      if (this.role !== 'client') {
        this.advanceClockAndRegion(dt);
      }
      if (this.scene.k === 'd') this.updateDungeonHost(dt, sim);
      else this.updateOverworldHost(dt, sim);
    }
    if (this.role === 'host' || this.role === 'single') {
      Combat.updateEnemiesHost(this, dt);
      Combat.updateProjectilesHost(this, dt);
      Combat.updateDropsHost(this, dt);
      if (this.scene.k === 'd') this.checkRoomCleared();
      this.updateBossMusic();
      this.hostSnapshotTick(dt);
    } else if (this.role === 'client') {
      Combat.updateClientProxies(this, dt);
      if (!blocked) Combat.updateClientLocalCombat(this, dt, blocked);
      this.clientStateAcc = (this.clientStateAcc || 0) + dt;
      if (this.clientStateAcc >= 0.07) { this.clientStateAcc = 0; this.sendClientState(); }
    }
    Combat.interpolateRemotePlayers(this, dt);
    Combat.updateFx(this, dt);
    if (this.scene.k === 'ow' && !blocked) this.updateRegion(false);
    this.updateCamera(dt);
    this.updatePromptTick(dt);
    this.hudAcc += dt;
    if (this.hudAcc > 0.15) { this.hudAcc = 0; this.updateHud(); }
    this.saveAcc += dt;
    if (this.saveAcc > 6) { this.saveAcc = 0; this.saveGame(); }
  }

  updateCamera(dt) {
    if (this.scene.k === 'd') {
      this.cam.x = 0;
      this.cam.y = 2;
      return;
    }
    const ww = this.world.w * TILE;
    const wh = this.world.h * TILE;
    const tx = clamp(this.player.x - VIEW_W / 2, 0, ww - VIEW_W);
    const ty = clamp(this.player.y - VIEW_H / 2, 0, wh - VIEW_H);
    const k = 1 - Math.exp(-10 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    if (!this.camInit) { this.camInit = true; this.cam.x = tx; this.cam.y = ty; }
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase();
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (this.chatOpen) return; // the chat input handles its own keys
      if (tag === 'input' || tag === 'textarea') return;
      if (this.state !== 'playing') return;
      if (KEY_BLOCK.has(k)) e.preventDefault();
      if (this.keys.has(k)) return;
      this.keys.add(k);
      this.onKeyPress(k, e);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete((e.key || '').toLowerCase());
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  onKeyPress(k, e) {
    if (k === 'escape') {
      if (this.fishing) { this.cancelFishing(); return; }
      if (UI.isModalOpen()) { UI.closeModal(); return; }
      if (UI.isDialogueOpen()) { UI.closeDialogue(); return; }
      this.openPause();
      return;
    }
    if (this.fishing) {
      if (k === ' ' || k === 'f' || k === 'e') { e?.preventDefault?.(); this.reelFishing(); }
      return;
    }
    if (UI.isModalOpen() || UI.isDialogueOpen()) return;
    switch (k) {
      case 'j': case 'z': Combat.performLocalAttack(this, 'sword'); break;
      case 'k': case 'x': Combat.performLocalAttack(this, 'bow'); break;
      case 'r': Combat.performLocalAttack(this, 'boomerang'); break;
      case 'q': this.quickPotion(); break;
      case 'e': case 'enter': this.interact(); break;
      case 'f': this.tryFish(false); break;
      case 'i': this.openInventory(); break;
      case 'm': this.openMap(); break;
      case 'l': this.openJournal(); break;
      case 'c': this.openCharacter(); break;
      case 't': this.openChat(); break;
      default: break;
    }
  }

  onHudAction(action) {
    if (this.state !== 'playing') return;
    if (UI.isModalOpen()) return;
    if (action === 'inventory') this.openInventory();
    else if (action === 'map') this.openMap();
    else if (action === 'journal') this.openJournal();
    else if (action === 'character') this.openCharacter();
    else if (action === 'chat') this.openChat();
    else if (action === 'menu') this.openPause();
  }

  // -------------------------------------------------------------------------
  // Local movement
  // -------------------------------------------------------------------------

  moveLocal(dt) {
    const pl = this.player;
    const k = this.keys;
    let dx = 0, dy = 0;
    if (k.has('a') || k.has('arrowleft')) dx -= 1;
    if (k.has('d') || k.has('arrowright')) dx += 1;
    if (k.has('w') || k.has('arrowup')) dy -= 1;
    if (k.has('s') || k.has('arrowdown')) dy += 1;
    if (!dx && !dy) { pl.moving = false; return; }
    pl.moving = true;
    pl.animT += dt;
    if (Math.abs(dx) >= Math.abs(dy)) pl.dir = dx > 0 ? 'right' : 'left';
    else pl.dir = dy > 0 ? 'down' : 'up';
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const sp = computeStats(this.profile).moveSpeed;
    const speed = pl.boat ? 104 : sp;
    const nx = pl.x + dx * speed * dt;
    const ny = pl.y + dy * speed * dt;
    if (this.scene.k === 'd') {
      if (canWalkRoom(this.scene.room, nx, pl.y, 5)) pl.x = nx;
      if (canWalkRoom(this.scene.room, pl.x, ny, 5)) pl.y = ny;
      pl.x = clamp(pl.x, 24, 456);
      pl.y = clamp(pl.y, 26, 242);
    } else if (pl.boat) {
      if (canSail(this.world, nx, pl.y, 6)) pl.x = nx;
      if (canSail(this.world, pl.x, ny, 6)) pl.y = ny;
    } else {
      if (canWalkFoot(this.world, nx, pl.y)) pl.x = nx;
      if (canWalkFoot(this.world, pl.x, ny)) pl.y = ny;
      pl.x = clamp(pl.x, 14, this.world.w * TILE - 14);
      pl.y = clamp(pl.y, 14, this.world.h * TILE - 14);
    }
  }

  // -------------------------------------------------------------------------
  // Small helpers used by other modules
  // -------------------------------------------------------------------------

  isLocalBlocked() {
    return this.state !== 'playing' || UI.isModalOpen() || UI.isDialogueOpen() || this.chatOpen || !!this.fishing;
  }

  lookForProfile() {
    return this.profile ? gearLook(this.profile) : null;
  }

  uiToast(text, kind = 'info', ms = 3600) {
    UI.toast(text, kind, ms);
  }

  addFx(x, y, text, color, ttl) {
    Combat.addFx(this, x, y, text, color, ttl);
  }

  placeLocalPlayer(x, y) {
    const pl = this.player;
    pl.x = x;
    pl.y = y;
    pl.boat = false;
    pl.moving = false;
    this.camInit = false;
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (this.state === 'title' || !this.profile) { this.renderTitle(); return; }
    const cam = this.cam;
    const t = this.time;
    const shakeX = this.shake > 0.2 ? Math.round((Math.random() * 2 - 1) * this.shake) : 0;
    const shakeY = this.shake > 0.2 ? Math.round((Math.random() * 2 - 1) * this.shake) : 0;
    if (this.scene.k === 'ow') {
      const hour = this.profile.hour;
      ctx.save();
      ctx.translate(shakeX, shakeY);
      drawOverworld(ctx, this.world, cam, t, { flags: this.worldFlags(), hour, nearSign: this.nearSignId || null });
      ctx.translate(-cam.x, -cam.y);
      this.renderEntities(ctx, t, true);
      ctx.restore();
    } else {
      const room = this.scene.room;
      if (!room) { this.renderTitle(); return; }
      ctx.save();
      ctx.translate(shakeX, shakeY);
      drawDungeonRoom(ctx, room, cam, t, {
        exitOpen: room.kind === 'start' || !!room.isCleared || this.scene.cleared,
        dungeonChestOpen: this.chestOpened(),
      });
      ctx.translate(-cam.x, -cam.y);
      this.renderEntities(ctx, t, false);
      ctx.restore();
    }
    const boss = this.enemies.find((e) => e.boss && !e.dead);
    if (boss) drawBossBar(ctx, boss);
  }

  renderTitle() {
    const ctx = this.ctx;
    const t = this.titleTime;
    const cx = 1800 + Math.sin(t * 0.11) * 170;
    const cy = 1310 + Math.cos(t * 0.08) * 105;
    const cam = {
      x: clamp(cx - VIEW_W / 2, 0, this.world.w * TILE - VIEW_W),
      y: clamp(cy - VIEW_H / 2, 0, this.world.h * TILE - VIEW_H),
    };
    const hour = 17.5 + Math.sin(t * 0.05) * 1.5;
    drawOverworld(ctx, this.world, cam, t, { flags: { beacons: { beacon_0: true, beacon_1: true }, chests: {} }, hour, nearSign: null });
  }

  renderEntities(ctx, t, overworld) {
    const pl = this.player;
    const look = this.profile ? gearLook(this.profile) : null;
    // NPCs.
    if (overworld) {
      for (const npc of this.world.npcs) {
        if (Math.abs(npc.x - pl.x) > VIEW_W * 0.75 + 30 || Math.abs(npc.y - pl.y) > VIEW_H * 0.75 + 30) continue;
        drawNpc(ctx, npc, t);
      }
    }
    // Drops.
    for (const d of this.drops) {
      const bob = Math.round(Math.sin(t * 5 + d.id) * 1.4);
      const x = Math.round(d.x), y = Math.round(d.y) + bob;
      if (d.kind === 'coin') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x - 3, y + 2, 7, 3);
        ctx.fillStyle = '#ffd34d';
        ctx.fillRect(x - 2, y - 3, 5, 5);
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(x - 1, y - 2, 2, 2);
      } else if (d.kind === 'mat') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x - 4, y + 3, 8, 3);
        ctx.fillStyle = '#9fe8ff';
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.fillStyle = '#e8fbff';
        ctx.fillRect(x - 1, y - 1, 2, 2);
      } else if (d.kind === 'ore') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x - 4, y + 3, 9, 3);
        ctx.fillStyle = '#ff8a3d';
        ctx.fillRect(x - 3, y - 4, 7, 7);
        ctx.fillStyle = '#ffe08a';
        ctx.fillRect(x - 1, y - 2, 3, 3);
      } else if (d.kind === 'heal') {
        ctx.fillStyle = '#ff5b6a';
        ctx.fillRect(x - 3, y - 1, 3, 3);
        ctx.fillRect(x, y - 4, 3, 3);
        ctx.fillRect(x, y - 1, 3, 3);
        ctx.fillRect(x + 3, y - 1, 3, 3);
        ctx.fillRect(x - 1, y - 3, 3, 3);
        ctx.fillRect(x - 1, y + 1, 3, 3);
      }
    }
    // Enemies.
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.hitT > 0) {
        ctx.save();
        ctx.globalAlpha = 1;
        drawEnemy(ctx, e, t);
        ctx.restore();
      } else drawEnemy(ctx, e, t);
    }
    // Projectiles.
    this.renderProjectiles(ctx, t);
    // Remote players.
    for (const rp of this.remotePlayers.values()) {
      const frame = rp.moving ? 1 + (Math.floor(t * 8 + (rp.x | 0)) % 2) : 0;
      if (rp.boat) {
        drawBoat(ctx, Math.round(rp.x), Math.round(rp.y), rp.dir || 'down', rp.look || look, t);
        drawHero(ctx, Math.round(rp.x), Math.round(rp.y) - 6, rp.dir || 'down', 0, rp.look || look, { scale: 0.9 });
      } else {
        drawHero(ctx, Math.round(rp.x), Math.round(rp.y), rp.dir || 'down', frame, rp.look || look, { alpha: rp.connected === false ? 0.4 : 1 });
      }
      if (rp.attackT > 0 && rp.attackDir) drawSlash(ctx, Math.round(rp.x), Math.round(rp.y), rp.attackDir, 1 - rp.attackT / 0.16, '#bfe8ff', 24);
      // Name plate and voice dot.
      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const label = rp.name || 'Adventurer';
      const w = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(8,10,20,0.6)';
      ctx.fillRect(Math.round(rp.x - w / 2 - 3), Math.round(rp.y - 34), Math.round(w + 6), 9);
      ctx.fillStyle = rp.isHost ? '#ffe7b0' : '#9fe8ff';
      ctx.fillText(label, Math.round(rp.x), Math.round(rp.y - 27));
      if (rp.voiceOn) {
        ctx.fillStyle = '#7dffb0';
        ctx.fillRect(Math.round(rp.x + w / 2 + 5), Math.round(rp.y - 33), 4, 4);
      }
    }
    // Local hero.
    if (look) {
      const frame = pl.moving ? 1 + (Math.floor(pl.animT * 9) % 2) : 0;
      const flash = pl.invuln > 0 && Math.floor(t * 18) % 2 === 0;
      if (pl.boat) {
        drawBoat(ctx, Math.round(pl.x), Math.round(pl.y), pl.dir, look, t);
        drawHero(ctx, Math.round(pl.x), Math.round(pl.y) - 6, pl.dir, 0, look, { scale: 0.9, alpha: flash ? 0.5 : 1 });
      } else {
        drawHero(ctx, Math.round(pl.x), Math.round(pl.y), pl.dir, frame, look, { alpha: flash ? 0.45 : 1 });
      }
      if (pl.attackT > 0) {
        const total = 0.2;
        drawSlash(ctx, Math.round(pl.x), Math.round(pl.y), pl.attackDir, clamp(1 - pl.attackT / total, 0, 1), '#fff6d6', 26);
      }
    }
    // Floating text.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '6px "Press Start 2P", monospace';
    for (const f of this.fx) {
      ctx.globalAlpha = clamp(f.ttl / (f.maxTtl || 0.9), 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color || '#fff2b0';
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  renderProjectiles(ctx, t) {
    const arrow = (p) => {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = '#d9c39a';
      ctx.fillRect(-7, -1, 11, 2);
      ctx.fillStyle = '#fff6d6';
      ctx.fillRect(4, -2, 4, 4);
      ctx.fillStyle = '#8a5a3a';
      ctx.fillRect(-8, -2, 2, 1);
      ctx.fillRect(-8, 1, 2, 1);
      ctx.restore();
    };
    const boom = (p, angle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#e8b347';
      ctx.fillRect(-5, -2, 10, 4);
      ctx.fillStyle = '#fff0b0';
      ctx.fillRect(-2, -5, 4, 10);
      ctx.fillStyle = '#7a5a2a';
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    const orb = (p) => {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = p.color || '#ffcf6b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.r || 3) + 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.r || 3) + 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
    };
    for (const p of this.projectiles) {
      if (p.kind === 'arrow') arrow(p);
      else if (p.kind === 'boomerang') boom(p, t * 16);
    }
    for (const p of this.localProjectiles) arrow(p);
    for (const b of this.localBoomerangs) boom(b, b.angle || 0);
    for (const p of this.enemyProjectiles) orb(p);
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------

  updateHud() {
    const p = this.profile;
    if (!p) return;
    let trackerHtml = '';
    const main = currentMain(p);
    if (main) {
      trackerHtml = `<div class="tracker-main"><b>${esc(main.act.title)}</b><span>${esc(main.step.text)}</span></div>`;
    } else {
      trackerHtml = '<div class="tracker-main"><b>Main story complete</b><span>Emberleaf is yours to explore.</span></div>';
    }
    const active = activeSideCount(p);
    const done = Object.keys(p.side?.completed || {}).length;
    trackerHtml += `<div class="tracker-side">Side quests: ${active} active · ${done} done</div>`;
    const party = [{ name: p.name, color: this.myColor, self: true, isHost: this.role !== 'client', isClient: false }];
    for (const rp of this.remotePlayers.values()) party.push({ name: rp.name, color: rp.color, isHost: rp.id === 'host', isClient: rp._guest || rp.id !== 'host' });
    UI.updateHud({
      profile: p,
      timeText: dayLabel(p),
      regionName: this.scene.k === 'd' ? (DUNGEON_BY_ID[this.scene.id]?.name || 'Dungeon') : (REGIONS[this.curRegion]?.name || ''),
      trackerHtml,
      party,
      roomCode: this.role === 'single' ? null : this.net.code,
      isHost: this.role !== 'client',
    });
  }

  // -------------------------------------------------------------------------
  // Host-side per-frame world logic
  // -------------------------------------------------------------------------

  advanceClockAndRegion(dt) {
    const p = this.profile;
    p.hour += (dt * 2.5) / 60;
    if (p.hour >= 24) { p.hour -= 24; p.day += 1; }
  }

  updateOverworldHost(dt, sim) {
    if (!sim) return;
    this.updateOverworldSpawns(dt);
  }

  updateDungeonHost() {
    // Dungeon enemy updates are handled generically by Combat.updateEnemiesHost.
  }

  checkRoomCleared() {
    const sc = this.scene;
    if (sc.k !== 'd' || !sc.room) return;
    if (sc.room.isCleared || sc.cleared) return;
    if (!sc.room.spawns || sc.room.spawns.length === 0) return;
    if (this.enemies.some((e) => !e.dead)) return;
    sc.room.isCleared = true;
    sc.cleared = true;
    this.audio.sfx('open');
    UI.toast(sc.room.kind === 'boss' ? 'The guardian falls. The way opens!' : 'The seal breaks! The way opens.', 'info', 2800);
    this.addFx(this.player.x, this.player.y - 34, sc.room.kind === 'boss' ? 'CLEARED!' : 'OPEN!', '#8be9c1', 1.3);
  }

  updateBossMusic() {
    if (this.role === 'client') return;
    if (this.scene.k !== 'd') return;
    const room = this.scene.room;
    if (!room) return;
    if (room.kind === 'boss' && this.enemies.some((e) => e.boss && !e.dead)) this.audio.setTrack('boss');
    else if (this.audio.track === 'boss') this.audio.setTrack('dungeon');
  }
}

Object.assign(Game.prototype, playMixin, netMixin);
