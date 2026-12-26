// Deterministic, single-screen dungeon rooms. Every room has a guaranteed walkable path
// from the entry to the exit, and enemies only spawn on reachable floor tiles.

import { DUNGEONS, TILE } from '../data/worlddata.js';
import { GEAR, GEAR_LIST } from '../data/items.js';
import { RNG, hashString } from '../core/rng.js';

export const ROOM_W = 30;
export const ROOM_H = 17;

export const THEMES = {
  forest: { name: 'Verdant Burrow', floor: '#30492c', floor2: '#293f27', wall: '#1a2a1c', wallTop: '#527044', accent: '#b9d66a', glow: '#e6ff9a', enemies: ['slime', 'spore', 'wolf'] },
  coast: { name: 'Tidal Grotto', floor: '#28505c', floor2: '#224651', wall: '#122a34', wallTop: '#3b7382', accent: '#77d9e6', glow: '#b6f4ff', enemies: ['crab', 'slime', 'bat'] },
  snow: { name: 'Frost Barrow', floor: '#3a5068', floor2: '#34485f', wall: '#1c2a3c', wallTop: '#7594b3', accent: '#bfe8f5', glow: '#e6f8ff', enemies: ['wolf', 'skeleton', 'wisp'] },
  marsh: { name: 'Mire Crypt', floor: '#303f2d', floor2: '#2a3828', wall: '#141f16', wallTop: '#4f6446', accent: '#9fd86a', glow: '#c8ff9a', enemies: ['spore', 'serpent', 'ghost'] },
  desert: { name: 'Sunscar Hall', floor: '#5f4829', floor2: '#553f24', wall: '#2e2112', wallTop: '#94723c', accent: '#ffd36b', glow: '#ffe7a6', enemies: ['scorpion', 'skeleton', 'wisp'] },
  cliffs: { name: 'Galecrest Keep', floor: '#3f3d4a', floor2: '#373541', wall: '#22202c', wallTop: '#6f6b84', accent: '#a9b8ff', glow: '#d6deff', enemies: ['bat', 'golem', 'bandit'] },
  volcano: { name: 'Obsidian Works', floor: '#3a2523', floor2: '#321f1e', wall: '#1c1011', wallTop: '#6a342c', accent: '#ff8a3d', glow: '#ffc46b', enemies: ['golem', 'bandit', 'skeleton'] },
  citadel: { name: 'Crown of Cinders', floor: '#2e2340', floor2: '#281e38', wall: '#140e20', wallTop: '#624687', accent: '#c77dff', glow: '#e6b8ff', enemies: ['wisp', 'ghost', 'golem'] },
  cove: { name: 'Smugglers’ Cove', floor: '#3b4c4e', floor2: '#344446', wall: '#1a2427', wallTop: '#5d7d7f', accent: '#ffb347', glow: '#ffe0a3', enemies: ['bandit', 'crab', 'bat'] },
  barrow: { name: 'Mossy Barrow', floor: '#33422f', floor2: '#2d3a29', wall: '#182118', wallTop: '#586b50', accent: '#b9d66a', glow: '#d7ffb0', enemies: ['ghost', 'spore', 'wolf'] },
  ice: { name: 'Blue Reliquary', floor: '#34506b', floor2: '#2e4861', wall: '#18283b', wallTop: '#6fa5c9', accent: '#aee7ff', glow: '#e3f8ff', enemies: ['skeleton', 'wisp', 'golem'] },
};

export function dungeonById(id) {
  return DUNGEONS.find((d) => d.id === id) || null;
}

export function getRoomCount(dungeon) {
  return dungeon.rooms;
}

export function roomKind(dungeon, roomIndex) {
  if (roomIndex <= 0) return 'start';
  if (roomIndex >= dungeon.rooms - 1) return 'boss';
  return 'combat';
}

function idx(x, y) {
  return y * ROOM_W + x;
}

const ENTRY_PX = { x: 1 * TILE + 8, y: 8 * TILE + 8 };
const EXIT_PX = { x: 28 * TILE + 8, y: 8 * TILE + 8 };

function reservedCorridor(x, y) {
  // Keep the entry and exit approaches clear, and the border always solid.
  if (x < 1 || y < 1 || x >= ROOM_W - 1 || y >= ROOM_H - 1) return true;
  if (y >= 7 && y <= 9 && (x <= 4 || x >= ROOM_W - 6)) return true;
  return false;
}

function bfsReachable(solid, sx = 1, sy = 8) {
  const seen = new Uint8Array(ROOM_W * ROOM_H);
  const q = [[sx, sy]];
  seen[idx(sx, sy)] = 1;
  for (let head = 0; head < q.length; head++) {
    const [x, y] = q[head];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= ROOM_W - 1 || ny >= ROOM_H - 1) continue;
      const i = idx(nx, ny);
      if (solid[i] || seen[i]) continue;
      seen[i] = 1;
      q.push([nx, ny]);
    }
  }
  return { seen, q };
}

