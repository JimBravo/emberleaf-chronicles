import { describe, it, expect, beforeAll } from 'vitest';
import { generateWorld, canWalkFoot, canSail, regionAt } from '../../src/game/world.js';
import { generateRoom, canWalkRoom, getRoomCount, ROOM_W, ROOM_H } from '../../src/game/dungeon.js';
import { DUNGEONS, TOWNS, TOWN_BY_ID, REGIONS, BEACONS, ISLANDS, BUILDING_ORDER, TERRAIN } from '../../src/data/worlddata.js';
import {
  advanceClock, absHours, dungeonStatus, prepareDungeonRun, recordDungeonClear, DUNGEON_RESET_HOURS, formatHour, dayLabel,
} from '../../src/game/time.js';
import {
  createProfile, migrateProfile, computeStats, swordDamage, equippedGear, buyGear, sellGear, buyback, sellMaterial,
  upgradeWeapon, reforgeGear, reforgeCost, dyeGear, applyAppearance, usePotion, addGear, addMaterial, addConsumable,
  equipGear, maxHp, gearLook, SAVE_KEY,
} from '../../src/game/inventory.js';
import {
  MAIN_QUESTS, SIDE_QUEST_LIST, SIDE_QUESTS, acceptSideQuest, abandonSideQuest, advanceSideQuests, syncGatherQuests,
  checkMainProgress, currentMain, townsQuests, MAX_ACTIVE_SIDE_QUESTS,
} from '../../src/data/quests.js';
import { GEAR, MATERIALS, CONSUMABLES, nextUpgradeCost } from '../../src/data/items.js';
import { makeRoomCode, normalizeCode, formatPlaytime, clamp } from '../../src/core/utils.js';
import { dirFromVec } from '../../src/game/combat.js';

let world;

// BFS over sail-able tiles starting from every dock's launch point.
function sailReachableFromDocks() {
  const w = world.w, h = world.h;
  const seen = new Uint8Array(w * h);
  const q = [];
  for (const d of world.docks) {
    for (let r = 6; r <= 36; r += 3) {
      let found = false;
      for (let a = 0; a < 16 && !found; a++) {
        const x = d.x + Math.cos((a / 16) * Math.PI * 2) * r;
        const y = d.y + Math.sin((a / 16) * Math.PI * 2) * r;
        if (!canSail(world, x, y, 6)) continue;
        const i = Math.floor(y / 16) * w + Math.floor(x / 16);
        if (!seen[i]) { seen[i] = 1; q.push(i); }
        found = true;
      }
      if (found) break;
    }
  }
  for (let head = 0; head < q.length; head++) {
    const i = q[head];
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      const t = world.terrain[ni];
      if (seen[ni] || (t !== TERRAIN.WATER && t !== TERRAIN.DEEP && t !== TERRAIN.DOCK)) continue;
      seen[ni] = 1;
      q.push(ni);
    }
  }
  return seen;
}

beforeAll(() => {
  world = generateWorld();
});

describe('data tables', () => {
  it('has the expected content counts', () => {
    expect(TOWNS.length).toBe(7);
    expect(DUNGEONS.length).toBe(12);
    expect(DUNGEONS.filter((d) => d.main)).toHaveLength(8);
    expect(MAIN_QUESTS.length).toBe(10);
    expect(SIDE_QUEST_LIST.length).toBe(63);
    expect(BEACONS.length).toBe(6);
    expect(ISLANDS.length).toBe(5);
    for (const t of TOWNS) {
      expect(townsQuests(t.id).length).toBe(9);
      for (const id of t.outfitterStock) expect(GEAR[id]).toBeTruthy();
      for (const id of t.curioStock) expect(GEAR[id] || MATERIALS[id] || CONSUMABLES[id] || id === 'boomerang').toBeTruthy();
    }
  });
});

