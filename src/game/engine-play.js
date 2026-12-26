// Gameplay mixin for the Game class: title flow, saving, world interactions, shops, quests,
// loot, dialogue, fishing, rest, death and pause menus.

import {
  TILE, TOWNS, TOWN_BY_ID, REGIONS, DUNGEONS, DUNGEON_BY_ID, ISLANDS,
} from '../data/worlddata.js';
import { GEAR, WEAPONS, MATERIALS, CONSUMABLES } from '../data/items.js';
import {
  currentMain, advanceSideQuests, syncGatherQuests, checkMainProgress, acceptSideQuest, abandonSideQuest,
  SIDE_QUEST_LIST, activeSideCount,
} from '../data/quests.js';
import {
  createProfile, migrateProfile, gearLook, equipGear, unequipGear, usePotion, buyGear, buyConsumable,
  sellGear, sellMaterial, buyback, upgradeWeapon, reforgeGear, applyAppearance, dyeGear, addGear, addMaterial,
  addConsumable, maxHp, SAVE_KEY, DYE_COST,
} from './inventory.js';
import { advanceClock, prepareDungeonRun, recordDungeonClear, formatHour, dungeonName } from './time.js';
import { canWalkFoot, canSail, regionAt } from './world.js';
import { generateRoom, getRoomCount } from './dungeon.js';
import { dialogueForNpc, elderHallLore } from '../data/dialogue.js';
import * as UI from './ui.js';
import * as Menus from './menus.js';
import * as Combat from './combat.js';
import { clamp, loadJSON, saveJSON, esc, normalizeCode } from '../core/utils.js';

const BOOMERANG_PRICE = 180;
void DUNGEONS; void ISLANDS; void DYE_COST;

const CLOSE_ICON = '';

function grantedText(list) {
  return (list || []).map((g) => {
    if (g.startsWith('gear:')) return GEAR[g.slice(5)]?.name || 'gear';
    if (g.startsWith('weapon:')) return WEAPONS[g.slice(7)]?.name || 'weapon';
    return g;
  }).join(', ');
}

