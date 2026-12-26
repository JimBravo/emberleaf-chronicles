// Deterministic overworld generator: terrain, towns, roads, dungeons, docks, islands and landmarks.
// The same seed always produces the same world, which lets co-op clients build collision locally.

import {
  WORLD_W, WORLD_H, TILE, TERRAIN, DECO, DECO_SOLID, REGIONS, TOWNS, BEACONS, ISLANDS, DUNGEONS,
  BUILDING_LAYOUT, BUILDING_ORDER, RESIDENTS, SPECIAL_NPCS, SIGNPOST_TEXTS,
} from '../data/worlddata.js';
import { RNG, hash2, fbm2D } from '../core/rng.js';
import { dist } from '../core/utils.js';

export const WORLD_SEED = 20261225;
export const TERRAIN_BLOCK_FOOT = new Set([TERRAIN.DEEP, TERRAIN.WATER, TERRAIN.ROCK]);
export const TERRAIN_BOAT_OK = new Set([TERRAIN.WATER, TERRAIN.DEEP, TERRAIN.DOCK]);

const idx = (x, y, w = WORLD_W) => y * w + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
const W = WORLD_W;

// ---- region map -----------------------------------------------------------

export function regionAt(tx, ty) {
  const n = fbm2D(tx / 23, ty / 23, WORLD_SEED + 900, 2) - 0.5;
  const wob = n * 26;
  if (ty < 48 + wob * 0.8 && tx > 106 + wob * 0.5) return 'frostpeak';
  if (tx < 62 + wob && ty < 70 + wob * 0.6) return 'mistwood';
  if (tx < 54 + wob * 0.8 && ty > 96 + wob * 0.5) return 'coast';
  if (tx < 60 + wob) return 'cliffs';
  if (ty > 102 + wob * 0.7 && tx > 114 + wob * 0.5) return 'marsh';
  if (tx > 160 + wob * 0.7 && ty > 50 + wob * 0.5) return 'dunes';
  return 'vale';
}

function baseTerrainFor(region, n2, hv) {
  switch (region) {
    case 'mistwood':
      if (n2 > 0.69) return TERRAIN.GRASS;
      if (n2 < 0.32) return TERRAIN.FLOWERS;
      return TERRAIN.FOREST;
    case 'frostpeak':
      if (n2 > 0.72) return TERRAIN.ROCK;
      if (n2 < 0.3) return TERRAIN.ICE;
      return TERRAIN.SNOW;
    case 'coast':
      if (n2 > 0.62) return TERRAIN.GRASS;
      if (n2 < 0.32) return TERRAIN.HILL;
      return TERRAIN.SAND;
    case 'marsh':
      if (n2 > 0.68) return TERRAIN.GRASS;
      return TERRAIN.SWAMP;
    case 'dunes':
      if (n2 > 0.74) return TERRAIN.ROCK;
      if (n2 > 0.56) return TERRAIN.HILL;
      if (n2 < 0.36) return TERRAIN.SAND;
      return TERRAIN.DESERT;
    case 'cliffs':
      if (n2 > 0.72) return TERRAIN.ROCK;
      if (n2 < 0.32) return TERRAIN.GRASS;
      return TERRAIN.HILL;
    case 'vale':
    default:
      if (n2 > 0.69) return TERRAIN.HILL;
      if (n2 < 0.3) return TERRAIN.FLOWERS;
      return TERRAIN.GRASS;
  }
}

function baseDecoFor(terrain, region, rng, hv) {
  const r = rng.next();
  if (terrain === TERRAIN.WATER) return r < 0.016 ? DECO.LILY : DECO.NONE;
  if (terrain === TERRAIN.SAND) return r < 0.016 ? DECO.SEASHELL : DECO.NONE;
  if (terrain === TERRAIN.FOREST) {
    if (r < 0.21) return DECO.TREE;
    if (r < 0.25) return DECO.BUSH;
    if (r < 0.275) return DECO.MUSHROOM;
    if (r < 0.3) return DECO.FLOWER;
    return DECO.NONE;
  }
  if (terrain === TERRAIN.SNOW) {
    if (r < 0.075) return DECO.PINE;
    if (r < 0.1) return DECO.ROCK;
    if (r < 0.115) return DECO.CRYSTAL;
    return DECO.NONE;
  }
  if (terrain === TERRAIN.ICE) return r < 0.025 ? DECO.CRYSTAL : DECO.NONE;
  if (terrain === TERRAIN.SWAMP) {
    if (r < 0.065) return DECO.DEADTREE;
    if (r < 0.12) return DECO.REED;
    if (r < 0.14) return DECO.MUSHROOM;
    return DECO.NONE;
  }
  if (terrain === TERRAIN.DESERT) {
    if (r < 0.028) return DECO.CACTUS;
    if (r < 0.045) return DECO.ROCK;
    if (r < 0.06) return DECO.DEADTREE;
    return DECO.NONE;
  }
  if (terrain === TERRAIN.HILL) {
    if (r < 0.03) return DECO.ROCK;
    if (r < 0.055) return DECO.PINE;
    if (r < 0.075) return DECO.BUSH;
    return DECO.NONE;
  }
  if (terrain === TERRAIN.GRASS || terrain === TERRAIN.FLOWERS) {
    if (r < 0.03) return DECO.TREE;
    if (r < 0.055) return DECO.BUSH;
    if (r < 0.085) return DECO.ROCK;
    if (r < 0.14) return DECO.FLOWER;
    return DECO.NONE;
  }
  return DECO.NONE;
}