function applyPattern(solid, pattern, rng) {
  const set = (x, y) => {
    if (!reservedCorridor(x, y) && x < ROOM_W - 1 && y < ROOM_H - 1) solid[idx(x, y)] = 1;
  };
  const block = (x, y, w = 1, h = 1) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy);
  };
  const boss = pattern === 'arena';
  if (boss) {
    block(5, 3, 2, 2); block(23, 3, 2, 2); block(5, 11, 2, 2); block(23, 11, 2, 2);
    // Clear the central arena and door approaches.
    for (let y = 4; y <= 11; y++) for (let x = 7; x <= 22; x++) solid[idx(x, y)] = 0;
    block(8, 2, 1, 1); block(21, 2, 1, 2); block(8, 14, 1, 1); block(21, 13, 1, 2);
    return;
  }
  if (pattern === 'pillars') {
    for (let gy = 3; gy <= 13; gy += 3) {
      for (let gx = 6; gx <= 23; gx += 4) {
        if (rng.chance(0.55)) {
          const ox = gx + rng.int(-1, 1);
          const oy = gy + rng.int(-1, 1);
          block(ox, oy, rng.chance(0.3) ? 2 : 1, 2);
        }
      }
    }
  } else if (pattern === 'maze') {
    for (const row of [4, 11]) {
      const gapA = rng.int(6, 10);
      const gapB = rng.int(18, 22);
      for (let x = 3; x <= 26; x++) {
        if (Math.abs(x - gapA) <= 1 || Math.abs(x - gapB) <= 1) continue;
        set(x, row);
      }
    }
    for (let k = 0; k < 5; k++) {
      const x = rng.int(5, 24);
      const y = [6, 9, 13][rng.int(0, 2)];
      block(x, y, 1, rng.int(2, 3));
    }
  } else if (pattern === 'ring') {
    for (let x = 8; x <= 21; x++) {
      if (x >= 14 && x <= 15) continue;
      set(x, 3); set(x, 13);
    }
    for (let y = 4; y <= 12; y++) {
      if (y >= 7 && y <= 9) continue;
      set(8, y); set(21, y);
    }
    block(14, 3, 1, 1); block(15, 13, 1, 1);
  } else if (pattern === 'cross') {
    block(14, 2, 2, 4); block(14, 11, 2, 4);
    block(5, 7, 6, 1); block(19, 9, 6, 1);
    block(9, 3, 1, 2); block(20, 12, 1, 2);
  } else {
    // scatter
    for (let k = 0; k < 26; k++) {
      const x = rng.int(5, 24);
      const y = rng.int(2, 14);
      if (rng.chance(0.5)) block(x, y, rng.int(2, 3), 1);
      else block(x, y, 1, rng.int(2, 3));
    }
  }
}

function gearPoolForTier(tier) {
  const maxPrice = 60 + tier * 95;
  const pool = GEAR_LIST.filter((g) => g.rarity !== 'legendary' && g.price > 0 && g.price <= maxPrice);
  return pool.length ? pool : GEAR_LIST.filter((g) => g.price > 0 && g.id !== 'traveler_tunic');
}

export function dungeonChestLoot(dungeon, roomIndex, rng) {
  const tier = dungeon.tier;
  const pool = gearPoolForTier(tier);
  const gear = rng.chance(0.42) ? rng.pick(pool).id : null;
  const coins = Math.round(20 + tier * 14 + roomIndex * 3 + rng.float(0, 1) * 18);
  return { coins, gear, potion: rng.chance(0.25) ? 1 : 0 };
}

/**
 * Generate one room. Pure and deterministic for (dungeon, run, roomIndex).
 */