export const playMixin = {
  // -------------------------------------------------------------------------
  // Title flow
  // -------------------------------------------------------------------------

  showTitle() {
    this.state = 'title';
    this.role = 'single';
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.profile = null;
    this.fishing = null;
    this.chatOpen = false;
    this.remotePlayers.clear();
    this.enemies = [];
    this.drops = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.fx = [];
    this.scene = { k: 'ow' };
    this.curRegion = null;
    this.curTown = null;
    this.pendingEnding = false;
    this.savedProfile = this.loadSavedProfile();
    UI.hideVeil();
    UI.showTitle();
    UI.setContinueAvailable(!!this.savedProfile);
    UI.renderChat([], false);
    UI.setPrompt('');
    this.audio.setTrack('title');
  },

  loadSavedProfile() {
    const raw = loadJSON(SAVE_KEY, null);
    if (!raw || typeof raw !== 'object') return null;
    const p = raw.profile || raw;
    return migrateProfile(p);
  },

  onTitleAction(act) {
    if (act === 'new') this.openCreatorForNew('single');
    else if (act === 'host') this.openCreatorForNew('host');
    else if (act === 'continue') {
      const p = this.loadSavedProfile();
      if (!p) { UI.titleNotice('No saved adventure found in this browser.'); UI.setContinueAvailable(false); return; }
      this.startGame(p, { resume: true });
    } else if (act === 'join') {
      if (this.pendingJoinCode) { const c = this.pendingJoinCode; this.pendingJoinCode = null; this.joinWithCode(c); }
      else this.openJoinModal();
    } else if (act === 'help') {
      Menus.showHelp({});
    }
  },

  openCreatorForNew(mode) {
    UI.openCreator({
      title: mode === 'host' ? 'Create Your Host Hero' : 'Create Your Hero',
      subtitle: mode === 'host'
        ? 'This hero leads the shared world. Friends join with your room code at any time.'
        : 'Your legend starts with a look. Everything can be changed later at any Mirror & Thread tailor.',
      submitLabel: mode === 'host' ? 'Create & Open Room' : 'Begin Adventure',
      name: '',
      onSubmit: ({ name, appearance }) => {
        const p = createProfile({ name, appearance });
        this.startGame(p);
        if (mode === 'host') this.startHosting(true);
      },
      onCancel: () => {},
    });
  },

  startGame(profile, opts = {}) {
    this.profile = profile;
    this.role = 'single';
    this.myId = 'host';
    this.myColor = '#ffffff';
    this.net.leave(true);
    Combat.resetTransient(this);
    this.enemies = [];
    this.scene = { k: 'ow' };
    this.fishing = null;
    this.chatOpen = false;
    this.chatMessages = [];
    this.endingShown = !!profile.finished;
    this.pendingEnding = false;
    this.dungeonChests = { ...(profile.flags?.misc?.dchests || {}) };
    this.player = this.makePlayer(0, 0);
    const sp = profile.safePos;
    if (opts.resume && sp && canWalkFoot(this.world, sp.x, sp.y)) this.placeLocalPlayer(sp.x, sp.y);
    else this.placeAtEmberfall();
    this.state = 'playing';
    this.camInit = false;
    UI.hideTitle();
    UI.setHudVisible(true);
    UI.hideVeil();
    UI.closeModal({ silent: true });
    UI.closeDialogue();
    UI.closeCreator(true);
    UI.closeFishingUI();
    UI.openChatBoxUI(false);
    this.audio.init();
    this.audio.setTrack('overworld');
    this.curRegion = null;
    this.curTown = null;
    UI.renderChat(this.chatMessages, false);
    this.updateRegion(true);
    if (opts.resume) UI.titleNotice('Welcome back to Emberleaf.');
    this.updateHud();
    this.saveGame();
  },

  placeAtEmberfall() {
    const t = TOWN_BY_ID.emberfall;
    let x = t.tx * TILE + 8;
    let y = (t.ty + 1) * TILE + 8;
    if (!canWalkFoot(this.world, x, y)) {
      for (let r = 8; r <= 80 && !canWalkFoot(this.world, x, y); r += 8) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const nx = t.tx * TILE + 8 + Math.cos(a) * r;
          const ny = t.ty * TILE + 8 + Math.sin(a) * r;
          if (canWalkFoot(this.world, nx, ny)) { x = nx; y = ny; break; }
        }
      }
    }
    this.placeLocalPlayer(x, y);
    this.player.dir = 'down';
  },

  saveGame() {
    const p = this.profile;
    if (!p) return;
    if (this.scene.k === 'ow' && !this.player.boat && canWalkFoot(this.world, this.player.x, this.player.y)) {
      p.safePos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    }
    p.flags.misc = p.flags.misc || {};
    p.flags.misc.dchests = { ...this.dungeonChests };
    try { saveJSON(SAVE_KEY, { v: 1, savedAt: Date.now(), profile: p }); } catch { /* storage full or blocked */ }
    this.savedProfile = p;
  },

  returnToTitle() {
    this.saveGame();
    if (this.role === 'client') this.leaveClientSession(true);
    else if (this.role === 'host') this.endHostSession(true);
    this.saveGame();
    this.showTitle();
  },

  // -------------------------------------------------------------------------
  // Region / banners / tracking
  // -------------------------------------------------------------------------

  updateRegion(force) {
    if (this.scene.k !== 'ow' || !this.profile) return;
    const tx = Math.floor(this.player.x / TILE);
    const ty = Math.floor(this.player.y / TILE);
    const rid = regionAt(tx, ty);
    let town = null;
    for (const t of TOWNS) if (Math.hypot(tx - t.tx, ty - t.ty) <= t.radius + 1.5) { town = t; break; }
    const townId = town ? town.id : null;
    if (!force && rid === this.curRegion && townId === this.curTown) return;
    const regionChanged = rid !== this.curRegion;
    const townChanged = townId !== this.curTown;
    this.curRegion = rid;
    this.curTown = townId;
    const reg = REGIONS[rid] || REGIONS.vale;
    if (town) {
      if (force || townChanged) UI.showLocationBanner(town.name, town.tagline || reg.name);
      if (this.profile.lastTown !== townId || force) this.profile.lastTown = townId;
      if (!this.profile.flags.visited[townId]) {
        this.profile.flags.visited[townId] = true;
        this.profile.stats.discovered = (this.profile.stats.discovered || 0) + 1;
      }
    } else if (force || regionChanged) {
      UI.showLocationBanner(reg.name, `Danger tier ${reg.tier} · ${reg.desc || ''}`.slice(0, 90));
      if (!this.profile.flags.visited[rid]) {
        this.profile.flags.visited[rid] = true;
        this.profile.stats.discovered = (this.profile.stats.discovered || 0) + 1;
      }
    }
    if (this.audio.track !== 'boss') this.audio.setTrack(town ? 'town' : 'overworld');
  },

  // -------------------------------------------------------------------------
  // Interaction discovery
  // -------------------------------------------------------------------------

  findInteraction() {
    const p = this.player;
    const world = this.world;
    this.nearSignId = null;
    if (p.boat) {
      const land = this.findLandingSpot();
      return land ? { kind: 'land', o: land, label: 'Step Ashore' } : null;
    }
    const flags = this.worldFlags();
    let best = null;
    let bd = Infinity;
    const consider = (kind, o, label, r, ix, iy) => {
      const d = Math.hypot((ix ?? o.x) - p.x, (iy ?? o.y) - p.y);
      if (d < r && d < bd) { bd = d; best = { kind, o, label }; }
    };
    for (const b of world.buildings) consider('building', b, `Enter ${b.shortName}`, 26, b.ix, b.iy);
    for (const portal of world.portals) consider('portal', portal, `Enter ${portal.name}`, 32);
    for (const b of world.beacons) if (!flags.b?.[b.id]) consider('beacon', b, `Light ${b.name}`, 34);
    for (const c of world.chests) if (!flags.c?.[c.id]) consider('chest', c, 'Open Chest', 24);
    for (const b of world.boards) consider('board', b, 'Read Quest Board', 26);
    for (const s of world.signs) consider('sign', s, 'Read Signpost', 24);
    for (const n of world.npcs) consider('npc', n, `Talk to ${n.name}`, 30);
    for (const d of world.docks) consider('dock', d, `Launch Boat · ${d.name}`, 30);
    for (const f of world.fishingSpots) consider('fish', f, `Fish · ${REGIONS[f.region]?.fishName || 'Fishing Spot'}`, 26);
    for (const s of world.springs) consider('spring', s, 'Rest at Fairy Spring', 34);
    for (const c of world.camps) consider('camp', c, 'Rest at Wayfarer Camp', 34);
    for (const r of world.ruins) consider('ruin', r, 'Study Old Ruin', 34);
    if (best?.kind === 'sign') this.nearSignId = best.o.id;
    return best;
  },

  findLandingSpot() {
    const pl = this.player;
    for (let r = 10; r <= 32; r += 4) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = pl.x + Math.cos(a) * r;
        const y = pl.y + Math.sin(a) * r;
        if (canWalkFoot(this.world, x, y, 5)) return { x, y };
      }
    }
    return null;
  },

  dungeonPrompt() {
    const p = this.player;
    const room = this.scene.room;
    if (!room) return '';
    if (room.chest && !this.chestOpened() && Math.hypot(p.x - room.chest.x, p.y - room.chest.y) < 28) return '<kbd>E</kbd> Open Chest';
    if (room.kind === 'start' && p.x < 48) return '<kbd>E</kbd> Leave Dungeon';
    if (p.x > 428) {
      if (room.kind === 'boss' && room.isCleared) return '<kbd>E</kbd> Return to the Surface';
      if (!room.isCleared) return 'Sealed — defeat every guardian';
      return '<kbd>E</kbd> Go Deeper';
    }
    return '';
  },

  updatePromptTick(dt) {
    this.promptAcc += dt;
    if (this.promptAcc < 0.1) return;
    this.promptAcc = 0;
    if (this.isLocalBlocked()) { UI.setPrompt(''); return; }
    if (this.scene.k === 'd') { UI.setPrompt(this.dungeonPrompt()); return; }
    const it = this.findInteraction();
    UI.setPrompt(it ? `<kbd>E</kbd> ${esc(it.label)}` : '');
  },

  // -------------------------------------------------------------------------
  // Interact
  // -------------------------------------------------------------------------

  interact() {
    if (this.state !== 'playing' || this.isLocalBlocked()) return;
    if (this.scene.k === 'd') { this.dungeonInteract(); return; }
    const it = this.findInteraction();
    if (!it) return;
    switch (it.kind) {
      case 'land': this.tryLand(); break;
      case 'building': this.openBuilding(it.o); break;
      case 'portal': this.enterPortal(it.o); break;
      case 'beacon': this.lightBeacon(it.o); break;
      case 'chest': this.requestWorldChest(it.o.id); break;
      case 'board': this.openBoard(TOWN_BY_ID[it.o.townId]); break;
      case 'sign': this.audio.sfx('talk'); this.openDialogue({ name: 'Signpost', badge: REGIONS[regionAt(it.o.tx, it.o.ty)]?.name || '', text: esc(it.o.text) }); break;
      case 'npc': this.talkNpc(it.o); break;
      case 'dock': this.launchBoat(it.o); break;
      case 'fish': this.tryFish(false); break;
      case 'spring': this.useSpring(it.o); break;
      case 'camp': this.useCamp(it.o); break;
      case 'ruin': this.readRuin(it.o); break;
      default: break;
    }
  },

  dungeonInteract() {
    const p = this.player;
    const room = this.scene.room;
    if (!room) return;
    if (room.chest && !this.chestOpened() && Math.hypot(p.x - room.chest.x, p.y - room.chest.y) < 28) { this.requestDungeonChest(); return; }
    if (room.kind === 'start' && p.x < 48) { this.requestExitDungeon('leave'); return; }
    if (p.x > 428) {
      if (room.kind === 'boss' && !room.isCleared) { UI.toast('The way is sealed. Defeat the guardian first.', 'warn'); this.audio.sfx('no'); return; }
      if (!room.isCleared) { UI.toast('The way is sealed. Defeat every guardian first.', 'warn'); this.audio.sfx('no'); return; }
      if (room.kind === 'boss') { this.requestExitDungeon('leave'); return; }
      this.requestExitDungeon('next');
    }
  },

  // -------------------------------------------------------------------------
  // Buildings & shops
  // -------------------------------------------------------------------------

  openBuilding(b) {
    const town = TOWN_BY_ID[b.townId];
    if (!town) return;
    this.audio.sfx('open');
    if (b.type === 'elder') {
      Menus.showElder(this.profile, { onTalk: () => { UI.closeModal({ silent: true }); this.elderTalk(); } });
    } else if (b.type === 'inn') this.openInn(town, b);
    else if (b.type === 'outfitter') this.openOutfitter(town, b);
    else if (b.type === 'smith') this.openSmith(town, b);
    else if (b.type === 'tailor') this.openTailor(town, b);
    else if (b.type === 'curio') { this.curioTab = 'buy'; this.openCurio(town, b); }
  },

  openOutfitter(town, b) {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showOutfitter(this.profile, town, b, h); };
    h.onBuyGear = (id) => {
      const r = buyGear(this.profile, id);
      UI.toast(r.msg, r.ok ? 'gear' : 'warn');
      this.audio.sfx(r.ok ? 'coin' : 'deny');
      if (r.ok) this.saveGame();
      reopen();
    };
    Menus.showOutfitter(this.profile, town, b, h);
  },

  openSmith(town, b) {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showSmith(this.profile, town, b, h); };
    h.onUpgradeWeapon = (kind) => {
      const r = upgradeWeapon(this.profile, kind);
      UI.toast(r.msg, r.ok ? 'gear' : 'warn', 4200);
      this.audio.sfx(r.ok ? 'forge' : 'deny');
      if (r.ok) {
        this.questEvent({ type: 'upgrade', weapon: kind, level: this.profile.weapons[kind] });
        this.checkMain();
        this.saveGame();
      }
      reopen();
    };
    h.onReforge = (uid) => {
      const r = reforgeGear(this.profile, uid);
      UI.toast(r.msg, r.ok ? 'gear' : 'warn', 4200);
      this.audio.sfx(r.ok ? 'forge' : 'deny');
      if (r.ok) this.saveGame();
      reopen();
    };
    Menus.showSmith(this.profile, town, b, h);
  },

  openTailor(town, b) {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showTailor(this.profile, town, b, h); };
    h.onAppearance = () => {
      UI.openCreator({
        mode: 'tailor',
        title: 'Change Appearance',
        subtitle: 'Style, hair, skin tone, hair color and outfit color are all free to change.',
        submitLabel: 'Apply Look',
        initial: this.profile.appearance,
        onSubmit: ({ appearance }) => {
          applyAppearance(this.profile, appearance);
          this.audio.sfx('select');
          UI.toast('A fresh look!', 'info');
          this.saveGame();
          this.openTailor(town, b);
        },
        onCancel: () => { reopen(); },
      });
    };
    h.onDye = (uid, color) => {
      const r = dyeGear(this.profile, uid, color);
      UI.toast(r.msg, r.ok ? 'info' : 'warn');
      this.audio.sfx(r.ok ? 'coin' : 'deny');
      if (r.ok) {
        this.questEvent({ type: 'dye' });
        this.saveGame();
      }
      reopen();
    };
    Menus.showTailor(this.profile, town, b, h);
  },

  openCurio(town, b) {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showCurio(this.profile, town, b, this.curioTab, h); };
    const ok = (r, kind = 'coin') => {
      UI.toast(r.msg, r.ok ? kind : 'warn');
      this.audio.sfx(r.ok ? 'coin' : 'deny');
      if (r.ok) this.saveGame();
    };
    h.onTab = (tab) => { this.curioTab = tab || 'buy'; reopen(); };
    h.onBuyGear = (id) => { ok(buyGear(this.profile, id), 'gear'); reopen(); };
    h.onBuyConsumable = (id) => { ok(buyConsumable(this.profile, id, 1), 'item'); reopen(); };
    h.onBuyBoomerang = () => {
      const p = this.profile;
      if (p.ownedWeapons.boomerang) { UI.toast('You already own the Gale Boomerang.', 'info'); return; }
      if (p.coins < BOOMERANG_PRICE) { UI.toast('Not enough coins.', 'warn'); this.audio.sfx('no'); return; }
      p.coins -= BOOMERANG_PRICE;
      p.ownedWeapons.boomerang = true;
      UI.toast('Bought the Gale Boomerang! Press R to throw it.', 'gear', 5200);
      this.audio.sfx('pickup');
      this.saveGame();
      reopen();
    };
    h.onBuyOre = () => {
      const price = MATERIALS.ember_ore?.price || 180;
      const p = this.profile;
      if (p.coins < price) { UI.toast('Not enough coins.', 'warn'); this.audio.sfx('no'); return; }
      p.coins -= price;
      addMaterial(p, 'ember_ore', 1);
      this.questEvent({ type: 'loot' });
      UI.toast('Bought 1 Ember Ore.', 'ore');
      this.audio.sfx('coin');
      this.saveGame();
      reopen();
    };
    h.onSellGear = (uid) => { ok(sellGear(this.profile, uid), 'coin'); reopen(); };
    h.onSellMaterial = (id) => { ok(sellMaterial(this.profile, id), 'coin'); reopen(); };
    h.onBuyback = (index) => { ok(buyback(this.profile, index), 'gear'); reopen(); };
    Menus.showCurio(this.profile, town, b, this.curioTab, h);
  },

  openInn(town, b) {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showInn(this.profile, town, b, h); };
    h.onSleep = (kind) => {
      const p = this.profile;
      const cost = kind === 'long' ? town.longRestCost : town.innCost;
      if (p.coins < cost) { UI.toast('Not enough coins for that room.', 'warn'); this.audio.sfx('no'); return; }
      p.coins -= cost;
      UI.closeModal({ silent: true });
      this.doRest(kind === 'long' ? 72 : 8, 9999, `You sleep at ${town.name} Inn for ${kind === 'long' ? 'three days and nights' : 'one night'}.`, kind);
    };
    void reopen;
    Menus.showInn(this.profile, town, b, h);
  },

  openBoard(town) {
    if (!town) return;
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showBoard(this.profile, town, h); };
    h.onAccept = (id) => {
      const r = acceptSideQuest(this.profile, id);
      UI.toast(r.msg || (r.ok ? 'Quest accepted.' : 'Could not accept that quest.'), r.ok ? 'quest' : 'warn', 4200);
      this.audio.sfx(r.ok ? 'quest' : 'deny');
      if (r.ok) this.saveGame();
      reopen();
    };
    this.audio.sfx('talk');
    Menus.showBoard(this.profile, town, h);
  },

  // -------------------------------------------------------------------------
  // Rest, springs, camps, ruins
  // -------------------------------------------------------------------------

  doRest(hours, heal, text, src) {
    const p = this.profile;
    advanceClock(p, hours);
    p.hp = Math.min(maxHp(p), p.hp + heal);
    p.stats.sleeps = (p.stats.sleeps || 0) + 1;
    this.audio.sfx('sleep');
    UI.fadeScreen(() => {
      UI.showLocationBanner(`Day ${p.day}`, formatHour(p.hour));
      UI.toast(text, 'info', 4200);
      if (this.role === 'host' && this.net.clientCount) this.addChatSys(`${p.name} rested ${hours} hours. The party clock moved on.`);
      this.saveGame();
      this.updateHud();
    }, src === 'inn' ? 'Sleeping…' : 'Resting by the fire…');
    p.hour = p.hour;
    this.questEvent({ type: 'sleep' });
    this.checkMain();
    this.updateHud();
  },

  useSpring(s) {
    const p = this.profile;
    if (p.hp >= maxHp(p)) UI.toast('The fairy spring glimmers. You are already at full hearts.', 'info', 2800);
    else {
      p.hp = maxHp(p);
      UI.toast('The fairy spring restores all of your hearts!', 'heart');
      this.addFx(this.player.x, this.player.y - 30, '+♥', '#ff9ab0', 1.3);
    }
    this.audio.sfx('heal');
    this.questEvent({ type: 'visit', kind: 'spring', region: s.region, poiId: s.id });
    this.checkMain();
  },

  useCamp(c) {
    this.questEvent({ type: 'visit', kind: 'camp', region: c.region, poiId: c.id });
    this.checkMain();
    this.openDialogue({
      name: c.name, badge: 'Wayfarer Camp',
      text: 'A ring of stones, dry firewood, and a pot someone left clean. Rest here for 8 in-game hours and recover some hearts?',
      buttons: [{ label: 'Rest (8h)', action: 'rest', primary: true }, { label: 'Leave', action: 'close' }],
    }, (a) => {
      if (a === 'rest') {
        UI.closeDialogue();
        this.doRest(8, Math.ceil(maxHp(this.profile) * 0.4), 'You wake at the camp, rested and mended.', 'camp');
      }
    });
  },

  readRuin(r) {
    const first = !this.profile.flags.misc?.[`ruin:${r.id}`];
    this.profile.flags.misc = this.profile.flags.misc || {};
    this.profile.flags.misc[`ruin:${r.id}`] = true;
    this.audio.sfx('talk');
    this.openDialogue({
      name: r.name, badge: 'Old Ruin',
      text: `<em>${esc(r.lore)}</em>${first ? '<br><br><span class="dialogue-whisper">You copied the inscription into your journal. (+1 discovery)</span>' : ''}`,
    });
    if (first) {
      this.profile.stats.discovered = (this.profile.stats.discovered || 0) + 1;
      this.saveGame();
    }
  },

  // -------------------------------------------------------------------------
  // NPC dialogue & main story
  // -------------------------------------------------------------------------

  openDialogue({ name, badge = '', text, buttons = [] }, onAction) {
    const btns = buttons.length ? buttons : [{ label: 'Farewell', action: 'close', primary: true }];
    UI.showDialogue({ name, badge, text, buttons: btns }, (action) => {
      if (action === 'close' || action === 'bye') { UI.closeDialogue(); return; }
      onAction?.(action);
    });
  },

  talkNpc(npc) {
    this.audio.sfx('talk');
    const res = this.questEvent({ type: 'talk', npcId: npc.id });
    const main = this.checkMain(npc.id);
    const town = TOWN_BY_ID[npc.town];
    if (npc.id === 'elder_emberfall') {
      const lore = elderHallLore('emberfall');
      let extra = '';
      if (main.completedActs.length) extra = `<br><br><span class="dialogue-whisper">“${esc(grantedText(main.completedActs.flatMap((c) => c.granted)))} — yours. You have earned every bit.”</span>`;
      this.openDialogue({
        name: npc.name, badge: 'Elder Hall',
        text: lore + extra,
        buttons: [{ label: 'Continue the Story', action: 'story', primary: true }, { label: 'Farewell', action: 'close' }],
      }, (action) => {
        if (action === 'story') { UI.closeDialogue(); this.elderTalk(); }
      });
      return;
    }
    let text = dialogueForNpc(npc, { hour: this.profile.hour, profile: this.profile });
    if (res.completed.length) text += `<br><br><span class="dialogue-whisper">Quest complete: ${esc(res.completed.map((c) => c.quest.title).join(', '))}. Thanks again!</span>`;
    if (main.completedActs.length) {
      text += `<br><br><span class="dialogue-whisper">${esc(npc.name)} presses a reward into your hands: ${esc(grantedText(main.completedActs.flatMap((c) => c.granted)))}.</span>`;
    }
    this.openDialogue({ name: npc.name, badge: town ? town.name : 'Emberleaf', text });
  },

  elderTalk() {
    const main = this.checkMain('elder_emberfall');
    if (this.pendingEnding) { this.pendingEnding = false; this.openEnding(); return; }
    const cur = currentMain(this.profile);
    if (!cur) {
      this.openDialogue({ name: 'Elder Maren', badge: 'Elder Hall', text: 'Elder Maren smiles at you over the hearth. “You did what no army could. Rest, wander, and let the roads remember peace.”' });
      return;
    }
    let text;
    if (main.completedActs.length) {
      text = `Elder Maren sets down the kettle. “${esc(main.completedActs.map((c) => c.act.title).join(' and '))} — finished, and by your own hand. Take this; you have earned it: ${esc(grantedText(main.completedActs.flatMap((c) => c.granted)))}.”`;
    } else {
      text = `Elder Maren studies the map by the hearth. “${esc(cur.act.intro)}”`;
    }
    text += `<br><br><span class="dialogue-whisper">Current act: ${esc(cur.act.title)}. ${esc(cur.step.text)}</span>`;
    this.openDialogue({ name: 'Elder Maren', badge: 'Elder Hall', text });
  },

  checkMain(talkNpcId) {
    const res = checkMainProgress(this.profile, talkNpcId ? { type: 'talk', npcId: talkNpcId } : null);
    this.announceMain(res);
    if (this.pendingEnding && talkNpcId !== 'elder_emberfall') {
      setTimeout(() => {
        if (this.pendingEnding && !UI.isDialogueOpen()) { this.pendingEnding = false; this.openEnding(); }
      }, 1400);
    }
    return res;
  },

  announceMain(res) {
    if (!res) return;
    for (const c of res.completedActs || []) {
      UI.toast(`Story act complete: ${c.act.title}`, 'main', 5200);
      if (c.granted?.length) UI.toast(`Reward: ${grantedText(c.granted)}`, 'item', 5200);
      this.audio.sfx('quest');
      this.addChatSys(`${this.profile.name} completed the story act “${c.act.title}”.`);
      this.saveGame();
    }
    for (const w of res.newWeapons || []) {
      UI.toast(`New weapon found: ${WEAPONS[w]?.name || w}!`, 'gear', 5600);
      this.audio.sfx('pickup');
    }
    if (res.finished && !this.endingShown) this.pendingEnding = true;
  },

  openEnding() {
    this.endingShown = true;
    this.pendingEnding = false;
    this.audio.setTrack('victory');
    UI.closeDialogue();
    UI.closeModal({ silent: true });
    UI.setPrompt('');
    Menus.showEnding(this.profile, {
      onContinue: () => { UI.closeModal({ silent: true }); this.audio.setTrack('overworld'); this.saveGame(); },
      onTitle: () => { UI.closeModal({ silent: true }); this.returnToTitle(); },
    });
    this.saveGame();
  },

  // -------------------------------------------------------------------------
  // Loot, quests, materials
  // -------------------------------------------------------------------------

  applyLoot(profile, loot) {
    const out = [];
    if (!loot) return out;
    if (loot.coins) {
      const c = Math.round(loot.coins);
      profile.coins += c;
      profile.stats.coinsEarned = (profile.stats.coinsEarned || 0) + c;
      out.push(`+${c} coins`);
    }
    if (loot.materials) {
      for (const [id, n] of Object.entries(loot.materials)) {
        if (!GEAR_SAFE_MAT(id) || !(n > 0)) continue;
        addMaterial(profile, id, n);
        out.push(`+${n} ${MATERIALS[id].name}`);
      }
    }
    if (loot.consumables) {
      for (const [id, n] of Object.entries(loot.consumables)) {
        if (!CONSUMABLES[id] || !(n > 0)) continue;
        addConsumable(profile, id, n);
        out.push(`+${n} ${CONSUMABLES[id].name}`);
      }
    }
    if (loot.gear) {
      for (const id of [].concat(loot.gear)) {
        if (!id || !GEAR[id]) continue;
        const it = addGear(profile, id);
        if (it) out.push(`+ ${GEAR[id].name}`);
      }
    }
    if (loot.heal) profile.hp = Math.min(maxHp(profile), profile.hp + loot.heal);
    return out;
  },

  giveLocal(loot, label = '') {
    const lines = this.applyLoot(this.profile, loot);
    if (lines.length) {
      UI.toast(label ? `${label}: ${lines.join(' · ')}` : lines.join(' · '), 'item', 4400);
      this.audio.sfx('pickup');
    }
    if (loot?.materials || loot?.gear) {
      const comp = syncGatherQuests(this.profile);
      this.announceSide(comp);
    }
    this.saveGame();
  },

  announceSide(completions) {
    for (const c of completions || []) {
      if (!c || !c.quest) continue;
      UI.toast(`Side quest complete: ${c.quest.title}`, 'quest', 5000);
      const g = grantedText(c.granted);
      if (g) UI.toast(`Reward: ${g}`, 'item', 4600);
      this.audio.sfx('quest');
      this.addChatSys(`${this.profile.name} completed “${c.quest.title}”.`);
    }
  },

  questEvent(event) {
    const p = this.profile;
    if (!p || !event) return { completed: [] };
    let completed = [];
    try { completed = advanceSideQuests(p, event) || []; } catch (err) { console.warn('side quest', err); }
    if (event.type === 'loot') {
      try { completed = completed.concat(syncGatherQuests(p) || []); } catch (err) { console.warn('gather quest', err); }
    }
    this.announceSide(completed);
    if (completed.length) this.saveGame();
    return { completed };
  },

  quickPotion() {
    const r = usePotion(this.profile);
    UI.toast(r.msg, r.ok ? 'heart' : 'warn', 2600);
    if (r.ok) this.audio.sfx('heal');
    this.updateHud();
  },

  // -------------------------------------------------------------------------
  // World chests, dungeon chests, beacons, boats
  // -------------------------------------------------------------------------

  chestOpened() {
    const key = this.scene.k === 'd' ? this.scene.room?.chestFlag : null;
    if (!key) return false;
    if (this.role === 'client') return !!this.wf?.dc?.[key];
    return !!this.dungeonChests[key];
  },

  requestWorldChest(chestId) {
    if (this.role === 'client') { this.net.sendToHost({ t: 'req-chest', kind: 'world', id: chestId }); return; }
    this.hostOpenWorldChest(chestId, 'host');
  },

  hostOpenWorldChest(chestId, taker) {
    const chest = this.world.chests.find((c) => c.id === chestId);
    if (!chest) return;
    const flags = this.profile.flags;
    if (flags.chests[chestId]) { if (taker === 'host') UI.toast('The chest is empty.', 'info', 2400); return; }
    const isle = ISLANDS.find((i) => i.chest === chestId);
    const loot = chest.loot || isle?.loot || { coins: 60 };
    flags.chests[chestId] = true;
    const grant = {
      coins: Math.round(loot.coins || 25),
      gear: loot.gear ? [loot.gear] : undefined,
      consumables: loot.potion ? { potion: loot.potion } : undefined,
    };
    this.audio.sfx('chest');
    this.addFx(chest.x, chest.y - 26, 'OPEN!', '#ffe08a', 1.1);
    this.grantTo(taker, grant, 'Chest');
    this.saveGame();
  },

  requestDungeonChest() {
    const key = this.scene.room?.chestFlag;
    if (!key) return;
    if (this.role === 'client') { this.net.sendToHost({ t: 'req-chest', kind: 'dungeon', key }); return; }
    this.hostOpenDungeonChest(key, 'host');
  },

  hostOpenDungeonChest(key, taker) {
    const sc = this.scene;
    if (sc.k !== 'd' || !sc.room?.chest || sc.room.chestFlag !== key) return;
    if (this.dungeonChests[key]) { if (taker === 'host') UI.toast('The chest is empty.', 'info', 2400); return; }
    this.dungeonChests[key] = true;
    const loot = sc.room.chest.loot || { coins: 30 };
    const grant = {
      coins: Math.round(loot.coins || 25),
      gear: loot.gear ? [loot.gear] : undefined,
      consumables: loot.potion ? { potion: loot.potion } : undefined,
    };
    this.audio.sfx('chest');
    if (sc.room.chest) this.addFx(sc.room.chest.x, sc.room.chest.y - 26, 'OPEN!', '#ffe08a', 1.1);
    this.grantTo(taker, grant, 'Dungeon chest');
    this.saveGame();
  },

  grantTo(taker, grant, label) {
    if (taker === 'host') this.giveLocal(grant, label);
    else this.net.sendTo(taker, { t: 'grant', loot: grant, label });
  },

  lightBeacon(b) {
    if (this.worldFlags().b?.[b.id]) { UI.toast('This beacon already burns bright.', 'info'); return; }
    if (this.role === 'client') { this.net.sendToHost({ t: 'req-beacon', id: b.id }); return; }
    this.hostLightBeacon(b.id, 'host');
  },

  hostLightBeacon(id, by) {
    const b = this.world.beacons.find((x) => x.id === id);
    if (!b || this.profile.flags.beacons[id]) return;
    this.profile.flags.beacons[id] = true;
    this.net.broadcast({ t: 'beacon', id });
    if (by === 'host') this.clientLightBeaconLocal(id, b, true);
    this.saveGame();
  },

  clientLightBeaconLocal(id, b, hostSide = false) {
    const bb = b || this.world.beacons.find((x) => x.id === id);
    if (!bb) return;
    this.profile.flags.beacons[id] = true;
    this.addFx(bb.x, bb.y - 46, 'BEACON LIT!', '#ffcf6b', 1.5);
    if (this.role !== 'client' || !hostSide) UI.toast(`${bb.name} is lit!`, 'main', 4200);
    this.audio.sfx('level');
    this.questEvent({ type: 'beacon', id });
    this.checkMain();
    this.saveGame();
  },

  launchBoat(dock) {
    const pl = this.player;
    if (pl.boat) return;
    let nx = dock.x + dock.dx * 16;
    let ny = dock.y + dock.dy * 16;
    if (!canSail(this.world, nx, ny, 6)) {
      let found = false;
      for (let r = 6; r <= 36 && !found; r += 3) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const x = dock.x + Math.cos(a) * r;
          const y = dock.y + Math.sin(a) * r;
          if (canSail(this.world, x, y, 6)) { nx = x; ny = y; found = true; break; }
        }
      }
      if (!found) { UI.toast('No open water to launch from here.', 'warn'); return; }
    }
    pl.boat = true;
    pl.x = nx;
    pl.y = ny;
    pl.dir = Math.abs(dock.dx) > Math.abs(dock.dy) ? (dock.dx > 0 ? 'right' : 'left') : (dock.dy > 0 ? 'down' : 'up');
    this.audio.sfx('boat');
    UI.toast('Boat launched! Sail with WASD. Press E near shore to land, F to fish.', 'info', 4400);
  },

  tryLand() {
    const pl = this.player;
    if (!pl.boat) return;
    const land = this.findLandingSpot();
    if (!land) { UI.toast('Sail closer to shore to land.', 'info', 2400); return; }
    pl.x = land.x;
    pl.y = land.y;
    pl.boat = false;
    this.audio.sfx('splash');
    const isle = this.world.islands.find((i) => Math.hypot(i.x - pl.x, i.y - pl.y) < i.radius + 10);
    if (isle) this.landOnIsland(isle);
  },

  landOnIsland(isle) {
    const p = this.profile;
    if (!p.stats.islands[isle.id]) {
      p.stats.islands[isle.id] = true;
      UI.showLocationBanner(isle.name, 'Island discovered');
      this.addChatSys(`${p.name} landed on ${isle.name}.`);
    }
    this.questEvent({ type: 'island', islandId: isle.id });
    this.checkMain();
    this.saveGame();
  },

  // -------------------------------------------------------------------------
  // Dungeons
  // -------------------------------------------------------------------------

  enterPortal(portal) {
    const d = DUNGEON_BY_ID[portal.dungeonId];
    if (!d) return;
    if (this.role === 'client') { this.net.sendToHost({ t: 'req-enter', dungeonId: d.id }); return; }
    this.enterDungeon(d.id);
  },

  enterDungeon(dungeonId) {
    const d = DUNGEON_BY_ID[dungeonId];
    if (!d) return;
    if (this.scene.k === 'ow' && !this.player.boat && canWalkFoot(this.world, this.player.x, this.player.y)) {
      this.profile.safePos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    }
    const run = prepareDungeonRun(this.profile, dungeonId);
    this.audio.sfx('open');
    UI.fadeScreen(() => {
      this.player.boat = false;
      this.enterDungeonRoom(dungeonId, run, 0);
      UI.showLocationBanner(d.name, `${d.tier >= 6 ? 'Perilous' : d.tier >= 4 ? 'Dangerous' : 'Uneasy'} · Tier ${d.tier}`);
      this.addChatSys(`${this.profile.name} entered ${d.name}.`);
    }, d.name);
  },

  enterDungeonRoom(dungeonId, run, index) {
    const d = DUNGEON_BY_ID[dungeonId];
    if (!d) return;
    const room = generateRoom(d, run, index);
    Combat.resetTransient(this);
    this.enemies = [];
    this.scene = { k: 'd', id: dungeonId, run, roomIndex: index, room, cleared: !!room.isCleared };
    this.player.x = room.entryPx.x;
    this.player.y = room.entryPx.y;
    this.player.dir = 'right';
    this.player.boat = false;
    this.player.moving = false;
    this.cam.x = 0;
    this.cam.y = 2;
    Combat.spawnRoomEnemies(this);
    this.audio.setTrack(room.kind === 'boss' ? 'boss' : 'dungeon');
    this.promptAcc = 1;
    if (this.role === 'host' && this.net.clientCount) this.addChatSys(`${d.name} — room ${index + 1} of ${getRoomCount(d)}.`);
  },

  advanceRoom() {
    const sc = this.scene;
    if (sc.k !== 'd') return;
    const d = DUNGEON_BY_ID[sc.id];
    if (!d) return;
    if (!sc.room?.isCleared && !sc.cleared) { UI.toast('The way is sealed. Defeat every guardian first.', 'warn'); this.audio.sfx('no'); return; }
    if (sc.roomIndex + 1 >= getRoomCount(d)) { this.finishDungeonRun(); return; }
    this.audio.sfx('open');
    UI.fadeScreen(() => { this.enterDungeonRoom(d.id, sc.run, sc.roomIndex + 1); }, `${d.name} — Room ${sc.roomIndex + 2}`);
  },

  finishDungeonRun() {
    this.scene = { k: 'ow' };
    Combat.resetTransient(this);
    this.enemies = [];
    this.player.boat = false;
    const sp = this.profile.safePos;
    if (sp && canWalkFoot(this.world, sp.x, sp.y)) this.placeLocalPlayer(sp.x, sp.y);
    else this.placeAtEmberfall();
    this.camInit = false;
    this.audio.setTrack('overworld');
    this.curRegion = null;
    this.curTown = null;
    this.updateRegion(true);
    this.promptAcc = 1;
  },

  requestExitDungeon(act) {
    if (this.role === 'client') { this.net.sendToHost({ t: 'req-exit', act }); return; }
    if (act === 'leave') { UI.fadeScreen(() => { this.finishDungeonRun(); UI.showLocationBanner('Back on the Surface', REGIONS[this.curRegion]?.name || ''); }, 'Leaving…'); }
    else this.advanceRoom();
  },

  // -------------------------------------------------------------------------
  // Fishing
  // -------------------------------------------------------------------------

  tryFish(fromBoat) {
    if (this.fishing || this.state !== 'playing' || this.isLocalBlocked()) return;
    if (this.scene.k !== 'ow') { if (fromBoat) return; return; }
    const pl = this.player;
    if (!pl.boat) {
      const it = this.findInteraction();
      if (!it || it.kind !== 'fish') {
        if (fromBoat) return;
        UI.toast('Stand beside a fishing ripple (look for the red bobber) to fish.', 'info', 3000);
        return;
      }
      this.startFishing(it.o.region, false);
      return;
    }
    const rid = regionAt(Math.floor(pl.x / TILE), Math.floor(pl.y / TILE));
    this.startFishing(rid, true);
  },

  startFishing(region, fromBoat) {
    const r = REGIONS[region] || REGIONS.vale;
    const zoneW = 20;
    const zs = 12 + Math.random() * (100 - zoneW - 24);
    this.fishing = {
      marker: Math.random() * 100, dir: Math.random() < 0.5 ? 1 : -1, speed: 56 + Math.random() * 30,
      zoneStart: zs, zoneEnd: zs + zoneW, region: r.id, fishName: r.fishName, fromBoat, t: 0,
    };
    UI.openFishingUI({
      regionName: r.id === 'cliffs' ? 'Highwind Cliffs' : r.name,
      targetFish: r.fishName,
      onReel: (action) => { if (action === 'reel') this.reelFishing(); else this.cancelFishing(); },
    });
    UI.updateFishingUI({ marker: this.fishing.marker, zoneStart: zs, zoneEnd: zs + zoneW, status: 'Press Space, F or E when the bobber crosses the glowing zone!', tone: null });
    this.audio.sfx('reel');
  },

  updateFishing(dt) {
    const f = this.fishing;
    if (!f) return;
    f.t += dt;
    f.marker += f.dir * f.speed * dt;
    if (f.marker >= 100) { f.marker = 100; f.dir = -1; }
    else if (f.marker <= 0) { f.marker = 0; f.dir = 1; }
    UI.updateFishingUI({ marker: f.marker, zoneStart: f.zoneStart, zoneEnd: f.zoneEnd });
  },

  reelFishing() {
    const f = this.fishing;
    if (!f) return;
    const hit = f.marker >= f.zoneStart && f.marker <= f.zoneEnd;
    this.finishFishing(hit, f);
  },

  cancelFishing() {
    if (!this.fishing) return;
    this.fishing = null;
    UI.closeFishingUI();
  },

  finishFishing(success, f) {
    this.fishing = null;
    UI.closeFishingUI();
    if (!success) {
      UI.toast('It slipped off the hook! Cast again when you are ready.', 'warn', 3200);
      this.audio.sfx('no');
      return;
    }
    const r = REGIONS[f.region] || REGIONS.vale;
    let fishId = r.fish;
    const roll = Math.random();
    if (roll < 0.05) fishId = 'fish_moon';
    else if (roll < 0.15) fishId = 'fish_boot';
    const name = MATERIALS[fishId]?.name || 'Fish';
    this.profile.stats.fishCaught = (this.profile.stats.fishCaught || 0) + 1;
    this.giveLocal({ materials: { [fishId]: 1 } }, fishId === 'fish_boot' ? 'Reeled in junk' : 'Catch!');
    if (fishId !== 'fish_boot') {
      this.questEvent({ type: 'fish', fish: fishId, region: f.region });
    }
    this.addFx(this.player.x, this.player.y - 30, name, '#9fe8ff', 1.5);
    this.audio.sfx('fish');
    this.checkMain();
  },

  // -------------------------------------------------------------------------
  // Death
  // -------------------------------------------------------------------------

  handleDeath() {
    const p = this.profile;
    if (!p) return;
    p.stats.deaths = (p.stats.deaths || 0) + 1;
    const loss = Math.min(60, Math.floor(p.coins * 0.1));
    p.coins = Math.max(0, p.coins - loss);
    p.hp = maxHp(p);
    this.audio.sfx('die');
    this.fishing = null;
    UI.closeFishingUI();
    UI.closeDialogue();
    UI.closeModal({ silent: true });
    UI.fadeScreen(() => {
      if (this.scene.k === 'd') this.finishDungeonRun();
      this.placeAtEmberfall();
      Combat.resetTransient(this);
      this.enemies = [];
      this.player.invuln = 2.5;
      this.player.boat = false;
      this.curRegion = null;
      this.curTown = null;
      UI.showLocationBanner('Emberfall', loss ? `You wake at the hearth. Lost ${loss} coins.` : 'You wake at the hearth, whole again.');
      UI.toast(loss ? `You fell and lost ${loss} coins. Your gear and quests are safe.` : 'You fell and woke at Emberfall. Your gear and quests are safe.', 'warn', 4600);
      this.saveGame();
      this.updateHud();
    }, 'You fall…');
  },

  // -------------------------------------------------------------------------
  // Menus
  // -------------------------------------------------------------------------

  openPause() {
    if (!this.profile) return;
    Menus.showPause(this.profile, { inSession: this.role !== 'single' }, {
      onSave: () => {
        this.saveGame();
        UI.toast('Adventure saved in this browser.', 'info');
        this.audio.sfx('pickup');
      },
      onMenu: (action) => {
        UI.closeModal({ silent: true });
        if (action === 'inventory') this.openInventory();
        else if (action === 'character') this.openCharacter();
        else if (action === 'journal') this.openJournal();
        else if (action === 'map') this.openMap();
        else if (action === 'coop') this.openCoopModal();
        else if (action === 'help') Menus.showHelp({});
        else if (action === 'title') this.returnToTitle();
      },
    });
  },

  openInventory() {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showInventory(this.profile, h); };
    h.onEquip = (uid) => {
      const r = equipGear(this.profile, uid);
      UI.toast(r.msg, r.ok ? 'gear' : 'warn', 2600);
      this.audio.sfx(r.ok ? 'equip' : 'deny');
      if (r.ok) this.saveGame();
      reopen();
    };
    h.onUnequip = (slot) => {
      const r = unequipGear(this.profile, slot);
      UI.toast(r.msg, r.ok ? 'info' : 'warn', 2600);
      if (r.ok) { this.audio.sfx('select'); this.saveGame(); }
      reopen();
    };
    h.onUse = (id) => {
      const r = usePotion(this.profile, id);
      UI.toast(r.msg, r.ok ? 'heart' : 'warn', 2600);
      if (r.ok) { this.audio.sfx('heal'); this.saveGame(); }
      reopen();
    };
    Menus.showInventory(this.profile, h);
  },

  openCharacter() {
    Menus.showCharacter(this.profile, {});
  },

  openJournal() {
    const h = {};
    const reopen = () => { if (UI.isModalOpen()) Menus.showJournal(this.profile, h); };
    h.onAbandon = (id) => {
      const r = abandonSideQuest(this.profile, id);
      UI.toast(r.msg || (r.ok ? 'Quest abandoned.' : 'Could not abandon that quest.'), r.ok ? 'info' : 'warn', 2800);
      if (r.ok) this.saveGame();
      reopen();
    };
    Menus.showJournal(this.profile, h);
  },

  openMap() {
    const party = [{ name: this.profile.name, x: this.player.x, y: this.player.y, color: this.myColor, self: true }];
    for (const rp of this.remotePlayers.values()) party.push({ name: rp.name, x: rp.x, y: rp.y, color: rp.color });
    Menus.showMap(this.world, this.profile, party, {});
  },

  partyList() {
    const list = [{ name: this.profile.name, color: this.myColor, self: true, isHost: this.role !== 'client', isClient: false, voice: this.net.voiceOn && !this.net.muted }];
    for (const rp of this.remotePlayers.values()) {
      const v = rp.id === 'host' ? (rp.voiceOn && this.clientVoice.get('host')?.on !== false) : !!this.clientVoice.get(rp.id)?.on;
      list.push({ name: rp.name, color: rp.color, self: false, isHost: rp.id === 'host', isClient: rp.id !== 'host', voice: v && !!rp.voiceOn });
    }
    return list;
  },

  // -------------------------------------------------------------------------
  // Text chat
  // -------------------------------------------------------------------------

  openChat() {
    if (this.state !== 'playing') return;
    if (this.role === 'single') {
      UI.toast('Text chat is for co-op. Open the menu → Co-op Party to host a room or join with a code.', 'info', 4200);
      return;
    }
    if (UI.isModalOpen() || UI.isDialogueOpen()) return;
    this.chatOpen = true;
    UI.openChatBoxUI(true);
    UI.renderChat(this.chatMessages, true);
  },

  closeChat() {
    this.chatOpen = false;
    UI.openChatBoxUI(false);
    UI.clearChatInput();
    UI.renderChat(this.chatMessages, false);
  },

  sendChat(text) {
    const msg = String(text || '').trim().slice(0, 180);
    if (!msg) { this.closeChat(); return; }
    UI.clearChatInput();
    const line = { from: this.profile.name, color: this.myColor, text: msg };
    if (this.role === 'client') {
      this.addChat(line);
      this.net.sendToHost({ t: 'chat', text: msg });
    } else if (this.role === 'host') {
      if (!this.net.clientCount) { UI.toast('No one has joined yet — share your room code first.', 'info', 2800); UI.clearChatInput(); return; }
      this.addChat(line);
      this.net.broadcast({ t: 'chat', from: this.profile.name, color: this.myColor, text: msg });
    }
    UI.clearChatInput();
  },

  addChat(msg) {
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 80) this.chatMessages.splice(0, this.chatMessages.length - 80);
    UI.renderChat(this.chatMessages, this.chatOpen);
  },

  addChatSys(text) {
    this.addChat({ sys: true, text });
    if (this.role === 'host') this.net.broadcast({ t: 'chat', sys: true, text });
  },

  onVoiceChange(v) {
    if (v.error) { UI.toast(v.error, 'warn', 4200); return; }
    if (v.on && v.muted) UI.toast('Microphone muted.', 'voice', 2200);
    else if (v.on) UI.toast('Voice chat on — your party can hear you.', 'voice', 3000);
    else UI.toast('Voice chat off.', 'voice', 2400);
    if (this.coopModalOpen) this.refreshCoopModal();
  },
};

function GEAR_SAFE_MAT(id) {
  return !!MATERIALS[id];
}

export { CLOSE_ICON };
void activeSideCount; void SIDE_QUEST_LIST; void formatHour; void clamp; void normalizeCode; void Combat; void dungeonName; void recordDungeonClear;