describe('overworld generation', () => {
  it('is deterministic', () => {
    const again = generateWorld();
    expect(again.buildings.length).toBe(world.buildings.length);
    expect(again.chests.length).toBe(world.chests.length);
    expect(again.terrain[1234]).toBe(world.terrain[1234]);
    expect(again.npcs[0].x).toBe(world.npcs[0].x);
  });

  it('places towns, dungeons, beacons, docks, NPCs and chests', () => {
    expect(world.buildings.length).toBe(TOWNS.length * BUILDING_ORDER.length);
    expect(world.portals.length).toBe(12);
    expect(world.beacons.length).toBe(6);
    expect(world.docks.length).toBe(3);
    expect(world.npcs.length).toBeGreaterThanOrEqual(35);
    expect(world.chests.length).toBe(25);
    expect(world.springs.length).toBeGreaterThanOrEqual(7);
    expect(world.camps.length).toBeGreaterThanOrEqual(7);
    expect(world.fishingSpots.length).toBeGreaterThanOrEqual(7);
    expect(world.ruins.length).toBeGreaterThanOrEqual(7);
    expect(world.islands.length).toBe(5);
  });

  it('keeps every town, dungeon, beacon, dock, NPC and chest reachable on foot from Emberfall', () => {
    const w = world.w, h = world.h;
    const start = (TOWN_BY_ID.emberfall.ty + 1) * w + TOWN_BY_ID.emberfall.tx;
    const seen = new Uint8Array(w * h);
    const q = [start];
    seen[start] = 1;
    for (let head = 0; head < q.length; head++) {
      const i = q[head];
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (seen[ni] || world.blocked[ni]) continue;
        seen[ni] = 1;
        q.push(ni);
      }
    }
    const tileOf = (x, y) => Math.floor(y / 16) * w + Math.floor(x / 16);
    const bad = [];
    const need = (label, x, y, adjacent = false) => {
      const tx = Math.floor(x / 16), ty = Math.floor(y / 16);
      let ok = !!seen[ty * w + tx];
      if (!ok && adjacent) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = tx + dx, ny = ty + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && seen[ny * w + nx]) { ok = true; break; }
        }
      }
      if (!ok) bad.push(label);
    };
    for (const p of world.portals) need(`portal ${p.dungeonId}`, p.x, p.y);
    for (const b of world.beacons) need(`beacon ${b.id}`, b.x, b.y, true);
    for (const d of world.docks) need(`dock ${d.id}`, d.x, d.y);
    for (const n of world.npcs) need(`npc ${n.id}`, n.x, n.y);
    for (const c of world.chests.filter((c) => c.kind !== 'island')) need(`chest ${c.id}`, c.x, c.y, true);
    for (const s of world.springs) need(`spring ${s.id}`, s.x, s.y, true);
    for (const c of world.camps) need(`camp ${c.id}`, c.x, c.y, true);
    expect(bad).toEqual([]);
    // Every island sits in open water that a boat can reach.
    const sailReach = sailReachableFromDocks();
    for (const isle of world.islands) {
      let shore = false;
      for (let r = 30; r <= 140 && !shore; r += 6) for (let a = 0; a < 24; a++) {
        const x = isle.x + Math.cos((a / 24) * Math.PI * 2) * r;
        const y = isle.y + Math.sin((a / 24) * Math.PI * 2) * r;
        const t = Math.floor(y / 16) * w + Math.floor(x / 16);
        if (sailReach[t]) { shore = true; break; }
      }
      expect(shore, `island ${isle.id} is reachable by boat`).toBe(true);
    }
  });

  it('spawns the hero on walkable ground in Emberfall and sails from each dock', () => {
    const t = TOWN_BY_ID.emberfall;
    expect(canWalkFoot(world, t.tx * 16 + 8, (t.ty + 1) * 16 + 8)).toBe(true);
    for (const d of world.docks) {
      let canLaunch = false;
      for (let r = 6; r <= 36 && !canLaunch; r += 3) {
        for (let a = 0; a < 16 && !canLaunch; a++) {
          canLaunch = canSail(world, d.x + Math.cos((a / 16) * Math.PI * 2) * r, d.y + Math.sin((a / 16) * Math.PI * 2) * r, 6);
        }
      }
      expect(canLaunch, `dock ${d.id} can launch a boat`).toBe(true);
    }
    for (const town of TOWNS) expect(regionAt(town.tx, town.ty)).toBe(town.region);
    for (const isle of ISLANDS) {
      // The chest sits on the island centre; the tiles around it are walkable land.
      let land = false;
      for (let a = 0; a < 8 && !land; a++) {
        const x = isle.x + Math.cos((a / 8) * Math.PI * 2) * 24;
        const y = isle.y + Math.sin((a / 8) * Math.PI * 2) * 24;
        land = canWalkFoot(world, x, y, 4);
      }
      expect(land, `island ${isle.id} has walkable landing ground`).toBe(true);
      expect(world.chests.some((c) => c.id === isle.chest || c.islandId === isle.id)).toBe(true);
    }
  });
});