// ---- A* for road carving --------------------------------------------------

class MinHeap {
  constructor() { this.a = []; }
  push(node) {
    const a = this.a;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

const ROAD_COST = {
  [TERRAIN.DEEP]: 26,
  [TERRAIN.WATER]: 14,
  [TERRAIN.SAND]: 1.15,
  [TERRAIN.GRASS]: 1,
  [TERRAIN.FOREST]: 1.7,
  [TERRAIN.HILL]: 1.6,
  [TERRAIN.ROCK]: 7,
  [TERRAIN.SNOW]: 1.25,
  [TERRAIN.ICE]: 1.3,
  [TERRAIN.SWAMP]: 2,
  [TERRAIN.DESERT]: 1.2,
  [TERRAIN.PATH]: 0.9,
  [TERRAIN.BRIDGE]: 0.9,
  [TERRAIN.DOCK]: 1,
  [TERRAIN.FLOWERS]: 1,
  [TERRAIN.ASH]: 1.5,
};

function findRoadPath(terrain, sx, sy, gx, gy) {
  const total = WORLD_W * WORLD_H;
  const g = new Float32Array(total).fill(Infinity);
  const from = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const heap = new MinHeap();
  const start = idx(sx, sy);
  const goal = idx(gx, gy);
  g[start] = 0;
  heap.push({ i: start, f: Math.abs(gx - sx) + Math.abs(gy - sy) });
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let found = false;
  while (heap.size) {
    const cur = heap.pop();
    const ci = cur.i;
    if (closed[ci]) continue;
    closed[ci] = 1;
    if (ci === goal) { found = true; break; }
    const cx = ci % W;
    const cy = (ci / W) | 0;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      // Keep a one-tile sea margin so roads never hug the map edge.
      if (nx < 4 || ny < 4 || nx >= W - 4 || ny >= WORLD_H - 4) continue;
      const ni = idx(nx, ny);
      if (closed[ni]) continue;
      const cost = ROAD_COST[terrain[ni]] ?? 3;
      const ng = g[ci] + cost;
      if (ng < g[ni]) {
        g[ni] = ng;
        from[ni] = ci;
        heap.push({ i: ni, f: ng + Math.abs(gx - nx) + Math.abs(gy - ny) });
      }
    }
  }
  if (!found) return null;
  const path = [];
  let c = goal;
  let guard = 0;
  while (c !== -1 && guard++ < total) {
    path.push({ x: c % W, y: (c / W) | 0 });
    if (c === start) break;
    c = from[c];
  }
  path.reverse();
  return path;
}

// ---- generator ------------------------------------------------------------

export function generateWorld() {
  const w = WORLD_W;
  const h = WORLD_H;
  const terrain = new Uint8Array(w * h);
  const deco = new Uint8Array(w * h);
  const rng = new RNG(WORLD_SEED);
  const decoRng = new RNG(WORLD_SEED + 77);

  // 1. Base terrain ---------------------------------------------------------
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(x, y);
      let t = TERRAIN.GRASS;
      if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) {
        t = TERRAIN.DEEP;
      } else {
        const nx = (x - w / 2) / (w / 2);
        const ny = (y - h / 2) / (h / 2);
        const r = Math.sqrt(nx * nx + ny * ny);
        const n1 = fbm2D(x / 36, y / 36, WORLD_SEED + 11, 4);
        const n2 = fbm2D(x / 12, y / 12, WORLD_SEED + 57, 3);
        const elev = r + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.06;
        if (elev > 1.09) t = TERRAIN.DEEP;
        else if (elev > 1.0) t = TERRAIN.WATER;
        else {
          const lake = fbm2D(x / 15 + 10, y / 15 - 4, WORLD_SEED + 131, 3);
          const region = regionAt(x, y);
          if (lake > 0.755 && r < 0.7) t = TERRAIN.WATER;
          else t = baseTerrainFor(region, n2, hash2(x, y, WORLD_SEED));
        }
      }
      terrain[i] = t;
      deco[i] = baseDecoFor(t, regionAt(x, y), decoRng, hash2(x, y, WORLD_SEED + 5));
    }
  }

  const world = {
    w, h, terrain, deco, blocked: new Uint8Array(w * h),
    seed: WORLD_SEED,
    buildings: [], portals: [], beacons: [], npcs: [], boards: [], signs: [],
    springs: [], camps: [], fishingSpots: [], ruins: [], chests: [], docks: [], islands: [],
    buildingsByTile: new Map(),
  };

  const setT = (x, y, t) => {
    if (!inb(x, y)) return;
    terrain[idx(x, y)] = t;
    deco[idx(x, y)] = 0;
  };

  function clearDisc(cx, cy, radius, opts = {}) {
    const r2 = radius * radius;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (!inb(x, y)) continue;
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r2) continue;
        const i = idx(x, y);
        deco[i] = 0;
        if (opts.terrain != null) terrain[i] = opts.terrain;
        else if (opts.outsideTerrain != null) {
          const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
          terrain[i] = d <= (opts.cobble || radius - 2) ? TERRAIN.PATH : opts.outsideTerrain;
        }
      }
    }
  }

  // 2. Towns ----------------------------------------------------------------
  for (const town of TOWNS) {
    const region = REGIONS[town.region];
    const outT = region.ground === 'FOREST' ? TERRAIN.GRASS : region.ground === 'SWAMP' ? TERRAIN.GRASS : region.ground === 'HILL' ? TERRAIN.GRASS : region.ground === 'SAND' ? TERRAIN.GRASS : region.ground === 'DESERT' ? TERRAIN.SAND : TERRAIN.GRASS;
    clearDisc(town.tx, town.ty, town.radius + 4, { outsideTerrain: outT, cobble: town.radius + 0.5 });
    // Soften the outer snow/marsh towns with a little walkable border ring.
    for (let k = 0; k < 70; k++) {
      const a = (k / 70) * Math.PI * 2;
      const rr = town.radius + 3 + (k % 3) * 0.2;
      const x = Math.round(town.tx + Math.cos(a) * rr);
      const y = Math.round(town.ty + Math.sin(a) * rr);
      if (inb(x, y) && (terrain[idx(x, y)] === TERRAIN.WATER || terrain[idx(x, y)] === TERRAIN.DEEP)) {
        terrain[idx(x, y)] = outT;
        deco[idx(x, y)] = 0;
      }
    }
  }

  // 3. Dungeon courtyards ----------------------------------------------------
  for (const d of DUNGEONS) {
    const region = REGIONS[d.region];
    const outT = region.ground === 'FOREST' ? TERRAIN.GRASS : region.ground === 'SWAMP' ? TERRAIN.GRASS : region.ground === 'HILL' ? TERRAIN.GRASS : region.ground === 'SAND' ? TERRAIN.GRASS : region.ground === 'DESERT' ? TERRAIN.SAND : TERRAIN.GRASS;
    clearDisc(d.tx, d.ty, 6, { outsideTerrain: outT, cobble: 3.2 });
    // Keep the whole disc land so the courtyard is not a tiny island.
    for (let y = d.ty - 6; y <= d.ty + 6; y++) {
      for (let x = d.tx - 6; x <= d.tx + 6; x++) {
        if (!inb(x, y)) continue;
        const i = idx(x, y);
        if (terrain[i] === TERRAIN.WATER || terrain[i] === TERRAIN.DEEP) terrain[i] = outT;
      }
    }
  }

  // 4. Beacons ---------------------------------------------------------------
  for (const b of BEACONS) {
    clearDisc(b.tx, b.ty, 3.4, { terrain: TERRAIN.PATH });
    b.x = b.tx * TILE + 8;
    b.y = b.ty * TILE + 8;
  }

  // 5. Islands ---------------------------------------------------------------
  const treasureRng = new RNG(WORLD_SEED + 4242);
  const ISLAND_GEAR = {
    isle_ember: 'tide_hood', isle_coral: 'tide_pendant', isle_gull: 'bogshroud', isle_sun: 'sun_visor', isle_moon: 'frostweave_hood',
  };
  for (const isle of ISLANDS) {
    const R = 5.2;
    for (let y = Math.floor(isle.ty - R - 1); y <= Math.ceil(isle.ty + R + 1); y++) {
      for (let x = Math.floor(isle.tx - R - 1); x <= Math.ceil(isle.tx + R + 1); x++) {
        if (!inb(x, y)) continue;
        const d = Math.sqrt((x - isle.tx) ** 2 + (y - isle.ty) ** 2);
        const i = idx(x, y);
        if (d <= R - 1.4) {
          terrain[i] = d < R - 3.1 ? TERRAIN.PATH : TERRAIN.GRASS;
          deco[i] = 0;
        } else if (d <= R) {
          terrain[i] = TERRAIN.SAND;
          deco[i] = 0;
        }
      }
    }
    isle.x = isle.tx * TILE + 8;
    isle.y = isle.ty * TILE + 8;
    isle.radius = R * TILE;
    // A palm on the rim for a recognizable silhouette (and collision only at the rim).
    const px = Math.round(isle.tx + 2.6);
    const py = Math.round(isle.ty - 2.2);
    if (inb(px, py)) deco[idx(px, py)] = DECO.TREE;
    deco[idx(isle.tx, isle.ty)] = 0;
    world.islands.push(isle);
    world.chests.push({
      id: isle.chest || `${isle.id}_chest`,
      x: isle.x,
      y: isle.y,
      tx: isle.tx,
      ty: isle.ty,
      kind: 'island',
      islandId: isle.id,
      name: `${isle.name} Chest`,
      loot: { coins: isle.loot?.coins || 100, gear: ISLAND_GEAR[isle.id] || isle.loot?.gear || null },
    });
  }

  // 6. Roads -----------------------------------------------------------------
  const nodePos = {};
  for (const t of TOWNS) nodePos[`town:${t.id}`] = { x: t.tx, y: t.ty };
  for (const d of DUNGEONS) nodePos[`dungeon:${d.id}`] = { x: d.tx, y: d.ty };
  for (const b of BEACONS) nodePos[`beacon:${b.id}`] = { x: b.tx, y: b.ty };
  const EDGES = [
    ['town:emberfall', 'town:mossmere'], ['town:mossmere', 'town:cliffside'], ['town:cliffside', 'town:saltwind'],
    ['town:saltwind', 'town:emberfall'], ['town:emberfall', 'town:snowhollow'], ['town:snowhollow', 'town:duneveil'],
    ['town:duneveil', 'town:bogwater'], ['town:bogwater', 'town:emberfall'], ['town:snowhollow', 'town:bogwater'],
    ['town:mossmere', 'dungeon:mosswick'], ['town:mossmere', 'beacon:beacon_0'], ['town:mossmere', 'dungeon:whispering'],
    ['town:saltwind', 'dungeon:tidecaller'], ['town:saltwind', 'dungeon:smugglers'], ['town:saltwind', 'beacon:beacon_1'],
    ['town:snowhollow', 'dungeon:frostfang'], ['town:snowhollow', 'dungeon:frozen'], ['town:snowhollow', 'beacon:beacon_2'],
    ['town:bogwater', 'dungeon:mirelight'], ['town:bogwater', 'beacon:beacon_3'],
    ['town:duneveil', 'dungeon:sunscar'], ['town:duneveil', 'dungeon:mirage'], ['town:duneveil', 'beacon:beacon_4'],
    ['town:cliffside', 'dungeon:galecrest'], ['town:cliffside', 'beacon:beacon_5'],
    ['town:emberfall', 'dungeon:obsidian'], ['town:emberfall', 'dungeon:cinder_crown'],
  ];
  const roadTiles = new Set();
  for (const [a, b] of EDGES) {
    const pa = nodePos[a];
    const pb = nodePos[b];
    if (!pa || !pb) continue;
    const path = findRoadPath(terrain, pa.x, pa.y, pb.x, pb.y);
    if (!path) continue;
    for (let k = 0; k < path.length; k++) {
      const { x, y } = path[k];
      const carve = (cx, cy) => {
        if (!inb(cx, cy)) return;
        const i = idx(cx, cy);
        const t = terrain[i];
        if (t === TERRAIN.WATER || t === TERRAIN.DEEP) terrain[i] = TERRAIN.BRIDGE;
        else if (t !== TERRAIN.BRIDGE) terrain[i] = TERRAIN.PATH;
        deco[i] = 0;
        roadTiles.add(i);
      };
      carve(x, y);
      // Two tiles wide. Prefer a walkable neighbour over deep water.
      const n1 = { x: x + 1, y };
      const n2 = { x, y: y + 1 };
      const pickSide = (n1x, n1y) => {
        if (!inb(n1x, n1y)) return false;
        return terrain[idx(n1x, n1y)] !== TERRAIN.DEEP;
      };
      if (pickSide(n1.x, n1.y)) carve(n1.x, n1.y);
      else carve(n2.x, n2.y);
    }
    // Make sure the two endpoints are paved even after terrain edits.
    for (const p of [pa, pb]) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = p.x + dx, y = p.y + dy;
        if (!inb(x, y)) continue;
        if (terrain[idx(x, y)] === TERRAIN.WATER || terrain[idx(x, y)] === TERRAIN.DEEP) terrain[idx(x, y)] = TERRAIN.BRIDGE;
        else if (terrain[idx(x, y)] !== TERRAIN.BRIDGE) terrain[idx(x, y)] = TERRAIN.PATH;
        deco[idx(x, y)] = 0;
      }
    }
  }

  // Road tiles grouped by region, used to place landmarks along reachable paths.
  const roadByRegion = {};
  for (const i of roadTiles) {
    const x = i % w, y = (i / w) | 0;
    if (terrain[i] !== TERRAIN.PATH) continue;
    const r = regionAt(x, y);
    (roadByRegion[r] ||= []).push({ x, y });
  }
  const allRoadLand = [];
  for (const i of roadTiles) {
    const x = i % w, y = (i / w) | 0;
    if (terrain[i] === TERRAIN.PATH) allRoadLand.push({ x, y });
  }

  // 7. Buildings, boards, signs, NPCs ---------------------------------------
  for (const town of TOWNS) {
    for (const type of BUILDING_ORDER) {
      const def = BUILDING_LAYOUT[type];
      const bx = town.tx + def.dx;
      const by = town.ty + def.dy;
      const b = {
        id: `${town.id}_${type}`,
        townId: town.id,
        townName: town.name,
        type,
        name: `${town.name} ${def.name}`,
        shortName: def.name,
        icon: def.icon,
        bx, by, w: def.w, h: def.h,
        doorTx: bx + 2,
        doorTy: by + def.h - 1,
        x: (bx + def.w / 2) * TILE,
        y: (by + def.h / 2) * TILE,
        ix: (bx + 2) * TILE + 8,
        iy: (by + def.h - 1) * TILE + 8,
        roof: town.roof,
        wall: town.wall,
        accent: town.accent,
      };
      world.buildings.push(b);
      for (let yy = by; yy < by + def.h; yy++) {
        for (let xx = bx; xx < bx + def.w; xx++) {
          if (inb(xx, yy)) {
            deco[idx(xx, yy)] = 0;
            world.buildingsByTile.set(idx(xx, yy), b.id);
          }
        }
      }
    }
    // Quest board and signpost sit on the open plaza south-east of the fountain.
    const boardTx = town.tx + 3;
    const boardTy = town.ty + 5;
    if (inb(boardTx, boardTy)) {
      setT(boardTx, boardTy, TERRAIN.PATH);
      world.boards.push({ id: `board_${town.id}`, townId: town.id, tx: boardTx, ty: boardTy, x: boardTx * TILE + 8, y: boardTy * TILE + 8, name: `${town.name} Quest Board` });
    }
    const signTx = town.tx + 4;
    const signTy = town.ty + 9;
    if (inb(signTx, signTy)) {
      setT(signTx, signTy, TERRAIN.PATH);
      world.signs.push({ id: `sign_${town.id}`, townId: town.id, tx: signTx, ty: signTy, x: signTx * TILE + 8, y: signTy * TILE + 8, text: SIGNPOST_TEXTS[TOWNS.indexOf(town) % SIGNPOST_TEXTS.length] });
    }
    // Residents (interactive townsfolk).
    for (const res of RESIDENTS.filter((r) => r.town === town.id)) {
      const tx = town.tx + res.dx;
      const ty = town.ty + res.dy;
      if (inb(tx, ty)) setT(tx, ty, TERRAIN.PATH);
      world.npcs.push({ ...res, tx, ty, x: tx * TILE + 8, y: ty * TILE + 8, special: false, phase: (tx * 7 + ty * 13) % 10 });
    }
  }
  for (const sp of SPECIAL_NPCS) {
    const town = TOWNS.find((t) => t.id === sp.town);
    if (!town) continue;
    const tx = town.tx + sp.dx;
    const ty = town.ty + sp.dy;
    if (inb(tx, ty)) setT(tx, ty, TERRAIN.PATH);
    world.npcs.push({ ...sp, tx, ty, x: tx * TILE + 8, y: ty * TILE + 8, special: true, phase: (tx + ty) % 7 });
  }
  world.portals = DUNGEONS.map((d) => ({
    id: d.id ? `portal_${d.id}` : '',
    dungeonId: d.id, name: d.name, desc: d.desc, region: d.region, tier: d.tier, main: d.main, theme: d.theme,
    tx: d.tx, ty: d.ty, x: d.tx * TILE + 8, y: d.ty * TILE + 8,
  }));
  world.beacons = BEACONS.map((b) => ({ ...b }));

  // 8. Docks -----------------------------------------------------------------
  function rayHitsBuilding(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / steps);
      const y = Math.round(y0 + ((y1 - y0) * s) / steps);
      if (world.buildingsByTile.has(idx(x, y))) return true;
    }
    return false;
  }
  function placeDock(town) {
    const cx = town.tx;
    const cy = town.ty;
    // Try rays around the compass; prefer the southward directions so docks face the sea.
    const angleOrder = [];
    for (let k = 0; k < 32; k++) angleOrder.push(k * (Math.PI * 2) / 32);
    let best = null;
    for (const ang of angleOrder) {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let hit = null;
      let blockedByBuilding = false;
      for (let r = 11; r <= 80; r += 0.5) {
        const tx = Math.round(cx + dx * r);
        const ty = Math.round(cy + dy * r);
        if (!inb(tx, ty)) break;
        if (r > 11.2 && world.buildingsByTile.has(idx(tx, ty))) { blockedByBuilding = true; break; }
        const t = terrain[idx(tx, ty)];
        if (t === TERRAIN.WATER || t === TERRAIN.DEEP) { hit = { r, tx, ty }; break; }
      }
      if (hit && !blockedByBuilding) {
        // Prefer shorter docks, with a slight bias toward the south.
        const score = hit.r + (dy < 0 ? 14 : 0) + (dy > 0.3 ? -4 : 0);
        if (!best || score < best.score) best = { ...hit, score, dx, dy };
      }
    }
    if (!best) return;
    const startR = 11.2;
    const endR = best.r + 2.2;
    let dockStart = null;
    for (let r = startR; r <= endR; r += 0.35) {
      const tx = Math.round(cx + best.dx * r);
      const ty = Math.round(cy + best.dy * r);
      if (!inb(tx, ty)) continue;
      if (rayHitsBuilding(tx, ty, tx, ty)) continue;
      const i = idx(tx, ty);
      const cur = terrain[i];
      if (cur === TERRAIN.WATER || cur === TERRAIN.DEEP) {
        terrain[i] = TERRAIN.DOCK;
        deco[i] = 0;
        if (!dockStart) dockStart = { tx, ty };
      } else if (r < best.r) {
        // Boardwalk approach to the water.
        if (cur !== TERRAIN.DOCK) terrain[i] = TERRAIN.PATH;
        deco[i] = 0;
      }
    }
    if (!dockStart) return;
    const ix = dockStart.tx * TILE + 8;
    const iy = dockStart.ty * TILE + 8;
    // Clear any deco around the dock head so boats have open water.
    for (let yy = dockStart.ty - 2; yy <= dockStart.ty + 2; yy++) for (let xx = dockStart.tx - 2; xx <= dockStart.tx + 2; xx++) {
      if (!inb(xx, yy)) continue;
      if (deco[idx(xx, yy)] === DECO.LILY) deco[idx(xx, yy)] = 0;
    }
    world.docks.push({ id: `dock_${town.id}`, townId: town.id, name: `${town.name} Dock`, tx: dockStart.tx, ty: dockStart.ty, x: ix, y: iy, dx: best.dx, dy: best.dy });
  }
  for (const town of TOWNS) if (town.dock) placeDock(town);

  // 9. Landmarks near roads --------------------------------------------------
  function isOpenLand(tx, ty) {
    if (!inb(tx, ty)) return false;
    const t = terrain[idx(tx, ty)];
    if (t === TERRAIN.WATER || t === TERRAIN.DEEP || t === TERRAIN.ROCK || t === TERRAIN.DOCK) return false;
    if (DECO_SOLID.has(deco[idx(tx, ty)])) return false;
    if (world.buildingsByTile.has(idx(tx, ty))) return false;
    return true;
  }
  function farFromTowns(tx, ty, min = 15) {
    for (const t of TOWNS) if (Math.hypot(tx - t.tx, ty - t.ty) < min) return false;
    return true;
  }
  function farFromPortals(tx, ty, min = 6) {
    for (const d of DUNGEONS) if (Math.hypot(tx - d.tx, ty - d.ty) < min) return false;
    return true;
  }
  function usedByPoi(tx, ty, min = 5) {
    for (const p of [...world.springs, ...world.camps, ...world.ruins, ...world.chests, ...world.docks]) {
      if (Math.hypot(tx - p.tx, ty - p.ty) < min) return true;
    }
    return false;
  }
  function carveSpur(from, to) {
    let x = from.x, y = from.y;
    const tox = Math.round(to.tx ?? to.x);
    const toy = Math.round(to.ty ?? to.y);
    const pts = [];
    let guard = 0;
    while (x !== tox && guard++ < 400) { x += Math.sign(tox - x); pts.push({ x, y }); }
    while (y !== toy && guard++ < 800) { y += Math.sign(toy - y); pts.push({ x, y }); }
    for (const p of pts) {
      const i = idx(p.x, p.y);
      if (!inb(p.x, p.y)) continue;
      const t = terrain[i];
      if (t === TERRAIN.WATER || t === TERRAIN.DEEP) terrain[i] = TERRAIN.BRIDGE;
      else if (t !== TERRAIN.BRIDGE && t !== TERRAIN.DOCK) terrain[i] = TERRAIN.PATH;
      deco[i] = 0;
    }
  }
  function nearestRoad(tx, ty, region = null) {
    let best = null;
    let bd = 1e9;
    const pool = region && roadByRegion[region]?.length ? roadByRegion[region] : allRoadLand;
    for (const p of pool) {
      const d = Math.abs(p.x - tx) + Math.abs(p.y - ty);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function placeLandmark(kind, region, attempts = 500) {
    const lr = new RNG(WORLD_SEED + region.length * 131 + kind.length * 977 + world.springs.length * 31 + world.camps.length * 53 + world.ruins.length * 71 + world.chests.length * 97);
    const pool = roadByRegion[region]?.length ? roadByRegion[region] : allRoadLand;
    for (let a = 0; a < attempts; a++) {
      const road = lr.pick(pool);
      const ang = lr.float(0, Math.PI * 2);
      const rad = lr.int(3, 8);
      const tx = Math.round(road.x + Math.cos(ang) * rad);
      const ty = Math.round(road.y + Math.sin(ang) * rad);
      if (!isOpenLand(tx, ty)) continue;
      if (regionAt(tx, ty) !== region) continue;
      if (!farFromTowns(tx, ty, kind === 'ruin' ? 16 : 14)) continue;
      if (!farFromPortals(tx, ty, 7)) continue;
      if (usedByPoi(tx, ty, kind === 'chest' ? 6 : 7)) continue;
      if (world.buildingsByTile.has(idx(tx, ty))) continue;
      // Do not place on top of another region's beacon.
      if (world.beacons.some((b) => Math.hypot(b.tx - tx, b.ty - ty) < 5)) continue;
      // Keep off the existing road so landmarks sit beside it, not in the middle.
      if (terrain[idx(tx, ty)] === TERRAIN.PATH) continue;
      return { tx, ty, road, rng: lr };
    }
    return null;
  }
  function clearSpot(tx, ty, radius) {
    for (let y = ty - radius; y <= ty + radius; y++) for (let x = tx - radius; x <= tx + radius; x++) {
      if (!inb(x, y)) continue;
      if (Math.hypot(x - tx, y - ty) > radius + 0.3) continue;
      const i = idx(x, y);
      const t = terrain[i];
      deco[i] = 0;
      if (t === TERRAIN.WATER || t === TERRAIN.DEEP) terrain[i] = TERRAIN.GRASS;
      else if (t === TERRAIN.ROCK) terrain[i] = TERRAIN.HILL;
    }
  }

  // Fairy springs and wayfarer camps: two of each in every region.
  for (const region of Object.keys(REGIONS)) {
    for (let n = 0; n < 2; n++) {
      const spot = placeLandmark('spring', region, 800);
      if (!spot) continue;
      clearSpot(spot.tx, spot.ty, 2);
      terrain[idx(spot.tx, spot.ty)] = TERRAIN.GRASS;
      deco[idx(spot.tx, spot.ty)] = 0;
      carveSpur(spot.road, spot);
      world.springs.push({ id: `spring_${region}_${n}`, kind: 'spring', name: `${REGIONS[region].name} Fairy Spring`, region, tx: spot.tx, ty: spot.ty, x: spot.tx * TILE + 8, y: spot.ty * TILE + 8 });
    }
    for (let n = 0; n < 2; n++) {
      const spot = placeLandmark('camp', region, 800);
      if (!spot) continue;
      clearSpot(spot.tx, spot.ty, 1);
      carveSpur(spot.road, spot);
      world.camps.push({ id: `camp_${region}_${n}`, kind: 'camp', name: `${REGIONS[region].name} Wayfarer Camp`, region, tx: spot.tx, ty: spot.ty, x: spot.tx * TILE + 8, y: spot.ty * TILE + 8 });
    }
    for (let n = 0; n < 2; n++) {
      const spot = placeLandmark('ruin', region, 800);
      if (!spot) continue;
      clearSpot(spot.tx, spot.ty, 2);
      carveSpur(spot.road, spot);
      world.ruins.push({ id: `ruin_${region}_${n}`, kind: 'ruin', name: `${REGIONS[region].name} Old Ruin`, region, tx: spot.tx, ty: spot.ty, x: spot.tx * TILE + 8, y: spot.ty * TILE + 8, lore: RUIN_LORE[region] });
    }
  }

  // Fishing spots: at least two per region, each beside fishable water and linked to a road.
  // Multi-source BFS from every road tile gives each tile its nearest road for spur carving.
  const roadDistGrid = new Int16Array(w * h).fill(-1);
  const roadParent = new Int32Array(w * h).fill(-1);
  {
    const q = [];
    for (const p of allRoadLand) {
      const i = idx(p.x, p.y);
      if (roadDistGrid[i] === -1) { roadDistGrid[i] = 0; roadParent[i] = i; q.push(i); }
    }
    for (let head = 0; head < q.length; head++) {
      const ci = q[head];
      const cx = ci % w, cy = (ci / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
        const ni = idx(nx, ny);
        if (roadDistGrid[ni] !== -1) continue;
        roadDistGrid[ni] = roadDistGrid[ci] + 1;
        roadParent[ni] = roadParent[ci];
        q.push(ni);
      }
    }
  }
  const nearestRoadInfo = (tx, ty) => {
    const i = idx(tx, ty);
    const pi = roadParent[i];
    if (pi < 0) return null;
    return { x: pi % w, y: (pi / w) | 0, d: roadDistGrid[i] };
  };
  const fishSpotsPerRegion = {};
  for (const region of Object.keys(REGIONS)) {
    const cands = [];
    for (let ty = 4; ty < h - 4; ty++) {
      for (let tx = 4; tx < w - 4; tx++) {
        const wt = terrain[idx(tx, ty)];
        if (wt !== TERRAIN.WATER && wt !== TERRAIN.DEEP) continue;
        if (regionAt(tx, ty) !== region) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const lx = tx + dx, ly = ty + dy;
          if (!inb(lx, ly)) continue;
          const lt = terrain[idx(lx, ly)];
          if (lt === TERRAIN.WATER || lt === TERRAIN.DEEP || lt === TERRAIN.ROCK || lt === TERRAIN.DOCK || lt === TERRAIN.BRIDGE) continue;
          if (regionAt(lx, ly) !== region) continue;
          if (world.buildingsByTile.has(idx(lx, ly))) continue;
          if (!farFromTowns(lx, ly, 14) || !farFromPortals(lx, ly, 6)) continue;
          if (world.chests.some((c) => c.kind === 'island' && Math.abs(c.tx - lx) <= 9 && Math.abs(c.ty - ly) <= 9)) continue;
          const near = nearestRoadInfo(lx, ly);
          if (!near || near.d > 16) continue;
          cands.push({ tx: lx, ty: ly, wx: tx, wy: ty, road: { x: near.x, y: near.y }, d: near.d });
        }
      }
    }
    cands.sort((a, b) => a.d - b.d || a.ty - b.ty || a.tx - b.tx);
    for (const c of cands) {
      if ((fishSpotsPerRegion[region] || 0) >= 2) break;
      if (world.fishingSpots.some((f) => Math.hypot(f.tx - c.tx, f.ty - c.ty) < 7)) continue;
      // Clear the chosen shore tile and carve a short trail to the nearest road.
      clearSpot(c.tx, c.ty, 0);
      deco[idx(c.wx, c.wy)] = 0;
      carveSpur(c.road, { x: c.tx, y: c.ty });
      const n = fishSpotsPerRegion[region] || 0;
      world.fishingSpots.push({ id: `fish_${region}_${n}`, kind: 'fishing', name: `${REGIONS[region].name} Fishing Spot`, region, tx: c.tx, ty: c.ty, wx: c.wx, wy: c.wy, x: c.tx * TILE + 8, y: c.ty * TILE + 8, waterX: c.wx * TILE + 8, waterY: c.wy * TILE + 8 });
      fishSpotsPerRegion[region] = n + 1;
    }
    // Fallback: carve a small pond beside a road-linked landmark so every region always has fishing.
    let guard = 0;
    while ((fishSpotsPerRegion[region] || 0) < 2 && guard++ < 30) {
      const spot = placeLandmark('fish', region, 400);
      if (!spot) break;
      if (world.fishingSpots.some((f) => Math.hypot(f.tx - spot.tx, f.ty - spot.ty) < 7)) continue;
      clearSpot(spot.tx, spot.ty, 1);
      // Find two adjacent tiles to turn into a pond.
      let pond = null;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [2, 0], [0, 2]]) {
        const px = spot.tx + dx, py = spot.ty + dy;
        if (!inb(px, py) || world.buildingsByTile.has(idx(px, py))) continue;
        if (farFromTowns(px, py, 12) && farFromPortals(px, py, 5)) { pond = { x: px, y: py }; break; }
      }
      if (!pond) continue;
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) {
        const px = pond.x + ox, py = pond.y + oy;
        if (inb(px, py)) { terrain[idx(px, py)] = TERRAIN.WATER; deco[idx(px, py)] = 0; }
      }
      carveSpur(spot.road, { x: spot.tx, y: spot.ty });
      const n = fishSpotsPerRegion[region] || 0;
      world.fishingSpots.push({ id: `fish_${region}_${n}`, kind: 'fishing', name: `${REGIONS[region].name} Fishing Spot`, region, tx: spot.tx, ty: spot.ty, wx: pond.x, wy: pond.y, x: spot.tx * TILE + 8, y: spot.ty * TILE + 8, waterX: pond.x * TILE + 8, waterY: pond.y * TILE + 8 });
      fishSpotsPerRegion[region] = n + 1;
    }
  }

  // World chests: three per region; the first in each region is guaranteed to hold gear.
  const CHEST_GEAR = {
    mistwood: ['scout_hood', 'mossweave_cloak', 'wayfarer_charm', 'moss_charm'],
    coast: ['ranger_cap', 'leather_jerkin', 'tide_pendant', 'mossweave_cloak'],
    vale: ['scout_hood', 'moss_charm', 'iron_helm', 'wayfarer_charm'],
    cliffs: ['iron_helm', 'chain_hauberk', 'leather_jerkin', 'frost_talisman'],
    frostpeak: ['frost_talisman', 'chain_hauberk', 'frostweave_hood', 'ranger_cap'],
    marsh: ['moss_cap', 'leather_jerkin', 'tide_pendant', 'mossweave_cloak'],
    dunes: ['dune_wrap', 'sun_anklet', 'chain_hauberk', 'frost_talisman'],
  };
  for (const region of Object.keys(REGIONS)) {
    for (let n = 0; n < 3; n++) {
      const spot = placeLandmark('chest', region, 900);
      if (!spot) continue;
      clearSpot(spot.tx, spot.ty, 1);
      carveSpur(spot.road, spot);
      const id = `chest_${region}_${n}`;
      const tier = REGIONS[region].tier;
      const loot = {
        coins: Math.round(25 + tier * 14 + treasureRng.float(0, 1) * 35),
        gear: n === 0 || treasureRng.chance(0.45) ? treasureRng.pick(CHEST_GEAR[region]) : null,
        potion: treasureRng.chance(0.35) ? 1 : 0,
      };
      world.chests.push({ id, kind: 'chest', name: 'Hidden Chest', tx: spot.tx, ty: spot.ty, x: spot.tx * TILE + 8, y: spot.ty * TILE + 8, loot });
    }
  }

  // 10. Compile the walk grid ------------------------------------------------
  const blocked = world.blocked;
  for (let i = 0; i < w * h; i++) {
    blocked[i] = TERRAIN_BLOCK_FOOT.has(terrain[i]) || DECO_SOLID.has(deco[i]) ? 1 : 0;
  }
  for (const b of world.buildings) {
    for (let yy = b.by; yy < b.by + b.h; yy++) for (let xx = b.bx; xx < b.bx + b.w; xx++) {
      if (inb(xx, yy)) blocked[idx(xx, yy)] = 1;
    }
  }
  for (const b of world.beacons) blocked[idx(b.tx, b.ty)] = 1;
  for (const b of world.boards) blocked[idx(b.tx, b.ty)] = 1;
  for (const s of world.signs) blocked[idx(s.tx, s.ty)] = 1;
  for (const s of world.springs) blocked[idx(s.tx, s.ty)] = 1;
  for (const r of world.ruins) blocked[idx(r.tx, r.ty)] = 1;
  for (const c of world.chests) blocked[idx(c.tx, c.ty)] = 1;
  // Docks and portals must always stay walkable.
  for (const d of world.docks) blocked[idx(d.tx, d.ty)] = 0;
  for (let i = 0; i < w * h; i++) if (terrain[i] === TERRAIN.DOCK) blocked[i] = 0;

  // Placement metadata around points of interest (used by rendering for props and by labels).
  world.regionAt = regionAt;
  world.roadTiles = roadTiles;
  world.roadByRegion = roadByRegion;
  return world;
}

