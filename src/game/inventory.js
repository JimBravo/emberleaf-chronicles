// Player profile, inventory, equipment, shops, forging and dye rules.

import {
  GEAR,
  CONSUMABLES,
  MATERIALS,
  WEAPONS,
  DEFAULT_APPEARANCE,
  nextUpgradeCost,
  weaponDamage,
  RARITY,
} from '../data/items.js';
import { clamp, uid } from '../core/utils.js';

export const GEAR_BASE_COLOR = '#3f9b4a';

export const SAVE_KEY = 'emberleaf.save.v1';
export const SETTINGS_KEY = 'emberleaf.settings.v1';

export function createProfile({ name = 'Wanderer', appearance = {} } = {}) {
  const app = { ...DEFAULT_APPEARANCE, ...appearance };
  const bodyUid = 'body0';
  const profile = {
    version: 1,
    name: (name || 'Wanderer').trim().slice(0, 16) || 'Wanderer',
    appearance: app,
    coins: 35,
    hp: 20,
    maxHearts: 5,
    inventory: {
      gear: [{ uid: bodyUid, id: 'traveler_tunic', plus: 0, color: app.tunicColor }],
      consumables: { potion: 2 },
      materials: {},
    },
    equipped: { head: null, body: bodyUid, charm: null },
    weapons: { sword: 1, bow: 1, boomerang: 1 },
    ownedWeapons: { sword: true, bow: false, boomerang: false },
    mainIndex: 0,
    mainStep: 0,
    mainTalkPending: null,
    side: { active: {}, completed: {} },
    flags: { chests: {}, beacons: {}, discovered: {}, visited: {}, misc: {} },
    dungeonClears: {},
    buyback: [],
    stats: {
      kills: {},
      fishCaught: 0,
      coinsEarned: 0,
      itemsSold: 0,
      dyes: 0,
      sleeps: 0,
      islands: {},
      discovered: 0,
      playtime: 0,
      deaths: 0,
      upgrades: 0,
    },
    lastTown: 'emberfall',
    day: 1,
    hour: 8,
    safePos: null,
    uidSeq: 0,
    created: Date.now(),
    finished: false,
  };
  return profile;
}