describe('dungeon generation', () => {
  it('generates every room of every dungeon with a walkable entry, exit and path', () => {
    let checked = 0;
    for (const d of DUNGEONS) {
      const n = getRoomCount(d);
      expect(n).toBeGreaterThanOrEqual(6);
      for (let idx = 0; idx < n; idx++) {
        const room = generateRoom(d, 0, idx);
        expect(canWalkRoom(room, room.entryPx.x, room.entryPx.y, 5)).toBe(true);
        expect(canWalkRoom(room, room.exitPx.x, room.exitPx.y, 5)).toBe(true);
        if (idx === 0) expect(room.kind).toBe('start');
        else expect(room.spawns.length).toBeGreaterThan(0);
        if (idx === n - 1) { expect(room.kind).toBe('boss'); expect(room.spawns[0].type).toBe('boss'); }
        // BFS through the room grid from entry tile to exit tile.
        const start = 8 * ROOM_W + 1;
        const goal = 8 * ROOM_W + (ROOM_W - 2);
        const seen = new Uint8Array(ROOM_W * ROOM_H);
        const q = [start];
        seen[start] = 1;
        for (let head = 0; head < q.length; head++) {
          const i = q[head];
          const x = i % ROOM_W, y = (i / ROOM_W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= ROOM_W || ny >= ROOM_H) continue;
            const ni = ny * ROOM_W + nx;
            if (seen[ni] || room.solid[ni]) continue;
            seen[ni] = 1;
            q.push(ni);
          }
        }
        expect(seen[goal]).toBe(1);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(90);
  });

  it('is deterministic per (dungeon, run, room) and changes with the run', () => {
    const d = DUNGEONS[0];
    const a = generateRoom(d, 0, 2);
    const b = generateRoom(d, 0, 2);
    expect(a.seed).toBe(b.seed);
    expect(Array.from(a.solid)).toEqual(Array.from(b.solid));
    expect(a.chestFlag === b.chestFlag || a.chestFlag).toBeTruthy();
    const c = generateRoom(d, 1, 2);
    expect(c.seed).not.toBe(a.seed);
  });
});

describe('time and dungeon resets', () => {
  it('advances the clock across midnight', () => {
    const p = createProfile();
    p.day = 1; p.hour = 22;
    advanceClock(p, 5);
    expect(p.day).toBe(2);
    expect(p.hour).toBeCloseTo(3, 5);
    expect(absHours(p)).toBeCloseTo(27, 5);
    expect(formatHour(15.5)).toBe('03:30 PM');
    expect(dayLabel(p)).toContain('Day 2');
  });

  it('resets cleared dungeons after 72 in-game hours and only pays first-clear rewards once per run', () => {
    const p = createProfile();
    const id = 'mosswick';
    expect(dungeonStatus(p, id).cleared).toBe(false);
    expect(prepareDungeonRun(p, id)).toBe(0);
    expect(recordDungeonClear(p, id, 0, false)).toBe(true);
    expect(recordDungeonClear(p, id, 0, false)).toBe(false);
    let st = dungeonStatus(p, id);
    expect(st.cleared).toBe(true);
    expect(st.resetReady).toBe(false);
    advanceClock(p, 40);
    expect(dungeonStatus(p, id).resetReady).toBe(false);
    expect(prepareDungeonRun(p, id)).toBe(0);
    advanceClock(p, 32 + 0.01);
    st = dungeonStatus(p, id);
    expect(st.resetReady).toBe(true);
    expect(st.hoursUntilReset).toBe(0);
    expect(prepareDungeonRun(p, id)).toBe(1);
    expect(recordDungeonClear(p, id, 1, false)).toBe(true);
    // Remote (guest) clears are tracked per hosted run independently.
    expect(recordDungeonClear(p, id, 7, true)).toBe(true);
    expect(recordDungeonClear(p, id, 7, true)).toBe(false);
    expect(recordDungeonClear(p, id, 8, true)).toBe(true);
    expect(DUNGEON_RESET_HOURS).toBe(72);
  });
});

describe('profile, economy and forging', () => {
  it('creates a starter profile with a tunic, potions and base stats', () => {
    const p = createProfile({ name: '  Tester  ', appearance: { gender: 'heroine' } });
    expect(p.name).toBe('Tester');
    expect(p.appearance.gender).toBe('heroine');
    expect(p.coins).toBe(35);
    expect(p.inventory.gear).toHaveLength(1);
    expect(p.inventory.gear[0].id).toBe('traveler_tunic');
    expect(p.equipped.body).toBe('body0');
    expect(p.ownedWeapons).toEqual({ sword: true, bow: false, boomerang: false });
    expect(p.maxHearts).toBe(5);
    expect(maxHp(p)).toBe(20);
    const st = computeStats(p);
    expect(st.def).toBeGreaterThan(0);
    expect(swordDamage(p)).toBeGreaterThan(0);
    expect(equippedGear(p).every((g) => g && g.id)).toBe(true);
    const look = gearLook(p);
    expect(look.tunicColor).toBe(p.inventory.gear[0].color);
  });

  it('buys, sells and buys back gear at the stated prices', () => {
    const p = createProfile();
    p.coins = 500;
    const r = buyGear(p, 'scout_hood');
    expect(r.ok).toBe(true);
    expect(p.coins).toBe(500 - GEAR.scout_hood.price);
    const hood = p.inventory.gear.find((g) => g.id === 'scout_hood');
    const before = p.coins;
    // Equipped gear cannot be sold.
    expect(sellGear(p, p.equipped.body).ok).toBe(false);
    const s = sellGear(p, hood.uid);
    expect(s.ok).toBe(true);
    expect(s.price).toBe(Math.floor(GEAR.scout_hood.price * 0.4));
    expect(p.coins).toBe(before + s.price);
    expect(p.inventory.gear.some((g) => g.id === 'scout_hood')).toBe(false);
    expect(p.buyback[0].name).toBe('Scout Hood');
    const b = buyback(p, 0);
    expect(b.ok).toBe(true);
    expect(p.inventory.gear.some((g) => g.id === 'scout_hood')).toBe(true);
    expect(p.buyback).toHaveLength(0);
    // Insufficient funds.
    p.coins = 0;
    expect(buyGear(p, 'scout_hood').ok).toBe(false);
    expect(buyGear(p, 'not_a_real_item').ok).toBe(false);
  });

  it('sells materials and supports buyback of materials', () => {
    const p = createProfile();
    addMaterial(p, 'slime_gel', 3);
    const coins = p.coins;
    const r = sellMaterial(p, 'slime_gel');
    expect(r.ok).toBe(true);
    expect(p.inventory.materials.slime_gel).toBe(2);
    expect(p.coins).toBe(coins + r.price);
    expect(buyback(p, 0).ok).toBe(true);
    expect(p.inventory.materials.slime_gel).toBe(3);
    expect(sellMaterial(p, 'ghost_veil').ok).toBe(false);
  });

  it('upgrades weapons with coins and Ember Ore up to level 10', () => {
    const p = createProfile();
    p.coins = 100000;
    p.ownedWeapons.bow = true;
    // Level 1 -> 2 costs coins only.
    const c1 = nextUpgradeCost(1);
    expect(c1.ore).toBe(0);
    let r = upgradeWeapon(p, 'sword');
    expect(r.ok).toBe(true);
    expect(p.weapons.sword).toBe(2);
    expect(p.coins).toBe(100000 - c1.coins);
    expect(upgradeWeapon(p, 'boomerang').ok).toBe(false); // not owned
    // Ore is required from level 3 upward (upgrading level 3 -> 4).
    p.weapons.sword = 3;
    const c3 = nextUpgradeCost(3);
    expect(c3.ore).toBeGreaterThan(0);
    const coinsBefore = p.coins;
    expect(upgradeWeapon(p, 'sword').ok).toBe(false);
    expect(p.coins).toBe(coinsBefore);
    addMaterial(p, 'ember_ore', c3.ore + 1);
    r = upgradeWeapon(p, 'sword');
    expect(r.ok).toBe(true);
    expect(p.weapons.sword).toBe(4);
    expect(p.inventory.materials.ember_ore).toBe(1);
    p.weapons.sword = 10;
    expect(upgradeWeapon(p, 'sword').ok).toBe(false);
  });

  it('reforges gear up to +3 and raises its stats', () => {
    const p = createProfile({ name: 'Reforger' });
    p.coins = 100000;
    addMaterial(p, 'ember_ore', 10);
    const tunic = p.inventory.gear[0];
    const def0 = computeStats(p).def;
    const cost = reforgeCost(tunic);
    expect(cost.coins).toBeGreaterThan(0);
    const r1 = reforgeGear(p, tunic.uid);
    expect(r1.ok).toBe(true);
    expect(r1.plus).toBe(1);
    expect(computeStats(p).def).toBe(def0 + 1);
    expect(reforgeGear(p, tunic.uid).ok).toBe(true);
    expect(reforgeGear(p, tunic.uid).ok).toBe(true);
    expect(reforgeGear(p, tunic.uid).ok).toBe(false);
    expect(reforgeCost(tunic)).toBeNull();
  });

  it('applies appearance changes and dyes gear', () => {
    const p = createProfile();
    applyAppearance(p, { tunicColor: '#b83f45', hairStyle: 3 });
    expect(p.appearance.tunicColor).toBe('#b83f45');
    expect(p.inventory.gear[0].color).toBe('#b83f45');
    const coins = p.coins;
    const r = dyeGear(p, 'body0', '#3c7fb8');
    expect(r.ok).toBe(true);
    expect(p.coins).toBe(coins - 15);
    expect(p.inventory.gear[0].color).toBe('#3c7fb8');
    expect(gearLook(p).tunicColor).toBe('#3c7fb8');
    p.coins = 0;
    expect(dyeGear(p, 'body0', '#ffffff').ok).toBe(false);
  });

  it('equips gear, filters empty slots and drinks potions', () => {
    const p = createProfile();
    const item = addGear(p, 'scout_hood');
    expect(equipGear(p, item.uid).ok).toBe(true);
    expect(equippedGear(p)).toHaveLength(2);
    expect(gearLook(p).headId).toBe('scout_hood');
    expect(usePotion(p).ok).toBe(false); // already at full health
    p.hp = 4;
    const r = usePotion(p);
    expect(r.ok).toBe(true);
    expect(p.hp).toBe(16);
    expect(p.inventory.consumables.potion).toBe(1);
    addConsumable(p, 'elixir', 1);
    p.hp = 1;
    const r2 = usePotion(p);
    expect(r2.ok).toBe(true);
    expect(r2.kind).toBe('potion'); // the game drinks the cheapest healing item first
    expect(p.hp).toBe(13);
  });

  it('survives a JSON save/load round trip', () => {
    const p = createProfile({ name: 'Saver', appearance: { hairStyle: 4, skin: 2 } });
    const charm = addGear(p, 'moss_charm');
    equipGear(p, charm.uid);
    addMaterial(p, 'ember_ore', 2);
    p.coins = 321;
    p.weapons.sword = 4;
    p.flags.beacons.beacon_0 = true;
    const raw = JSON.parse(JSON.stringify({ v: 1, savedAt: Date.now(), profile: p }));
    const loaded = migrateProfile(raw.profile);
    expect(loaded.name).toBe('Saver');
    expect(loaded.coins).toBe(321);
    expect(loaded.appearance.hairStyle).toBe(4);
    expect(loaded.inventory.gear).toHaveLength(2);
    expect(loaded.inventory.materials.ember_ore).toBe(2);
    expect(loaded.weapons.sword).toBe(4);
    expect(loaded.flags.beacons.beacon_0).toBe(true);
    expect(equippedGear(loaded)).toHaveLength(2);
    expect(migrateProfile(null)).toBeNull();
    expect(SAVE_KEY).toBe('emberleaf.save.v1');
  });
});

describe('quests and story progression', () => {
  it('completes the first story act by talking to Elder Maren', () => {
    const p = createProfile();
    const before = p.coins;
    expect(currentMain(p).index).toBe(0);
    expect(checkMainProgress(p).completedActs).toHaveLength(0);
    const res = checkMainProgress(p, { type: 'talk', npcId: 'elder_emberfall' });
    expect(res.completedActs).toHaveLength(1);
    expect(res.completedActs[0].act.id).toBe('main_0');
    expect(p.mainIndex).toBe(1);
    expect(p.coins).toBeGreaterThan(before);
    expect(currentMain(p).act.id).toBe('main_1');
  });

  it('completes the bow act after clearing Mosswick Hollow and reporting back', () => {
    const p = createProfile();
    p.mainIndex = 1; p.mainStep = 0;
    recordDungeonClear(p, 'mosswick', 0, false);
    expect(checkMainProgress(p).completedActs).toHaveLength(0);
    expect(p.mainStep).toBe(1);
    const res = checkMainProgress(p, { type: 'talk', npcId: 'elder_emberfall' });
    expect(res.completedActs).toHaveLength(1);
    expect(p.ownedWeapons.bow).toBe(true);
    expect(res.newWeapons).toContain('bow');
  });

  it('accepts side quests, tracks hunts and pays rewards', () => {
    const p = createProfile();
    const q = SIDE_QUESTS.emberfall_hunt_0;
    expect(q.objective.type).toBe('hunt');
    expect(acceptSideQuest(p, q.id).ok).toBe(true);
    expect(acceptSideQuest(p, q.id).ok).toBe(false);
    const coins = p.coins;
    let done = [];
    for (let i = 0; i < q.objective.count; i++) done = advanceSideQuests(p, { type: 'kill', enemy: q.objective.enemy });
    expect(done).toHaveLength(1);
    expect(done[0].quest.id).toBe(q.id);
    expect(p.side.completed[q.id]).toBeTruthy();
    expect(p.side.active[q.id]).toBeUndefined();
    expect(p.coins).toBeGreaterThan(coins);
    expect(acceptSideQuest(p, q.id).ok).toBe(false); // already completed
  });

  it('tracks gather quests from materials and consumes them on completion', () => {
    const p = createProfile();
    const q = SIDE_QUESTS.emberfall_gather;
    expect(acceptSideQuest(p, q.id).ok).toBe(true);
    addMaterial(p, q.objective.item, q.objective.count - 1);
    expect(syncGatherQuests(p)).toHaveLength(0);
    addMaterial(p, q.objective.item, 1);
    const done = syncGatherQuests(p);
    expect(done).toHaveLength(1);
    expect(p.inventory.materials[q.objective.item] || 0).toBe(0);
    expect(p.side.completed[q.id]).toBeTruthy();
  });

  it('tracks fish, visit, island, sleep, dye and deliver quests', () => {
    const p = createProfile();
    const fishQ = SIDE_QUESTS.emberfall_fish;
    acceptSideQuest(p, fishQ.id);
    advanceSideQuests(p, { type: 'fish', fish: fishQ.objective.fish });
    const doneFish = advanceSideQuests(p, { type: 'fish', fish: fishQ.objective.fish });
    expect(doneFish).toHaveLength(1);

    const visitQ = SIDE_QUESTS.emberfall_visit;
    acceptSideQuest(p, visitQ.id);
    const doneVisit = advanceSideQuests(p, { type: 'visit', kind: visitQ.objective.kind, region: visitQ.objective.region, poiId: 'spring_x' });
    expect(doneVisit).toHaveLength(1);

    const isleQ = SIDE_QUESTS.saltwind_utility;
    acceptSideQuest(p, isleQ.id);
    expect(advanceSideQuests(p, { type: 'island', islandId: 'isle_ember' })).toHaveLength(1);

    const deliverQ = SIDE_QUEST_LIST.find((q) => q.objective.type === 'talk');
    acceptSideQuest(p, deliverQ.id);
    expect(advanceSideQuests(p, { type: 'talk', npcId: 'someone_else' })).toHaveLength(0);
    expect(advanceSideQuests(p, { type: 'talk', npcId: deliverQ.objective.npcId })).toHaveLength(1);

    const utilQ = SIDE_QUESTS.emberfall_utility;
    acceptSideQuest(p, utilQ.id);
    advanceSideQuests(p, { type: 'sleep' });
    expect(advanceSideQuests(p, { type: 'sleep' })).toHaveLength(1);
  });

  it('completes upgrade and dungeon trial quests with their special rewards', () => {
    const p = createProfile();
    p.coins = 100000;
    const trial = SIDE_QUESTS.emberfall_trial;
    expect(trial.trial).toBe(true);
    acceptSideQuest(p, trial.id);
    const hearts = p.maxHearts;
    upgradeWeapon(p, 'sword');
    const done = advanceSideQuests(p, { type: 'upgrade', weapon: 'sword', level: p.weapons.sword });
    expect(done).toHaveLength(1);
    expect(p.maxHearts).toBe(hearts + 1);

    const dungeonTrial = SIDE_QUESTS.mossmere_trial;
    acceptSideQuest(p, dungeonTrial.id);
    expect(offTargetDungeonEvent(p)).toBe(0);
    const done2 = advanceSideQuests(p, { type: 'dungeon', dungeonId: dungeonTrial.objective.target });
    expect(done2).toHaveLength(1);
  });

  it('enforces the active side quest cap and supports abandoning', () => {
    const p = createProfile();
    const list = SIDE_QUEST_LIST.slice(0, MAX_ACTIVE_SIDE_QUESTS);
    for (const q of list) expect(acceptSideQuest(p, q.id).ok).toBe(true);
    expect(acceptSideQuest(p, SIDE_QUEST_LIST[MAX_ACTIVE_SIDE_QUESTS].id).ok).toBe(false);
    expect(abandonSideQuest(p, list[0].id).ok).toBe(true);
    expect(acceptSideQuest(p, SIDE_QUEST_LIST[MAX_ACTIVE_SIDE_QUESTS].id).ok).toBe(true);
  });
});

function offTargetDungeonEvent(p) {
  return advanceSideQuests(p, { type: 'dungeon', dungeonId: 'not_the_target' }).length;
}

describe('utilities', () => {
  it('generates and normalizes room codes', () => {
    for (let i = 0; i < 30; i++) {
      const c = makeRoomCode();
      expect(c).toHaveLength(5);
      expect(c).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
      expect(normalizeCode(` ${c.toLowerCase()} `)).toBe(c);
    }
    expect(normalizeCode('ab-12')).toBe('AB12');
  });

  it('formats playtime and clamps values', () => {
    expect(formatPlaytime(0)).toContain('0');
    expect(formatPlaytime(3725)).toMatch(/1h 2m/);
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(dirFromVec(1, 0)).toBe('right');
    expect(dirFromVec(0, -3)).toBe('up');
  });
});