export function generateRoom(dungeon, run, roomIndex) {
  if (!dungeon) throw new Error('generateRoom needs a dungeon definition');
  const kind = roomKind(dungeon, roomIndex);
  const theme = THEMES[dungeon.theme] || THEMES.forest;
  const seedKey = `${dungeon.id}:${run}:${roomIndex}`;
  const seed = hashString(seedKey);
  const rng = new RNG(seed);
  const solid = new Uint8Array(ROOM_W * ROOM_H);

  // Border walls.
  for (let x = 0; x < ROOM_W; x++) { solid[idx(x, 0)] = 1; solid[idx(x, ROOM_H - 1)] = 1; }
  for (let y = 0; y < ROOM_H; y++) { solid[idx(0, y)] = 1; solid[idx(ROOM_W - 1, y)] = 1; }

  let pattern = 'arena';
  if (kind !== 'start') {
    const patterns = kind === 'boss' ? ['arena'] : ['pillars', 'maze', 'ring', 'cross', 'scatter'];
    pattern = patterns[Math.floor(rng.next() * patterns.length)];
    applyPattern(solid, pattern, rng);
  }

  // Guarantee a path. If blocked, progressively remove interior obstacles nearest the centre line.
  let reach = bfsReachable(solid);
  if (!reach.seen[idx(ROOM_W - 2, 8)]) {
    for (let y = 1; y < ROOM_H - 1; y++) {
      solid[idx(14, y)] = 0;
      solid[idx(15, y)] = 0;
      reach = bfsReachable(solid);
      if (reach.seen[idx(ROOM_W -2, 8)]) break;
    }
  }
  // Final safety: carve the whole corridor ring if still blocked.
  reach = bfsReachable(solid);
  if (!reach.seen[idx(ROOM_W - 2, 8)]) {
    for (let x = 1; x <= ROOM_W - 2; x++) {
      solid[idx(x, 8)] = 0;
    }
    reach = bfsReachable(solid);
  }
  // Any unreachable floor pockets become solid so enemies and chests cannot spawn in them.
  for (let y = 1; y < ROOM_H - 1; y++) for (let x = 1; x < ROOM_W - 1; x++) {
    if (!solid[idx(x, y)] && !reach.seen[idx(x, y)]) solid[idx(x, y)] = 1;
  }
  reach = bfsReachable(solid);

  // Floor tiles that are reachable.
  const floor = [];
  for (let y = 1; y < ROOM_H - 1; y++) for (let x = 1; x < ROOM_W - 1; x++) {
    if (!solid[idx(x, y)] && reach.seen[idx(x, y)]) floor.push({ x, y });
  }

  let chest = null;
  if (kind === 'combat' && rng.chance(0.42)) {
    const cands = [
      { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 3, y: 4 }, { x: 25, y: 13 }, { x: 24, y: 13 }, { x: 25, y: 12 },
      { x: 3, y: 13 }, { x: 26, y: 3 }, { x: 26, y: 12 },
    ];
    for (const c of cands) {
      if (solid[idx(c.x, c.y)]) continue;
      chest = { tx: c.x, ty: c.y, x: c.x * TILE + 8, y: c.y * TILE + 8, loot: dungeonChestLoot(dungeon, roomIndex, rng) };
      break;
    }
  }

  const spawns = [];
  if (kind === 'combat') {
    const count = Math.max(2, Math.min(7, 2 + Math.floor(dungeon.tier * 0.55) + Math.floor(roomIndex / 3)));
    const pool = theme.enemies && theme.enemies.length ? theme.enemies : ['slime'];
    const used = [];
    let attempts = 0;
    while (spawns.length < count && attempts++ < 300) {
      const cell = rng.pick(floor);
      const px = cell.x * TILE + 8, py = cell.y * TILE + 8;
      if (Math.hypot(px - ENTRY_PX.x, py - ENTRY_PX.y) < 70) continue;
      if (Math.hypot(px - EXIT_PX.x, py - EXIT_PX.y) < 44) continue;
      if (chest && Math.hypot(px - chest.x, py - chest.y) < 26) continue;
      if (used.some((u) => Math.hypot(u.x - px, u.y - py) < 26)) continue;
      used.push({ x: px, y: py });
      spawns.push({
        type: rng.pick(pool),
        x: px, y: py, tx: cell.x, ty: cell.y,
        tier: dungeon.tier,
        elite: roomIndex > 1 && rng.chance(0.1 + dungeon.tier * 0.012),
      });
    }
  } else if (kind === 'boss') {
    const bx = 18 * TILE + 8, by = 7 * TILE + 8;
    spawns.push({ type: 'boss', boss: dungeon.boss, tier: dungeon.tier, x: bx, y: by, tx: 18, ty: 7 });
  }

  return {
    dungeonId: dungeon.id,
    run,
    roomIndex,
    rooms: dungeon.rooms,
    kind,
    pattern,
    theme: dungeon.theme,
    solid,
    entryPx: { ...ENTRY_PX },
    exitPx: { ...EXIT_PX },
    chest,
    spawns,
    seed,
    entryTile: { x: 1, y: 8 },
    exitTile: { x: ROOM_W - 2, y: 8 },
    chestFlag: chest ? `dchest:${dungeon.id}:${run}:${roomIndex}` : null,
    isCleared: kind === 'start',
    bossDead: false,
  };
}

export function canWalkRoom(room, px, py, radius = 4.5) {
  const offsets = [[0, 0], [-radius, -radius * 0.7], [radius, -radius * 0.7], [-radius, radius * 0.7], [radius, radius * 0.7], [0, radius * 0.8]];
  for (const [ox, oy] of offsets) {
    const tx = Math.floor((px + ox) / TILE);
    const ty = Math.floor((py + oy) / TILE);
    if (tx < 0 || ty < 0 || tx >= ROOM_W || ty >= ROOM_H) return false;
    if (room.solid[idx(tx, ty)]) return false;
  }
  return true;
}

export function roomAt(room, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= ROOM_W || ty >= ROOM_H) return { tx, ty, solid: true };
  return { tx, ty, solid: !!room.solid[idx(tx, ty)] };
}