const RUIN_LORE = {
  vale: '“Here stood the first hearth of Emberfall. The flame was shared, and the Hollow could not take it.”',
  mistwood: '“The roots remember a king who asked the forest to kneel. The forest is still laughing.”',
  frostpeak: '“Cold is only time made visible. Wait long enough and even crowns crack.”',
  coast: '“The sea keeps what is given and returns what is owed. Leave an offering of light.”',
  marsh: '“Lanterns are promises. Some promises were never meant to be kept.”',
  dunes: '“A crown of glass, a throne of sand. The desert took them both without a sound.”',
  cliffs: '“The wind writes every name in stone, then spends a century erasing it.”',
};

// ---- runtime world helpers -------------------------------------------------

export function tileAt(world, px, py) {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return { tx, ty, i: -1, inb: false };
  return { tx, ty, i: ty * world.w + tx, inb: true };
}

export function canWalkFoot(world, px, py, radius = 4.5) {
  const offsets = [[0, 0], [-radius, -radius * 0.7], [radius, -radius * 0.7], [-radius, radius * 0.7], [radius, radius * 0.7], [0, radius * 0.8]];
  for (const [ox, oy] of offsets) {
    const t = tileAt(world, px + ox, py + oy);
    if (!t.inb || world.blocked[t.i]) return false;
  }
  return true;
}

export function canSail(world, px, py, radius = 5) {
  const offsets = [[0, 0], [-radius, -radius * 0.6], [radius, -radius * 0.6], [-radius, radius * 0.6], [radius, radius * 0.6]];
  for (const [ox, oy] of offsets) {
    const t = tileAt(world, px + ox, py + oy);
    if (!t.inb || !TERRAIN_BOAT_OK.has(world.terrain[t.i])) return false;
  }
  return true;
}

export function terrainAtPx(world, px, py) {
  const t = tileAt(world, px, py);
  return t.inb ? world.terrain[t.i] : TERRAIN.DEEP;
}

export function regionNameAtPx(world, px, py) {
  const t = tileAt(world, px, py);
  return REGION_NAMES[regionAt(t.tx, t.ty)] || 'Unknown Lands';
}

export const REGION_NAMES = Object.fromEntries(Object.values(REGIONS).map((r) => [r.id, r.name]));