export function nextUid(profile, prefix = 'g') {
  profile.uidSeq = (profile.uidSeq || 0) + 1;
  return `${prefix}${profile.uidSeq.toString(36)}x${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function migrateProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const base = createProfile({ name: raw.name, appearance: raw.appearance });
  const p = { ...base, ...raw };
  p.appearance = { ...base.appearance, ...(raw.appearance || {}) };
  p.inventory = { ...base.inventory, ...(raw.inventory || {}) };
  p.inventory.gear = Array.isArray(p.inventory.gear) ? p.inventory.gear : base.inventory.gear;
  p.inventory.consumables = { ...base.inventory.consumables, ...(raw.inventory?.consumables || {}) };
  p.inventory.materials = { ...(raw.inventory?.materials || {}) };
  p.equipped = { ...base.equipped, ...(raw.equipped || {}) };
  p.weapons = { ...base.weapons, ...(raw.weapons || {}) };
  p.ownedWeapons = { ...base.ownedWeapons, ...(raw.ownedWeapons || {}) };
  p.flags = { chests: {}, beacons: {}, discovered: {}, visited: {}, misc: {}, ...(raw.flags || {}) };
  p.stats = { ...base.stats, ...(raw.stats || {}) };
  p.stats.islands = { ...(raw.stats?.islands || {}) };
  p.side = { active: {}, completed: {}, ...(raw.side || {}) };
  p.dungeonClears = raw.dungeonClears || {};
  p.buyback = Array.isArray(raw.buyback) ? raw.buyback : [];
  p.mainIndex = raw.mainIndex || 0;
  p.mainStep = raw.mainStep || 0;
  p.maxHearts = Math.max(5, raw.maxHearts || 5);
  // Sanity: equipment must reference owned gear.
  const byUid = new Map(p.inventory.gear.map((g) => [g.uid, g]));
  for (const slot of ['head', 'body', 'charm']) {
    if (p.equipped[slot]) {
      const item = byUid.get(p.equipped[slot]);
      if (!item || GEAR[item.id]?.slot !== slot) p.equipped[slot] = null;
    }
  }
  p.hp = clamp(p.hp, 0, p.maxHearts * 4);
  return p;
}

export function maxHp(profile) {
  return profile.maxHearts * 4;
}

export function findGear(profile, gearUid) {
  return profile.inventory.gear.find((g) => g.uid === gearUid) || null;
}

export function equippedGear(profile) {
  return ['head', 'body', 'charm'].map((slot) => {
    const u = profile.equipped[slot];
    const g = u ? findGear(profile, u) : null;
    return g ? { slot, ...g, def: GEAR[g.id] } : null;
  }).filter(Boolean);
}

export function gearStats(profile, item) {
  const def = GEAR[item.id];
  if (!def) return { def: 0, atk: 0, spd: 0, luck: 0 };
  const plus = item.plus || 0;
  return {
    def: def.def + plus,
    atk: def.atk + Math.floor(plus / 2),
    spd: def.spd,
    luck: def.luck,
  };
}

export function computeStats(profile) {
  const total = { def: 0, atk: 0, spd: 0, luck: 0 };
  for (const g of equippedGear(profile)) {
    const s = gearStats(profile, g);
    total.def += s.def;
    total.atk += s.atk;
    total.spd += s.spd;
    total.luck += s.luck;
  }
  total.moveSpeed = 82 * (1 + Math.min(0.4, total.spd * 0.02));
  total.critChance = Math.min(0.35, total.luck * 0.012);
  return total;
}

export function swordDamage(profile) {
  return weaponDamage(profile, 'sword', computeStats(profile).atk);
}
export function bowDamage(profile) {
  return weaponDamage(profile, 'bow', computeStats(profile).atk);
}
export function boomerangDamage(profile) {
  return weaponDamage(profile, 'boomerang', computeStats(profile).atk);
}

export function addGear(profile, id, opts = {}) {
  const def = GEAR[id];
  if (!def) return null;
  const item = {
    uid: nextUid(profile, 'g'),
    id,
    plus: opts.plus || 0,
    color: opts.color || def.color || '#3f9b4a',
  };
  profile.inventory.gear.push(item);
  return item;
}

export function addMaterial(profile, id, n = 1) {
  if (!MATERIALS[id]) return 0;
  profile.inventory.materials[id] = (profile.inventory.materials[id] || 0) + n;
  return profile.inventory.materials[id];
}

export function addConsumable(profile, id, n = 1) {
  if (!CONSUMABLES[id]) return 0;
  profile.inventory.consumables[id] = (profile.inventory.consumables[id] || 0) + n;
  return profile.inventory.consumables[id];
}

export function equipGear(profile, gearUid) {
  const item = findGear(profile, gearUid);
  if (!item) return { ok: false, msg: 'That gear is not in your pack.' };
  const def = GEAR[item.id];
  if (!def) return { ok: false, msg: 'Unknown gear.' };
  profile.equipped[def.slot] = gearUid;
  return { ok: true, msg: `Equipped ${def.name}.` };
}

export function unequipGear(profile, slot) {
  if (slot === 'body' && profile.equipped.body) {
    // You always keep a tunic on. Swapping body gear is done by equipping another body item.
    return { ok: false, msg: 'You need a tunic on your back!' };
  }
  profile.equipped[slot] = null;
  return { ok: true, msg: 'Unequipped.' };
}

export function sellValue(id) {
  const def = GEAR[id] || MATERIALS[id] || CONSUMABLES[id];
  if (!def) return 0;
  return Math.max(1, Math.floor((def.price || 1) * 0.4));
}

export function healProfile(profile, amount) {
  profile.hp = clamp(profile.hp + amount, 0, maxHp(profile));
}

export function usePotion(profile, kind = null) {
  let use = kind;
  if (!use) {
    if ((profile.inventory.consumables.tonic || 0) > 0) use = 'tonic';
    else if ((profile.inventory.consumables.potion || 0) > 0) use = 'potion';
    else if ((profile.inventory.consumables.elixir || 0) > 0) use = 'elixir';
  }
  if (!use || !CONSUMABLES[use]) return { ok: false, msg: 'No potions left.' };
  if ((profile.inventory.consumables[use] || 0) <= 0) return { ok: false, msg: 'None left.' };
  if (profile.hp >= maxHp(profile)) return { ok: false, msg: 'You are already at full health.' };
  profile.inventory.consumables[use] -= 1;
  healProfile(profile, CONSUMABLES[use].heal);
  return { ok: true, msg: `Used ${CONSUMABLES[use].name}.`, kind: use };
}

// ---------- Shops ----------

export function buyGear(profile, id) {
  const def = GEAR[id];
  if (!def) return { ok: false, msg: 'That item is not for sale.' };
  if (profile.coins < def.price) return { ok: false, msg: 'Not enough coins.' };
  profile.coins -= def.price;
  const item = addGear(profile, id);
  return { ok: true, msg: `Bought ${def.name}.`, item };
}

export function buyConsumable(profile, id, n = 1) {
  const def = CONSUMABLES[id];
  if (!def) return { ok: false, msg: 'Unknown item.' };
  const cost = def.price * n;
  if (profile.coins < cost) return { ok: false, msg: 'Not enough coins.' };
  profile.coins -= cost;
  addConsumable(profile, id, n);
  return { ok: true, msg: `Bought ${n} × ${def.name}.` };
}

export function sellGear(profile, gearUid) {
  const idx = profile.inventory.gear.findIndex((g) => g.uid === gearUid);
  if (idx < 0) return { ok: false, msg: 'That gear is not in your pack.' };
  if (Object.values(profile.equipped).includes(gearUid)) return { ok: false, msg: 'Unequip it first.' };
  const item = profile.inventory.gear[idx];
  const def = GEAR[item.id];
  const price = sellValue(item.id);
  profile.inventory.gear.splice(idx, 1);
  profile.coins += price;
  profile.stats.coinsEarned += price;
  profile.stats.itemsSold += 1;
  profile.buyback.unshift({ kind: 'gear', gear: { ...item }, price, name: def?.name || item.id });
  profile.buyback = profile.buyback.slice(0, 20);
  return { ok: true, msg: `Sold ${def?.name || 'gear'} for ${price} coins.`, price };
}

export function sellMaterial(profile, id) {
  const def = MATERIALS[id];
  if (!def) return { ok: false, msg: 'Unknown material.' };
  if ((profile.inventory.materials[id] || 0) <= 0) return { ok: false, msg: 'None in your pack.' };
  const price = sellValue(id);
  profile.inventory.materials[id] -= 1;
  if (profile.inventory.materials[id] <= 0) delete profile.inventory.materials[id];
  profile.coins += price;
  profile.stats.coinsEarned += price;
  profile.stats.itemsSold += 1;
  profile.buyback.unshift({ kind: 'material', materialId: id, price, name: def.name });
  profile.buyback = profile.buyback.slice(0, 20);
  return { ok: true, msg: `Sold ${def.name} for ${price} coins.`, price };
}

export function buyback(profile, index) {
  const entry = profile.buyback[index];
  if (!entry) return { ok: false, msg: 'That item is gone.' };
  if (profile.coins < entry.price) return { ok: false, msg: 'Not enough coins to buy it back.' };
  profile.coins -= entry.price;
  if (entry.kind === 'gear') {
    profile.inventory.gear.push({ ...entry.gear, uid: nextUid(profile, 'g') });
  } else if (entry.kind === 'material') {
    addMaterial(profile, entry.materialId, 1);
  }
  profile.buyback.splice(index, 1);
  return { ok: true, msg: `Bought back ${entry.name}.` };
}

// ---------- Forge ----------

export function upgradeWeapon(profile, kind) {
  const w = WEAPONS[kind];
  if (!w) return { ok: false, msg: 'Unknown weapon.' };
  if (!profile.ownedWeapons[kind]) return { ok: false, msg: 'You do not own that weapon yet.' };
  const lvl = profile.weapons[kind] || 1;
  if (lvl >= w.maxLevel) return { ok: false, msg: `${w.name} is already at its peak.` };
  const cost = nextUpgradeCost(lvl);
  if (profile.coins < cost.coins) return { ok: false, msg: `You need ${cost.coins - profile.coins} more coins.` };
  const ore = profile.inventory.materials.ember_ore || 0;
  if (ore < cost.ore) return { ok: false, msg: `You need ${cost.ore - ore} more Ember Ore.` };
  profile.coins -= cost.coins;
  if (cost.ore > 0) {
    profile.inventory.materials.ember_ore = ore - cost.ore;
    if (profile.inventory.materials.ember_ore <= 0) delete profile.inventory.materials.ember_ore;
  }
  profile.weapons[kind] = lvl + 1;
  profile.stats.upgrades += 1;
  return { ok: true, msg: `${w.name} upgraded to level ${lvl + 1}!`, level: lvl + 1 };
}

export function reforgeCost(item) {
  const def = GEAR[item.id];
  const plus = item.plus || 0;
  if (plus >= 3) return null;
  return {
    coins: Math.round(45 * (plus + 1) * (1 + (RARITY[def?.rarity]?.mult || 1))),
    ore: plus >= 2 ? 1 : 0,
  };
}

export function reforgeGear(profile, gearUid) {
  const item = findGear(profile, gearUid);
  if (!item) return { ok: false, msg: 'That gear is not in your pack.' };
  const cost = reforgeCost(item);
  if (!cost) return { ok: false, msg: 'This gear is already fully reforged.' };
  if (profile.coins < cost.coins) return { ok: false, msg: `You need ${cost.coins - profile.coins} more coins.` };
  const ore = profile.inventory.materials.ember_ore || 0;
  if (ore < cost.ore) return { ok: false, msg: 'You need more Ember Ore.' };
  profile.coins -= cost.coins;
  if (cost.ore > 0) {
    profile.inventory.materials.ember_ore = ore - cost.ore;
    if (profile.inventory.materials.ember_ore <= 0) delete profile.inventory.materials.ember_ore;
  }
  item.plus = (item.plus || 0) + 1;
  profile.stats.upgrades += 1;
  return { ok: true, msg: `${GEAR[item.id].name} reforged to +${item.plus}.`, plus: item.plus };
}

// ---------- Tailor ----------

export const APPEARANCE_COST = 0;
export const DYE_COST = 15;

export function applyAppearance(profile, appearance) {
  profile.appearance = { ...profile.appearance, ...appearance };
  // The starter tunic keeps the chosen base color until it is dyed separately.
  if (profile.equipped.body === 'body0') {
    const starter = findGear(profile, 'body0');
    if (starter) starter.color = profile.appearance.tunicColor;
  }
  return { ok: true, msg: 'A fresh look!' };
}

export function dyeGear(profile, gearUid, color, free = false) {
  const item = findGear(profile, gearUid);
  if (!item) return { ok: false, msg: 'That gear is not in your pack.' };
  const cost = free ? 0 : DYE_COST;
  if (profile.coins < cost) return { ok: false, msg: `Dyeing costs ${DYE_COST} coins.` };
  profile.coins -= cost;
  item.color = color;
  profile.stats.dyes += 1;
  return { ok: true, msg: 'Dyed!' };
}

export function gearDefaultColor(id) {
  return GEAR[id]?.color || GEAR_BASE_COLOR;
}

export function gearLook(profile) {
  const look = { ...profile.appearance };
  for (const slot of ['head', 'body', 'charm']) {
    const u = profile.equipped[slot];
    const item = u ? findGear(profile, u) : null;
    if (item) {
      const def = GEAR[item.id];
      if (slot === 'body' && item.color) look.tunicColor = item.color;
      if (slot === 'head') {
        look.headId = item.id;
        look.headColor = item.color || def?.color;
      }
      if (slot === 'charm') {
        look.charmId = item.id;
        look.charmColor = item.color || def?.color;
      }
    }
  }
  return look;
}

export function describeGear(id) {
  const def = GEAR[id];
  if (!def) return '';
  const bits = [];
  if (def.def) bits.push(`Def +${def.def}`);
  if (def.atk) bits.push(`Atk +${def.atk}`);
  if (def.spd) bits.push(`Spd +${def.spd}`);
  if (def.luck) bits.push(`Luck +${def.luck}`);
  return bits.join(' · ') || 'No bonus';
}

export function itemIcon(id) {
  const def = GEAR[id];
  if (def) return def.slot === 'head' ? '♜' : def.slot === 'body' ? '♞' : '✦';
  const c = CONSUMABLES[id];
  if (c) return c.icon;
  return '•';
}

export { uid };
