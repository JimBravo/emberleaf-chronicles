// All visuals are drawn procedurally in a 480x270 pixel canvas and upscaled with nearest-neighbor.
// The look is original 16-bit fantasy pixel art inspired by classic top-down adventures.

import {
  TILE, TERRAIN, DECO, REGIONS, TOWNS, BEACONS, DUNGEONS, BOSS_LOOK, ENEMIES, BUILDING_LAYOUT,
} from '../data/worlddata.js';
import { SKIN_TONES, HAIR_COLORS, GEAR, RARITY } from '../data/items.js';
import { hash2 } from '../core/rng.js';
import { TAU, formatPlaytime } from '../core/utils.js';
import { ROOM_W, ROOM_H, THEMES } from './dungeon.js';

export const VIEW_W = 480;
export const VIEW_H = 270;

const r = (ctx, x, y, w, h, c) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

function shade(hex, amt) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return hex;
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const f = (v) => clamp(Math.round(v + amt)).toString(16).padStart(2, '0');
  return `#${f(parseInt(m[1], 16))}${f(parseInt(m[2], 16))}${f(parseInt(m[3], 16))}`;
}

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

export function drawTerrainTile(ctx, t, x, y, tx, ty, time, world = null) {
  switch (t) {
    case TERRAIN.DEEP: {
      r(ctx, x, y, 16, 16, '#174c73');
      const h = hash2(tx, ty, 3);
      if (h > 0.6) r(ctx, x + 3 + ((tx * 5 + ty) % 7), y + ((tx + ty * 3) % 12) + 2, 5, 1, '#1f5c8a');
      const wave = Math.floor((time * 0.8 + (tx + ty) * 0.7) % 6);
      if (h > 0.35) r(ctx, x + 2 + wave, y + 11 - wave, 6, 1, '#2a6c9a');
      break;
    }
    case TERRAIN.WATER: {
      r(ctx, x, y, 16, 16, '#2b83aa');
      const h = hash2(tx, ty, 5);
      r(ctx, x + ((tx * 7 + ty * 3) % 9) + 2, y + 4 + (waveShift(tx, ty, time) % 8), 5, 1, '#56a9c8');
      r(ctx, x + 3 + (waveShift(ty, tx, time * 1.3) % 7), y + 11, 4, 1, '#3d97ba');
      if (h > 0.72) r(ctx, x + ((tx * 3) % 10) + 2, y + 7, 3, 1, '#a6dceb');
      // Foam where water meets land.
      if (world) {
        const w = world.w;
        const i = ty * w + tx;
        const adj = (ox, oy) => {
          const nx = tx + ox, ny = ty + oy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= world.h) return false;
          const nt = world.terrain[ny * w + nx];
          return nt !== TERRAIN.WATER && nt !== TERRAIN.DEEP && nt !== TERRAIN.DOCK && nt !== TERRAIN.BRIDGE;
        };
        if (adj(0, -1)) r(ctx, x, y, 16, 2, '#bfe8f0');
        if (adj(0, 1)) r(ctx, x, y + 14, 16, 2, '#bfe8f0');
        if (adj(-1, 0)) r(ctx, x, y, 2, 16, '#bfe8f0');
        if (adj(1, 0)) r(ctx, x + 14, y, 2, 16, '#bfe8f0');
      }
      break;
    }
    case TERRAIN.SAND: {
      r(ctx, x, y, 16, 16, '#d9c17e');
      const h = hash2(tx, ty, 7);
      if (h > 0.45) r(ctx, x + 2 + ((tx * 5) % 9), y + 3 + ((ty * 7) % 9), 4, 1, '#c6ab68');
      if (h < 0.2) r(ctx, x + 8, y + 9, 2, 2, '#ecdb9f');
      break;
    }
    case TERRAIN.GRASS: {
      const h = hash2(tx, ty, 11);
      r(ctx, x, y, 16, 16, (tx + ty) % 2 ? '#4f9b46' : '#519e48');
      if (h > 0.35) {
        const gx = x + 2 + Math.floor(h * 9) % 9;
        const gy = y + 3 + Math.floor(h * 53) % 9;
        r(ctx, gx, gy, 1, 3, '#3f853a');
        r(ctx, gx + 2, gy + 1, 1, 2, '#3f853a');
      }
      if (h < 0.1) r(ctx, x + 11, y + 11, 2, 2, '#77b85b');
      break;
    }
    case TERRAIN.FOREST: {
      const h = hash2(tx, ty, 13);
      r(ctx, x, y, 16, 16, (tx + ty) % 2 ? '#356c3f' : '#3a7343');
      if (h > 0.4) r(ctx, x + 2 + ((tx * 9 + ty) % 9), y + 3 + ((ty * 5) % 8), 4, 2, '#2c5c37');
      if (h < 0.22) r(ctx, x + 10, y + 11, 2, 1, '#5b9250');
      break;
    }
    case TERRAIN.HILL: {
      r(ctx, x, y, 16, 16, '#7d8a55');
      const h = hash2(tx, ty, 17);
      if (h > 0.3) r(ctx, x + 1, y + 5 + ((tx * 3) % 5), 10, 2, '#6c7949');
      if (h < 0.25) r(ctx, x + 9, y + 11, 4, 1, '#98a468');
      break;
    }
    case TERRAIN.ROCK: {
      const h = hash2(tx, ty, 19);
      r(ctx, x, y, 16, 16, '#6c6b74');
      r(ctx, x, y, 16, 3, '#898892');
      r(ctx, x + 2 + ((h * 10) | 0), y + 6, 7, 2, '#56565f');
      if (h > 0.5) r(ctx, x + 4, y + 11, 5, 2, '#7c7b85');
      r(ctx, x, y + 14, 16, 2, '#55545d');
      break;
    }
    case TERRAIN.SNOW: {
      const h = hash2(tx, ty, 23);
      r(ctx, x, y, 16, 16, '#dfeaf0');
      if (h > 0.4) r(ctx, x + 2 + ((tx * 7) % 9), y + 4 + ((ty * 3) % 8), 5, 2, '#c6d9e4');
      if (h < 0.22) r(ctx, x + 3, y + 10, 2, 2, '#f8fdff');
      break;
    }
    case TERRAIN.ICE: {
      r(ctx, x, y, 16, 16, '#a2d6e9');
      const h = hash2(tx, ty, 29);
      r(ctx, x + 2 + ((h * 8) | 0), y + 3, 6, 1, '#c9eef8');
      r(ctx, x + 5, y + 9, 4, 1, '#7bbdd5');
      if (h > 0.6) r(ctx, x + 11, y + 12, 2, 2, '#e1f8ff');
      break;
    }
    case TERRAIN.SWAMP: {
      const h = hash2(tx, ty, 31);
      r(ctx, x, y, 16, 16, '#4d643f');
      if (h > 0.35) r(ctx, x + 1 + ((tx * 5) % 8), y + 4 + ((ty * 5) % 7), 7, 4, '#3b5239');
      if (h < 0.25) r(ctx, x + 10, y + 10, 2, 2, '#6f8952');
      break;
    }
    case TERRAIN.DESERT: {
      const h = hash2(tx, ty, 37);
      r(ctx, x, y, 16, 16, '#d59e55');
      if (h > 0.3) r(ctx, x + 1, y + 6 + ((tx * 5) % 5), 11, 1, '#bd8848');
      if (h < 0.3) r(ctx, x + 4, y + 12, 6, 1, '#e7b970');
      break;
    }
    case TERRAIN.PATH: {
      r(ctx, x, y, 16, 16, '#c3ab82');
      r(ctx, x, y, 16, 1, '#b19972');
      r(ctx, x, y, 1, 16, '#b19972');
      const h = hash2(tx, ty, 41);
      if (h > 0.55) r(ctx, x + 3 + ((tx * 7) % 7), y + 5 + ((ty * 3) % 7), 5, 3, '#b39c75');
      if (h < 0.3) r(ctx, x + 10, y + 11, 2, 2, '#d8c6a2');
      if (h > 0.84) r(ctx, x + 6, y + 3, 1, 1, '#8f7a59');
      break;
    }
    case TERRAIN.BRIDGE: {
      r(ctx, x, y, 16, 16, '#8f603d');
      r(ctx, x, y, 16, 2, '#b58356');
      r(ctx, x, y + 14, 16, 2, '#5e3f2a');
      for (let k = 2; k < 16; k += 4) r(ctx, x + k, y + 2, 1, 12, '#6f4a2f');
      if (tx % 2 === 0) r(ctx, x + 3, y + 7, 1, 1, '#d8b483');
      break;
    }
    case TERRAIN.DOCK: {
      r(ctx, x, y, 16, 16, '#a6774e');
      for (let k = 0; k < 16; k += 5) r(ctx, x, y + k, 16, 1, '#7f5739');
      r(ctx, x + ((tx * 5) % 12) + 2, y + 2, 1, 1, '#d8b483');
      break;
    }
    case TERRAIN.FLOWERS: {
      const h = hash2(tx, ty, 43);
      r(ctx, x, y, 16, 16, (tx + ty) % 2 ? '#55a04a' : '#519b47');
      if (h > 0.25) {
        const cols = ['#fff2c2', '#ffd36b', '#ff9fb8', '#d9c8ff'];
        const c = cols[Math.floor(h * 10) % cols.length];
        const fx = x + 2 + ((tx * 3 + ty) % 9);
        const fy = y + 3 + ((ty * 7 + tx) % 8);
        r(ctx, fx, fy, 2, 2, c);
        r(ctx, fx - 1, fy + 2, 4, 1, '#3f853a');
        r(ctx, fx + 6, fy + 5, 2, 2, cols[(Math.floor(h * 10) + 1) % cols.length]);
      }
      break;
    }
    case TERRAIN.ASH:
    default: {
      r(ctx, x, y, 16, 16, '#4c4347');
      const h = hash2(tx, ty, 47);
      if (h > 0.5) r(ctx, x + 3 + ((tx * 7) % 8), y + 4 + ((ty * 3) % 8), 4, 2, '#3d3539');
      if (h < 0.2) r(ctx, x + 10, y + 9, 2, 2, '#b85a36');
      break;
    }
  }
}

function waveShift(a, b, time) {
  return Math.abs(Math.floor(time * 1.7 + a * 0.9 + b * 1.3)) % 9;
}

function drawDeco(ctx, d, x, y, tx, ty, time) {
  switch (d) {
    case DECO.TREE: {
      const sway = Math.round(Math.sin(time * 1.4 + tx * 0.7 + ty) * 1);
      r(ctx, x + 3, y + 12, 12, 4, 'rgba(0,0,0,0.22)');
      r(ctx, x + 6, y + 8, 4, 8, '#6b472b');
      r(ctx, x + 6, y + 8, 1, 8, '#805837');
      r(ctx, x + 1 + sway, y - 4, 14, 13, '#1f4e2d');
      r(ctx, x + 3 + sway, y - 7, 10, 17, '#2b6a3b');
      r(ctx, x + 5 + sway, y - 8, 8, 6, '#3b8449');
      r(ctx, x + 2 + sway, y - 1, 5, 4, '#357a42');
      r(ctx, x + 9 + sway, y + 2, 4, 3, '#245a34');
      r(ctx, x + 5 + sway, y - 6, 2, 2, '#66a75a');
      break;
    }
    case DECO.PINE: {
      const sway = Math.round(Math.sin(time * 1.2 + tx) * 0.6);
      r(ctx, x + 4, y + 12, 10, 4, 'rgba(0,0,0,0.2)');
      r(ctx, x + 6, y + 10, 4, 6, '#5c4533');
      r(ctx, x + 3 + sway, y - 6, 10, 7, '#2c5d55');
      r(ctx, x + 1 + sway, y, 14, 6, '#356e63');
      r(ctx, x + 2 + sway, y + 5, 12, 5, '#2c5d55');
      r(ctx, x + 5 + sway, y - 7, 4, 3, '#5a9888');
      r(ctx, x + 3 + sway, y - 1, 4, 2, '#e8f4f4');
      r(ctx, x + 8 + sway, y + 5, 4, 2, '#d4e9ec');
      break;
    }
    case DECO.ROCK: {
      r(ctx, x + 3, y + 12, 10, 3, 'rgba(0,0,0,0.2)');
      r(ctx, x + 4, y + 6, 9, 8, '#6d6e77');
      r(ctx, x + 5, y + 4, 6, 3, '#91929c');
      r(ctx, x + 8, y + 9, 4, 3, '#565761');
      r(ctx, x + 4, y + 13, 9, 2, '#555660');
      break;
    }
    case DECO.FLOWER: {
      const cols = ['#fff2c2', '#ffd36b', '#ff9fb8', '#d9c8ff'];
      const c = cols[(tx + ty) % cols.length];
      r(ctx, x + 6, y + 8, 1, 4, '#3b7d38');
      r(ctx, x + 5, y + 6, 3, 3, c);
      r(ctx, x + 6, y + 7, 1, 1, '#e2a53a');
      r(ctx, x + 10, y + 10, 1, 3, '#3b7d38');
      r(ctx, x + 9, y + 9, 3, 2, cols[(tx + 1) % cols.length]);
      break;
    }
    case DECO.BUSH: {
      r(ctx, x + 3, y + 11, 10, 3, 'rgba(0,0,0,0.18)');
      r(ctx, x + 3, y + 6, 10, 8, '#2e6b3c');
      r(ctx, x + 4, y + 4, 7, 4, '#42864d');
      r(ctx, x + 5, y + 7, 3, 2, '#5b9d60');
      if ((tx + ty) % 3 === 0) { r(ctx, x + 8, y + 9, 2, 2, '#d75d6a'); r(ctx, x + 5, y + 6, 2, 2, '#d75d6a'); }
      break;
    }
    case DECO.CACTUS: {
      r(ctx, x + 4, y + 13, 9, 3, 'rgba(0,0,0,0.18)');
      r(ctx, x + 7, y + 2, 4, 12, '#3f7b50');
      r(ctx, x + 4, y + 6, 3, 3, '#3f7b50');
      r(ctx, x + 4, y + 4, 2, 5, '#4a8a5a');
      r(ctx, x + 11, y + 8, 2, 4, '#4a8a5a');
      r(ctx, x + 10, y + 10, 3, 2, '#3f7b50');
      r(ctx, x + 8, y + 4, 1, 3, '#7ab884');
      break;
    }
    case DECO.REED: {
      for (let k = 0; k < 4; k++) {
        const h = 7 + ((tx + ty + k * 3) % 5);
        r(ctx, x + 3 + k * 3, y + 15 - h, 1, h, k % 2 ? '#7b8e4e' : '#97a85a');
        r(ctx, x + 3 + k * 3, y + 14 - h, 2, 3, '#6a5a36');
      }
      break;
    }
    case DECO.DEADTREE: {
      r(ctx, x + 7, y + 3, 3, 12, '#5a4a3e');
      r(ctx, x + 3, y + 5, 5, 2, '#5a4a3e');
      r(ctx, x + 9, y + 8, 5, 2, '#5a4a3e');
      r(ctx, x + 4, y + 3, 2, 3, '#6b594a');
      r(ctx, x + 10, y + 6, 2, 3, '#5a4a3e');
      r(ctx, x + 5, y + 14, 7, 2, 'rgba(0,0,0,0.2)');
      break;
    }
    case DECO.CRYSTAL: {
      const glint = 0.7 + 0.3 * Math.sin(time * 2 + tx);
      ctx.globalAlpha = glint;
      r(ctx, x + 6, y + 4, 4, 11, '#7bd3ec');
      r(ctx, x + 4, y + 8, 3, 7, '#a7e5f6');
      r(ctx, x + 10, y + 9, 2, 6, '#57aeca');
      ctx.globalAlpha = 1;
      r(ctx, x + 7, y + 5, 1, 4, '#e6faff');
      break;
    }
    case DECO.MUSHROOM: {
      r(ctx, x + 7, y + 10, 2, 4, '#d8cfb6');
      r(ctx, x + 5, y + 7, 6, 4, '#b44d55');
      r(ctx, x + 6, y + 6, 4, 2, '#d06a6f');
      r(ctx, x + 6, y + 8, 1, 1, '#ffe7d0');
      r(ctx, x + 9, y + 9, 1, 1, '#ffe7d0');
      break;
    }
    case DECO.LILY: {
      r(ctx, x + 4, y + 6, 7, 4, '#4d9a63');
      r(ctx, x + 6, y + 5, 3, 1, '#63b077');
      r(ctx, x + 10, y + 7, 2, 1, '#2b83aa');
      if ((tx + ty) % 3 === 0) r(ctx, x + 6, y + 5, 2, 2, '#ffd8e8');
      break;
    }
    case DECO.SEASHELL: {
      r(ctx, x + 6, y + 9, 5, 4, '#f1d8c4');
      r(ctx, x + 7, y + 8, 3, 1, '#fff0e2');
      r(ctx, x + 7, y + 11, 1, 1, '#c28f7a');
      r(ctx, x + 9, y + 11, 1, 1, '#c28f7a');
      break;
    }
    case DECO.STUMP: {
      r(ctx, x + 5, y + 8, 7, 6, '#6b4a30');
      r(ctx, x + 5, y + 7, 7, 2, '#9b7650');
      r(ctx, x + 7, y + 8, 3, 1, '#7a5b3c');
      break;
    }
    default:
      break;
  }
}

function drawBuilding(ctx, b, cam, time, inDungeonHour = null) {
  const x0 = b.bx * TILE - cam.x;
  const y0 = b.by * TILE - cam.y;
  const w = b.w * TILE;
  const h = b.h * TILE;
  if (x0 > VIEW_W + 30 || y0 > VIEW_H + 40 || x0 + w < -30 || y0 + h + 40 < -30) return;
  // Ground shadow.
  r(ctx, x0 - 4, y0 + h - 2, w + 8, 5, 'rgba(0,0,0,0.22)');
  // Wall.
  r(ctx, x0, y0 + 30, w, h - 30, b.wall);
  r(ctx, x0, y0 + 30, w, 2, shade(b.wall, 22));
  r(ctx, x0, y0 + h - 2, w, 2, shade(b.wall, -42));
  // Timber framing.
  r(ctx, x0, y0 + 30, 3, h - 30, '#5a3c2b');
  r(ctx, x0 + w - 3, y0 + 30, 3, h - 30, '#5a3c2b');
  r(ctx, x0, y0 + 50, w, 2, '#6d4a33');
  for (let k = 1; k < 4; k++) r(ctx, x0 + Math.round((w * k) / 4) - 1, y0 + 52, 2, 11, 'rgba(90,60,43,0.45)');
  // Masonry marks.
  for (let k = 0; k < 5; k++) {
    const hx = hash2(b.bx + k, b.by, 91);
    r(ctx, x0 + 8 + ((hx * (w - 22)) | 0), y0 + 38 + (k % 3) * 7, 5, 1, shade(b.wall, -16));
  }
  // Roof: trapezoid, tile-edged.
  const roofTop = y0 - 12;
  const roofH = 44;
  const cx = x0 + w / 2;
  for (let j = 0; j < roofH; j++) {
    const half = w * 0.25 + (w * 0.31) * (j / roofH);
    const c = j < 3 ? shade(b.roof, 32) : (Math.floor(j / 6) % 2 === 0 ? b.roof : shade(b.roof, -14));
    r(ctx, cx - half, roofTop + j, half * 2, 1, c);
    if (j % 6 === 5) r(ctx, cx - half, roofTop + j, half * 2, 1, shade(b.roof, -38));
  }
  r(ctx, cx - w * 0.25, roofTop, w * 0.5, 2, shade(b.roof, 46));
  r(ctx, x0 - 4, roofTop + roofH - 2, w + 8, 3, shade(b.roof, -34));
  // Roof shingle notches.
  for (let row = 7; row < roofH - 2; row += 6) {
    const half = w * 0.25 + (w * 0.31) * (row / roofH);
    for (let sx = -half + 4 + ((row / 6) % 2) * 5; sx < half - 3; sx += 10) {
      r(ctx, cx + sx, roofTop + row, 1, 2, shade(b.roof, -28));
    }
  }
  // Door.
  const doorX = b.doorTx * TILE - cam.x;
  const doorTop = y0 + 42;
  r(ctx, doorX - 2, doorTop - 2, 20, h - 40, '#3a271d');
  r(ctx, doorX + 1, doorTop, 14, 22, '#7b4f30');
  r(ctx, doorX + 2, doorTop + 1, 12, 21, '#5e3a23');
  r(ctx, doorX + 7, doorTop + 1, 1, 21, '#4b2d1b');
  r(ctx, doorX + 10, doorTop + 11, 2, 2, '#f0c85a');
  r(ctx, doorX - 3, h + y0 - 1, 22, 3, '#8a8172');
  // Windows.
  for (const wx of [x0 + 10, x0 + w - 22]) {
    r(ctx, wx - 2, y0 + 39, 14, 13, '#4a3325');
    const glow = inDungeonHour === null ? '#ffdf8a' : '#f6c96a';
    r(ctx, wx, y0 + 41, 10, 9, glow);
    r(ctx, wx + 4, y0 + 41, 2, 9, '#5a3c2b');
    r(ctx, wx, y0 + 45, 10, 2, '#5a3c2b');
    r(ctx, wx, y0 + 41, 10, 2, '#fff0b8');
  }
  // Sign plate and icon.
  r(ctx, cx - 10, y0 + 32, 20, 14, '#3d2a1d');
  r(ctx, cx - 8, y0 + 34, 16, 10, b.accent);
  ctx.fillStyle = '#2b1c13';
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.icon, cx, y0 + 40);
  // Type details.
  if (b.type === 'smith') {
    r(ctx, x0 + w - 15, roofTop - 14, 8, 16, '#6a6561');
    r(ctx, x0 + w - 17, roofTop - 16, 12, 3, '#898480');
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.5 + k * 0.33) % 1;
      ctx.globalAlpha = (1 - t) * 0.6;
      r(ctx, x0 + w - 12 + Math.sin(t * 6 + k) * 3, roofTop - 18 - t * 16, 4, 4, '#d8d4cf');
      ctx.globalAlpha = 1;
    }
  } else if (b.type === 'inn') {
    const swing = Math.sin(time * 2) * 1.2;
    r(ctx, x0 + 7, y0 + 31, 1, 7, '#3d2a1d');
    r(ctx, x0 + 5 + swing, y0 + 37, 5, 6, '#ffd36b');
    r(ctx, x0 + 6 + swing, y0 + 38, 3, 3, '#fff3c0');
  } else if (b.type === 'tailor' || b.type === 'curio') {
    const cols = b.type === 'tailor' ? ['#d75d7a', '#f4e0c8'] : ['#4bb3a5', '#f4e0c8'];
    for (let k = 0; k < 14; k++) r(ctx, x0 + 2 + k * 5.6, y0 + 31, 6, 5, cols[k % 2]);
    r(ctx, x0 + 1, y0 + 36, w - 2, 1, '#3d2a1d');
  } else if (b.type === 'elder') {
    r(ctx, x0 + 6, y0 + 34, 3, h - 36, shade(b.wall, 20));
    r(ctx, x0 + w - 9, y0 + 34, 3, h - 36, shade(b.wall, 20));
    r(ctx, x0 + 4, y0 + 33, 7, 3, shade(b.wall, 34));
    r(ctx, x0 + w - 11, y0 + 33, 7, 3, shade(b.wall, 34));
  } else if (b.type === 'outfitter') {
    r(ctx, x0 + w - 19, y0 + 36, 6, 13, '#8b5d3b');
    r(ctx, x0 + w - 17, y0 + 38, 2, 9, '#c99a63');
  }
}

// ---------------------------------------------------------------------------
// Hero and NPC sprites
// ---------------------------------------------------------------------------

function hairColor(look) {
  return HAIR_COLORS[(look.hairColor ?? 0) % HAIR_COLORS.length]?.color || '#6b3e26';
}
function skinColor(look) {
  return SKIN_TONES[(look.skin ?? 1) % SKIN_TONES.length]?.color || '#e8b58f';
}

function drawHeadGear(ctx, look, dir) {
  const id = look.headId;
  if (!id) return;
  const c = look.headColor || GEAR[id]?.color || '#999';
  const dark = shade(c, -42);
  const light = shade(c, 34);
  const metal = ['iron_helm', 'gale_helm', 'ember_crown', 'hollow_circlet'].includes(id);
  if (metal) {
    // Dome helmet with rim and highlight.
    r(ctx, -5, -23, 10, 6, c);
    r(ctx, -4, -24, 8, 2, light);
    r(ctx, -5, -18, 10, 2, dark);
    r(ctx, -3, -23, 2, 3, light);
    if (id === 'ember_crown' || id === 'hollow_circlet') {
      const crownC = id === 'ember_crown' ? '#ffd36b' : '#e6c8ff';
      r(ctx, -5, -25, 2, 3, crownC);
      r(ctx, -1, -26, 2, 4, crownC);
      r(ctx, 3, -25, 2, 3, crownC);
    } else {
      r(ctx, -1, -23, 2, 8, light);
    }
  } else {
    // Hoods, caps, wraps and visors.
    const hooded = ['scout_hood', 'tide_hood', 'frostweave_hood', 'shadow_hood'].includes(id);
    if (hooded) {
      r(ctx, -6, -24, 12, 9, c);
      r(ctx, -6, -17, 3, 6, c);
      r(ctx, 3, -17, 3, 6, c);
      r(ctx, -4, -25, 7, 2, light);
      if (dir !== 'up') r(ctx, -5, -18, 10, 2, dark);
      r(ctx, -3, -17, 1, 4, dark);
    } else {
      r(ctx, -5, -24, 10, 5, c);
      r(ctx, -4, -25, 8, 2, light);
      r(ctx, -6, -20, 12, 2, dark);
      if (id === 'ranger_cap') { r(ctx, 2, -24, 4, 2, light); r(ctx, 3, -26, 1, 3, '#f0d36a'); }
      if (id === 'sun_visor' || id === 'dune_wrap') { r(ctx, -7, -20, 14, 2, c); r(ctx, -7, -20, 13, 1, light); }
      if (id === 'moss_cap') { r(ctx, -1, -27, 2, 3, '#7aa35a'); r(ctx, 1, -26, 2, 2, '#9cc47a'); }
    }
  }
}

function paintHero(ctx, look, dir, frame, opts = {}) {
  const skin = skinColor(look);
  const hair = hairColor(look);
  const hairD = shade(hair, -32);
  const hairL = shade(hair, 26);
  const tunic = look.tunicColor || '#3f9b4a';
  const tunicD = shade(tunic, -35);
  const tunicL = shade(tunic, 28);
  const boot = '#4a3424';
  const belt = '#d8aa45';
  const g = look.gender || 'hero';
  const moving = frame === 1 || frame === 2;
  const legPhase = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  const bob = opts.bob || 0;
  const atk = opts.attack === 'up' ? -1 : opts.attack === 'down' ? 1 : 0;
  const style = (look.hairStyle ?? 0) % 6;

  // Soft shadow.
  ctx.globalAlpha = 0.28;
  r(ctx, -7, -2, 14, 4, '#000000');
  ctx.globalAlpha = 1;

  // Legs / boots (skip below the waist when sitting in a boat).
  if (!opts.boat) {
    if (dir === 'left' || dir === 'right') {
      const shift = moving ? legPhase * 2 : 0;
      r(ctx, -3 - shift, -7, 4, 5, tunicD);
      r(ctx, -3 - shift, -3, 4, 3, boot);
      r(ctx, 1 + shift, -7, 4, 5, tunicD);
      r(ctx, 1 + shift, -3, 4, 3, boot);
    } else {
      const liftL = moving && legPhase < 0 ? 1 : 0;
      const liftR = moving && legPhase > 0 ? 1 : 0;
      r(ctx, -4, -7 - liftL, 3, 5, tunicD);
      r(ctx, 1, -7 - liftR, 3, 5, tunicD);
      r(ctx, -4, -3 - liftL, 3, 3, boot);
      r(ctx, 1, -3 - liftR, 3, 3, boot);
    }
  }

  // Torso tunic.
  const shoulder = g === 'hero' ? 6 : 5;
  r(ctx, -shoulder, -16 + bob, shoulder * 2, 10, tunic);
  if (g === 'heroine') {
    // Flared tunic hem.
    r(ctx, -6, -8 + bob, 12, 3, tunic);
    r(ctx, -5, -12 + bob, 2, 4, tunicL);
    r(ctx, 4, -12 + bob, 2, 4, tunicD);
  } else if (g === 'neutral') {
    r(ctx, -5, -8 + bob, 10, 3, tunicD);
  } else {
    r(ctx, -5, -8 + bob, 10, 2, tunicD);
  }
  r(ctx, -shoulder, -10 + bob, shoulder * 2, 2, belt);
  r(ctx, -1, -10 + bob, 3, 2, '#ffe08a');
  r(ctx, -shoulder + 1, -15 + bob, 2, 5, tunicL);
  r(ctx, shoulder - 3, -14 + bob, 2, 4, tunicD);
  if (atk === 1) r(ctx, -2, -14 + bob, 4, 2, tunicL);

  // Arms.
  const armSkin = skin;
  const armSleeve = tunicD;
  if (dir === 'left') {
    r(ctx, -7, -14 + bob, 3, 5, armSleeve);
    r(ctx, -8, -10 + bob, 3, 2, armSkin);
    if (opts.attack) { r(ctx, -10, -12 + bob, 4, 3, armSkin); }
  } else if (dir === 'right') {
    r(ctx, 4, -14 + bob, 3, 5, armSleeve);
    r(ctx, 5, -10 + bob, 3, 2, armSkin);
    if (opts.attack) { r(ctx, 6, -12 + bob, 4, 3, armSkin); }
  } else {
    r(ctx, -shoulder - 2, -15 + bob, 2, 5, armSleeve);
    r(ctx, shoulder, -15 + bob, 2, 5, armSleeve);
    r(ctx, -shoulder - 2, -11 + bob, 2, 2, armSkin);
    r(ctx, shoulder, -11 + bob, 2, 2, armSkin);
    if (atk === 1) { r(ctx, shoulder + 1, -12 + bob, 3, 3, armSkin); }
  }

  // Head.
  const hy = -23 + bob;
  if (dir === 'left' || dir === 'right') {
    r(ctx, -4, hy, 8, 8, skin);
    r(ctx, dir === 'right' ? 2 : -4, hy + 4, 2, 2, skin);
    // Eye.
    const ex = dir === 'right' ? 1 : -3;
    r(ctx, ex, hy + 3, 2, 2, '#231a24');
    if (g === 'heroine') r(ctx, ex - (dir === 'right' ? 1 : 0), hy + 2, 3, 1, '#231a24');
    // Hair back and top.
    r(ctx, dir === 'right' ? -5 : -3, hy - 1, 8, 4, hair);
    r(ctx, dir === 'right' ? -5 : -4, hy + 1, 4, 7, hair);
    r(ctx, dir === 'right' ? -2 : 2, hy - 1, 3, 2, hairL);
    if (style === 1) r(ctx, dir === 'right' ? -2 : -4, hy, 6, 2, hairL);
    if (style === 2) r(ctx, dir === 'right' ? -6 : 2, hy + 4, 4, 7, hair);
    if (style === 3) { r(ctx, dir === 'right' ? -7 : 5, hy + 5, 2, 6, hair); r(ctx, dir === 'right' ? -7 : 5, hy + 9, 2, 1, belt); }
    if (style === 4) { r(ctx, -3, hy - 2, 2, 2, hair); r(ctx, 1, hy - 3, 2, 3, hair); }
    if (style === 5) r(ctx, -2, hy - 4, 4, 3, hair);
  } else if (dir === 'up') {
    r(ctx, -4, hy, 8, 8, skin);
    r(ctx, -4, hy - 1, 8, 6, hair);
    r(ctx, -3, hy + 3, 7, 4, hairD);
    r(ctx, -4, hy, 3, 3, hairL);
    if (style === 2) { r(ctx, -4, hy + 5, 8, 6, hair); r(ctx, -3, hy + 9, 2, 2, hairD); }
    if (style === 3) { r(ctx, 4, hy + 6, 2, 6, hair); r(ctx, 4, hy + 10, 2, 1, belt); }
    if (style === 4) { r(ctx, -3, hy - 2, 2, 2, hair); r(ctx, 1, hy - 3, 2, 3, hair); }
    if (style === 5) r(ctx, -2, hy - 4, 4, 3, hair);
  } else {
    r(ctx, -4, hy, 8, 8, skin);
    // Hair cap and style-specific fringe.
    r(ctx, -5, hy - 1, 10, 4, hair);
    r(ctx, -5, hy + 1, 2, 4, hair);
    r(ctx, 3, hy + 1, 2, 4, hair);
    r(ctx, -3, hy, 5, 2, hairL);
    if (style === 0) { r(ctx, -4, hy + 1, 2, 3, hair); r(ctx, 2, hy + 2, 2, 2, hairD); r(ctx, -1, hy + 1, 3, 1, hairD); }
    if (style === 1) { r(ctx, -4, hy, 6, 3, hair); r(ctx, 2, hy + 1, 3, 5, hair); r(ctx, -2, hy, 3, 2, hairL); }
    if (style === 2) { r(ctx, -6, hy + 2, 3, 10, hair); r(ctx, 4, hy + 2, 3, 10, hair); r(ctx, -5, hy + 9, 2, 3, hairD); r(ctx, 4, hy + 9, 2, 3, hairD); }
    if (style === 3) { r(ctx, -2, hy + 1, 5, 2, hair); r(ctx, 4, hy + 3, 2, 7, hair); r(ctx, 4, hy + 9, 2, 2, belt); }
    if (style === 4) { r(ctx, -4, hy - 2, 2, 3, hair); r(ctx, 0, hy - 3, 2, 3, hair); r(ctx, 3, hy - 2, 2, 3, hair); r(ctx, -2, hy + 1, 5, 2, hairD); }
    if (style === 5) { r(ctx, -2, hy - 4, 4, 3, hair); r(ctx, -3, hy - 2, 6, 2, hairL); r(ctx, -4, hy + 1, 2, 3, hairD); }
    // Face.
    r(ctx, -2, hy + 4, 1, 2, '#231a24');
    r(ctx, 2, hy + 4, 1, 2, '#231a24');
    if (g === 'heroine') { r(ctx, -3, hy + 3, 2, 1, '#231a24'); r(ctx, 2, hy + 3, 2, 1, '#231a24'); r(ctx, 0, hy + 6, 2, 1, shade(skin, -42)); }
    else r(ctx, -1, hy + 6, 2, 1, shade(skin, -34));
    r(ctx, -4, hy + 5, 1, 2, shade(skin, -24));
    r(ctx, 3, hy + 5, 1, 2, shade(skin, -24));
  }
  // Head gear is drawn over the hair.
  drawHeadGear(ctx, look, dir);

  // Charm pendant.
  if (look.charmId) {
    const cc = look.charmColor || '#ffd36b';
    if (dir !== 'up') {
      const px = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
      r(ctx, px - 1, -15 + bob, 2, 4, cc);
      r(ctx, px - 2, -12 + bob, 4, 3, shade(cc, -18));
      r(ctx, px - 1, -12 + bob, 1, 1, shade(cc, 50));
    } else {
      r(ctx, 0, -14 + bob, 2, 3, shade(cc, -15));
    }
  }
}

/**
 * Draw a hero at pixel (x, y) where (x, y) is the centre of the feet.
 * `dir` is 'down' | 'up' | 'left' | 'right'; `frame` is 0 (idle), 1 or 2 (step).
 */
export function drawHero(ctx, x, y, dir, frame, look, opts = {}) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (opts.scale && opts.scale !== 1) ctx.scale(opts.scale, opts.scale);
  if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  paintHero(ctx, look, dir, frame, opts);
  ctx.restore();
}

export function drawHeroPreview(canvas, look, dir = 'down', frame = 0) {
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, canvas.width, canvas.height);
  const s = Math.max(1, Math.floor(Math.min(canvas.width / 28, canvas.height / 36)));
  // A soft pedestal so the preview feels like a character-select screen.
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(canvas.width / 2, canvas.height - 10 * s / 1.6, 9 * s, 2.4 * s, 0, 0, TAU);
  c.fill();
  drawHero(c, canvas.width / 2, canvas.height - 7 * s, dir, frame, look, { scale: s });
}

export function drawNpc(ctx, npc, time) {
  const palettes = {
    villager: { tunic: '#8b6aa8', hair: '#5b3b2a', skin: 1 },
    fisher: { tunic: '#3d7fa0', hair: '#3b2b22', skin: 2 },
    child: { tunic: '#d9a441', hair: '#b56a31', skin: 1 },
    guard: { tunic: '#5e6f86', hair: '#3a2c22', skin: 3 },
    trader: { tunic: '#b54a3c', hair: '#2c2420', skin: 2 },
    sailor: { tunic: '#2f766f', hair: '#d6c6a8', skin: 4 },
    scholar: { tunic: '#5b4aa0', hair: '#8f8f9f', skin: 0 },
    herbalist: { tunic: '#5d8c4d', hair: '#7a4a2c', skin: 2 },
    elder: { tunic: '#76608f', hair: '#d7d7de', skin: 0 },
    harbor: { tunic: '#2c6f91', hair: '#c7c4bd', skin: 3, beard: true },
  };
  const p = palettes[npc.role] || palettes.villager;
  const bob = Math.round(Math.sin(time * 1.8 + (npc.phase || 0)) * 0.7);
  const dir = (npc.phase || 0) % 2 === 0 ? 'down' : 'left';
  const look = { gender: npc.role === 'guard' || npc.role === 'harbor' ? 'hero' : 'neutral', hairStyle: (npc.phase || 0) % 6, skin: p.skin, hairColor: 0, tunicColor: p.tunic };
  // We pass colors directly by finding or overriding via a small local clone.
  const hairHex = p.hair;
  ctx.save();
  ctx.translate(Math.round(npc.x), Math.round(npc.y));
  // Shadow.
  ctx.globalAlpha = 0.26;
  r(ctx, -7, -2, 14, 4, '#000000');
  ctx.globalAlpha = 1;
  const skin = SKIN_TONES[p.skin].color;
  const tunicD = shade(p.tunic, -34);
  const tunicL = shade(p.tunic, 28);
  // Simple townsfolk sprite at the same scale as the hero.
  r(ctx, -4, -7, 3, 5, '#4a3a30');
  r(ctx, 1, -7, 3, 5, '#4a3a30');
  r(ctx, -4, -3, 3, 3, '#33261c');
  r(ctx, 1, -3, 3, 3, '#33261c');
  r(ctx, -5, -16 + bob, 10, 10, p.tunic);
  r(ctx, -5, -9 + bob, 10, 2, '#c69a46');
  r(ctx, -4, -15 + bob, 2, 5, tunicL);
  r(ctx, 3, -14 + bob, 2, 4, tunicD);
  r(ctx, -7, -14 + bob, 2, 5, tunicD);
  r(ctx, 5, -14 + bob, 2, 5, tunicD);
  r(ctx, -7, -10 + bob, 2, 2, skin);
  r(ctx, 5, -10 + bob, 2, 2, skin);
  r(ctx, -4, -23 + bob, 8, 8, skin);
  r(ctx, -5, -24 + bob, 10, 4, hairHex);
  r(ctx, -5, -22 + bob, 2, 4, hairHex);
  if (dir === 'down') {
    r(ctx, -2, -19 + bob, 1, 2, '#231a24');
    r(ctx, 2, -19 + bob, 1, 2, '#231a24');
    if (p.beard) { r(ctx, -3, -17 + bob, 6, 3, hairHex); r(ctx, -1, -16 + bob, 2, 1, shade(skin, -30)); }
  } else {
    r(ctx, -3, -19 + bob, 1, 2, '#231a24');
  }
  r(ctx, -3, -24 + bob, 4, 1, shade(hairHex, 25));
  // A tiny role accent.
  if (npc.role === 'guard') { r(ctx, -5, -25 + bob, 10, 2, '#aab4c2'); r(ctx, -1, -27 + bob, 2, 2, '#d95f5f'); }
  if (npc.role === 'scholar') { r(ctx, -5, -25 + bob, 10, 2, '#3b315c'); r(ctx, 4, -18 + bob, 2, 4, '#f0e4b8'); }
  if (npc.role === 'fisher' || npc.role === 'sailor' || npc.role === 'harbor') { r(ctx, -5, -25 + bob, 10, 2, '#e6dcc5'); r(ctx, -6, -24 + bob, 3, 1, '#e6dcc5'); }
  if (npc.role === 'elder') { r(ctx, 4, -13 + bob, 1, 9, '#c99a5a'); r(ctx, 4, -14 + bob, 3, 2, '#f2d78b'); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Enemy sprites
// ---------------------------------------------------------------------------

function drawBoss(ctx, e, time, col, acc) {
  const t = time * 3;
  const kind = e.bossKind;
  const pulse = Math.sin(t) * 2;
  ctx.save();
  // Shadow.
  ctx.globalAlpha = 0.35;
  r(ctx, -16, -2, 32, 6, '#000000');
  ctx.globalAlpha = e.stun > 0 ? 0.75 : 1;
  if (kind === 'king') {
    // Floating robed Hollow King.
    const float = Math.sin(t * 0.9) * 3;
    r(ctx, -11, -29 + float, 22, 26, '#2a1b3e');
    r(ctx, -9, -30 + float, 18, 6, '#5a367e');
    r(ctx, -7, -34 + float, 14, 7, '#e8e0ea');
    r(ctx, -5, -31 + float, 3, 3, '#ff8a3d');
    r(ctx, 2, -31 + float, 3, 3, '#ff8a3d');
    r(ctx, -8, -40 + float, 16, 4, '#ffb347');
    r(ctx, -8, -43 + float, 3, 4, '#ffd36b');
    r(ctx, -2, -45 + float, 4, 6, '#ffd36b');
    r(ctx, 5, -43 + float, 3, 4, '#ffd36b');
    r(ctx, -12, -24 + float, 4, 12, '#4d2c6b');
    r(ctx, 8, -24 + float, 4, 12, '#4d2c6b');
    r(ctx, -14, -33 + float, 5, 4, '#e8e0ea');
    r(ctx, 9, -33 + float, 5, 4, '#e8e0ea');
    r(ctx, 0, -27 + float, 2, 14, '#c77dff');
  } else if (kind === 'octo') {
    r(ctx, -12, -20 + pulse * 0.4, 24, 16, col);
    r(ctx, -9, -25 + pulse * 0.4, 18, 7, shade(col, 20));
    r(ctx, -5, -15, 3, 4, '#fff2b0');
    r(ctx, 3, -15, 3, 4, '#fff2b0');
    r(ctx, -4, -14, 2, 2, '#1a1a1a');
    r(ctx, 4, -14, 2, 2, '#1a1a1a');
    for (let k = 0; k < 5; k++) {
      const tx = -12 + k * 5 + Math.sin(t + k) * 2;
      r(ctx, tx, -6, 4, 6, shade(col, -10 + (k % 2) * 18));
    }
    r(ctx, -8, -26, 16, 3, acc);
  } else if (kind === 'sylvan') {
    r(ctx, -9, -26, 18, 26, '#5b3e28');
    r(ctx, -13, -22, 5, 11, '#5b3e28');
    r(ctx, 8, -22, 5, 11, '#5b3e28');
    r(ctx, -16, -13, 4, 5, '#6f4d31');
    r(ctx, 12, -13, 4, 5, '#6f4d31');
    r(ctx, -14, -30, 28, 14, col);
    r(ctx, -10, -34, 20, 7, shade(col, 22));
    r(ctx, -5, -38, 5, 6, col);
    r(ctx, 3, -39, 5, 7, col);
    r(ctx, -7, -20, 4, 4, acc);
    r(ctx, 3, -20, 4, 4, acc);
    r(ctx, -6, -18, 2, 2, '#1a1a1a');
    r(ctx, 4, -18, 2, 2, '#1a1a1a');
    r(ctx, -3, -12, 6, 2, '#2a1c12');
    r(ctx, -12, -28, 3, 5, '#86b65c');
  } else if (kind === 'wolf') {
    r(ctx, -14, -18, 26, 14, col);
    r(ctx, -16, -25, 12, 14, col);
    r(ctx, -16, -28, 4, 5, col);
    r(ctx, -9, -29, 4, 6, col);
    r(ctx, -13, -21, 3, 2, acc);
    r(ctx, -12, -24, 4, 2, '#1a1a1a');
    r(ctx, 10, -15, 8, 5, shade(col, -16));
    r(ctx, -10, -5, 4, 5, shade(col, -24));
    r(ctx, 6, -5, 4, 5, shade(col, -24));
    r(ctx, -5, -15, 15, 3, acc);
    r(ctx, 3, -25, 3, 6, acc);
  } else if (kind === 'bird') {
    const flap = Math.sin(t * 2.2) * 4;
    r(ctx, -8, -22, 16, 18, col);
    r(ctx, -20, -26 + flap, 13, 15, shade(col, 20));
    r(ctx, 7, -26 + flap, 13, 15, shade(col, 20));
    r(ctx, -7, -27, 14, 8, shade(col, 12));
    r(ctx, -5, -21, 3, 3, acc);
    r(ctx, 2, -21, 3, 3, acc);
    r(ctx, -2, -16, 4, 5, '#f0c85a');
    r(ctx, -3, -5, 3, 4, '#f0c85a');
    r(ctx, 1, -5, 3, 4, '#f0c85a');
    r(ctx, -6, -30, 12, 2, acc);
  } else if (kind === 'ghost') {
    const wave = Math.round(Math.sin(t * 2) * 2);
    r(ctx, -11, -24 + pulse * 0.4, 22, 19, col);
    r(ctx, -8, -28 + pulse * 0.4, 16, 5, shade(col, 24));
    r(ctx, -12, -8, 6 + wave, 5, shade(col, -16));
    r(ctx, 5, -8, 7 - wave, 5, shade(col, -16));
    r(ctx, -6, -19, 4, 5, acc);
    r(ctx, 2, -19, 4, 5, acc);
    r(ctx, -5, -18, 2, 2, '#13201a');
    r(ctx, 3, -18, 2, 2, '#13201a');
    r(ctx, -3, -11, 6, 2, '#13201a');
    r(ctx, -15, -21, 4, 6, shade(col, 10));
    r(ctx, 11, -21, 4, 6, shade(col, 10));
  } else {
    // Golem / scorpion / bandit bosses reuse larger bodies.
    r(ctx, -13, -24, 26, 22, col);
    r(ctx, -10, -29, 20, 7, shade(col, 24));
    r(ctx, -17, -21, 5, 13, shade(col, -12));
    r(ctx, 12, -21, 5, 13, shade(col, -18));
    r(ctx, -10, -5, 7, 5, shade(col, -30));
    r(ctx, 3, -5, 7, 5, shade(col, -30));
    r(ctx, -7, -20, 4, 4, acc);
    r(ctx, 3, -20, 4, 4, acc);
    r(ctx, -6, -18, 2, 2, '#1a1a1a');
    r(ctx, 4, -18, 2, 2, '#1a1a1a');
    r(ctx, -5, -11, 10, 2, '#1e1a1c');
    r(ctx, -6, -29, 12, 2, acc);
    r(ctx, -1, -33, 2, 5, acc);
  }
  // Stun stars.
  if (e.stun > 0) {
    for (let k = 0; k < 3; k++) {
      const a = time * 5 + k * 2.1;
      r(ctx, Math.cos(a) * 13, -42 + Math.sin(a) * 3, 2, 2, '#fff2a8');
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * Draw an enemy. e needs x, y, type, shape/kind, hp, mhp, dir, stun, elite, boss.
 */
export function drawEnemy(ctx, e, time) {
  let shape = e.shape;
  let col = e.color;
  let acc = e.accent;
  const extra = e.boss ? BOSS_LOOK[e.bossKind] || { color: '#7a4a8a', accent: '#ffb347' } : null;
  if (extra) { col = extra.color; acc = extra.accent; }
  if (!col) {
    const pal = {
      slime: '#62c957', wolf: '#8b8fa3', bat: '#6a5a9a', spore: '#c46a4a', crab: '#c9523e', skeleton: '#ddd7c2',
      wisp: '#6fd3ff', serpent: '#5a9d58', ghost: '#9ad6c2', scorpion: '#c7853a', golem: '#8f8a82', bandit: '#9b4b4b',
    };
    col = e.biomeColor || pal[shape] || '#999999';
    acc = e.biomeAccent || '#ffe08a';
  }
  ctx.save();
  ctx.translate(Math.round(e.x), Math.round(e.y));
  if (e.boss) {
    drawBoss(ctx, e, time, col, acc);
    ctx.restore();
    return;
  }
  const elite = !!e.elite;
  const scale = elite ? 1.13 : 1;
  if (scale !== 1) ctx.scale(scale, scale);
  const t = time * 5 + (e.seed || 0);
  const bounce = Math.abs(Math.sin(t * 0.6)) * 1.5;
  // Shadow.
  ctx.globalAlpha = 0.28;
  r(ctx, -7, -2, 14, 4, '#000000');
  ctx.globalAlpha = e.stun > 0 ? 0.8 : 1;
  if (elite) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 4);
    r(ctx, -10, -20, 20, 19, '#ffd36b');
    ctx.restore();
  }
  switch (shape) {
    case 'slime': {
      const sq = Math.sin(t * 1.2) * 1.5;
      r(ctx, -7 - sq, -9 + bounce, 14 + sq * 2, 9 - bounce, col);
      r(ctx, -5 - sq, -11 + bounce, 10 + sq, 3, shade(col, 28));
      r(ctx, -4, -6 + bounce, 3, 3, '#ffffff');
      r(ctx, 2, -6 + bounce, 3, 3, '#ffffff');
      r(ctx, -3, -5 + bounce, 1, 2, '#1a1a1a');
      r(ctx, 3, -5 + bounce, 1, 2, '#1a1a1a');
      r(ctx, -6, -3, 3, 1, '#1f4b24');
      r(ctx, -2, -3, 4, 1, '#1f4b24');
      break;
    }
    case 'wolf': {
      r(ctx, -7, -9, 13, 7, col);
      r(ctx, -9, -13, 7, 7, col);
      r(ctx, -9, -15, 2, 3, col);
      r(ctx, -5, -16, 2, 3, col);
      r(ctx, -8, -12, 2, 1, '#ff5b4a');
      r(ctx, -10, -10, 3, 2, shade(col, -30));
      r(ctx, 6, -8, 3, 2, shade(col, -30));
      r(ctx, -6, -3, 2, 3, shade(col, -24));
      r(ctx, 3, -3, 2, 3, shade(col, -24));
      r(ctx, -3, -12, 6, 2, acc);
      break;
    }
    case 'bat': {
      const flap = Math.sin(t * 2.2) * 3;
      r(ctx, -3, -12 + bounce, 6, 7, col);
      r(ctx, -9, -13 + flap, 6, 4, shade(col, 20));
      r(ctx, 3, -13 + flap, 6, 4, shade(col, 20));
      r(ctx, -8, -10 + flap, 5, 3, col);
      r(ctx, 3, -10 + flap, 5, 3, col);
      r(ctx, -3, -15 + bounce, 2, 3, col);
      r(ctx, 1, -15 + bounce, 2, 3, col);
      r(ctx, -2, -10 + bounce, 1, 2, '#ff5b6a');
      r(ctx, 1, -10 + bounce, 1, 2, '#ff5b6a');
      break;
    }
    case 'spore': {
      r(ctx, -3, -7, 6, 7, '#e8dcb8');
      r(ctx, -7, -14, 14, 8, col);
      r(ctx, -5, -16, 10, 3, shade(col, 24));
      r(ctx, -4, -12, 2, 2, acc);
      r(ctx, 2, -11, 3, 2, acc);
      r(ctx, -1, -9, 2, 2, acc);
      r(ctx, -2, -4, 1, 2, '#2a2018');
      r(ctx, 1, -4, 1, 2, '#2a2018');
      break;
    }
    case 'crab': {
      const pinch = Math.sin(t * 1.5) * 1;
      r(ctx, -6, -9, 12, 8, col);
      r(ctx, -4, -11, 8, 3, shade(col, 24));
      r(ctx, -10 - pinch, -11, 4, 5, col);
      r(ctx, 6 + pinch, -11, 4, 5, col);
      r(ctx, -12 - pinch, -10, 2, 2, shade(col, -25));
      r(ctx, 10 + pinch, -10, 2, 2, shade(col, -25));
      for (const lx of [-7, -4, 3, 6]) r(ctx, lx, -3, 2, 3, shade(col, -30));
      r(ctx, -3, -11, 2, 3, '#ffffff');
      r(ctx, 1, -11, 2, 3, '#ffffff');
      r(ctx, -3, -9, 1, 2, '#1a1a1a');
      r(ctx, 2, -9, 1, 2, '#1a1a1a');
      break;
    }
    case 'skeleton': {
      r(ctx, -4, -13, 8, 8, col);
      r(ctx, -3, -14, 6, 2, '#f2eee0');
      r(ctx, -3, -10, 2, 2, '#1a1a1a');
      r(ctx, 1, -10, 2, 2, '#1a1a1a');
      r(ctx, -1, -7, 2, 1, '#1a1a1a');
      r(ctx, -5, -5, 10, 5, col);
      r(ctx, -4, -4, 8, 1, '#8f8978');
      r(ctx, -4, -2, 8, 1, '#8f8978');
      r(ctx, -7, -11, 2, 6, '#c9c2ae');
      r(ctx, 5, -11, 2, 2, '#c9c2ae');
      r(ctx, 7, -15, 2, 8, '#b9c0cc');
      r(ctx, -3, -13, 1, 4, '#f7f3e8');
      break;
    }
    case 'wisp': {
      ctx.globalAlpha *= 0.25;
      r(ctx, -10, -18 + bounce, 20, 20, col);
      ctx.globalAlpha = 1;
      r(ctx, -5, -13 + bounce, 10, 10, col);
      r(ctx, -3, -16 + bounce, 6, 4, shade(col, 36));
      r(ctx, -2, -10 + bounce, 2, 2, '#ffffff');
      r(ctx, 1, -10 + bounce, 2, 2, '#ffffff');
      r(ctx, -7, -12 + bounce, 2, 2, col);
      r(ctx, 5, -8 + bounce, 2, 2, col);
      break;
    }
    case 'serpent': {
      const wave = Math.sin(t) * 2;
      r(ctx, -8, -7, 10, 5, shade(col, -22));
      r(ctx, -2 + wave, -10, 9, 5, col);
      r(ctx, -5, -13, 7, 6, shade(col, 16));
      r(ctx, -1, -12, 2, 2, '#ffe36b');
      r(ctx, 2, -12, 2, 2, '#ffe36b');
      r(ctx, -3, -9, 2, 1, '#d94a55');
      r(ctx, 1, -4 + wave, 7, 3, shade(col, 12));
      r(ctx, -9, -5, 3, 2, shade(col, -30));
      break;
    }
    case 'ghost': {
      const wave = Math.sin(t * 1.4) * 1.5;
      ctx.globalAlpha *= 0.86;
      r(ctx, -7, -15 + bounce, 14, 12, col);
      r(ctx, -5, -18 + bounce, 10, 4, shade(col, 22));
      r(ctx, -8, -4 + bounce, 5 + wave, 4, shade(col, -15));
      r(ctx, 3, -4 + bounce, 5 - wave, 4, shade(col, -15));
      r(ctx, -4, -11 + bounce, 2, 3, '#1c2d29');
      r(ctx, 2, -11 + bounce, 2, 3, '#1c2d29');
      r(ctx, -1, -7 + bounce, 3, 2, '#1c2d29');
      break;
    }
    case 'scorpion': {
      const tail = Math.sin(t * 1.3) * 2;
      r(ctx, -7, -8, 12, 6, col);
      r(ctx, -9, -10, 4, 4, shade(col, -14));
      r(ctx, 5, -10, 4, 4, shade(col, -14));
      r(ctx, 3, -13, 3, 6, shade(col, -20));
      r(ctx, 4 + tail, -17, 5, 4, shade(col, -20));
      r(ctx, 8 + tail, -16, 3, 2, '#ffe36b');
      for (const lx of [-7, -4, 2, 5]) r(ctx, lx, -3, 2, 3, shade(col, -30));
      r(ctx, -5, -9, 2, 2, '#1a1a1a');
      break;
    }
    case 'golem': {
      r(ctx, -7, -14 + bounce, 14, 13, col);
      r(ctx, -5, -17 + bounce, 10, 4, shade(col, 22));
      r(ctx, -10, -12, 3, 8, shade(col, -14));
      r(ctx, 7, -12, 3, 8, shade(col, -14));
      r(ctx, -5, -3, 4, 3, shade(col, -30));
      r(ctx, 1, -3, 4, 3, shade(col, -30));
      r(ctx, -4, -11 + bounce, 2, 2, '#ffe36b');
      r(ctx, 2, -11 + bounce, 2, 2, '#ffe36b');
      r(ctx, -2, -7 + bounce, 4, 1, '#3a3638');
      break;
    }
    case 'bandit':
    default: {
      r(ctx, -4, -8, 3, 6, '#3b3a4a');
      r(ctx, 1, -8, 3, 6, '#3b3a4a');
      r(ctx, -5, -16 + bounce, 10, 9, col);
      r(ctx, -5, -10 + bounce, 10, 2, '#d8aa45');
      r(ctx, -4, -23 + bounce, 8, 8, '#e0b08d');
      r(ctx, -5, -24 + bounce, 10, 4, '#3a2a2c');
      r(ctx, -5, -20 + bounce, 10, 2, '#b23a48');
      r(ctx, -2, -18 + bounce, 1, 2, '#1a1a1a');
      r(ctx, 2, -18 + bounce, 1, 2, '#1a1a1a');
      r(ctx, 6, -15 + bounce, 2, 8, '#c9ccd4');
      r(ctx, 7, -17 + bounce, 2, 4, '#e8eaf0');
      break;
    }
  }
  // Stun stars.
  if (e.stun > 0) {
    for (let k = 0; k < 3; k++) {
      const a = time * 5 + k * 2.1;
      r(ctx, Math.cos(a) * 8, -18 + Math.sin(a) * 2, 2, 2, '#fff2a8');
    }
  }
  // Elite crown.
  if (elite) {
    r(ctx, -4, -21, 2, 3, '#ffd36b');
    r(ctx, -1, -22, 2, 4, '#ffd36b');
    r(ctx, 2, -21, 2, 3, '#ffd36b');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawSlash(ctx, x, y, dir, progress, color = '#fff6d6', reach = 24) {
  const angles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  const a0 = angles[dir] ?? 0;
  const sweep = 1.35;
  const start = a0 - sweep / 2 + sweep * progress * 0.15;
  const end = a0 - sweep / 2 + sweep * (0.35 + progress * 0.65);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
  ctx.lineCap = 'round';
  const cy = y - 12;
  ctx.strokeStyle = '#b98a3a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, cy, reach - 2, start, end);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, cy, reach, start, end);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, cy, reach + 2, start + 0.1, end);
  ctx.stroke();
  ctx.restore();
}

export function drawBoat(ctx, x, y, dir, look, time) {
  const bob = Math.round(Math.sin(time * 3) * 1);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + bob));
  // Wake and shadow.
  ctx.globalAlpha = 0.25;
  r(ctx, -15, 0, 30, 6, '#0a2a3a');
  ctx.globalAlpha = 1;
  // Hull.
  r(ctx, -16, -8, 32, 9, '#7a4f30');
  r(ctx, -13, -11, 26, 4, '#a8774d');
  r(ctx, -18, -11, 4, 6, '#5e3b24');
  r(ctx, 14, -11, 4, 6, '#5e3b24');
  r(ctx, -14, 0, 28, 3, '#4e321e');
  r(ctx, -11, -5, 22, 1, '#c29363');
  r(ctx, -15, -11, 3, 3, '#d8aa65');
  r(ctx, 12, -11, 3, 3, '#d8aa65');
  // Mast and small sail.
  if (dir === 'left' || dir === 'right') {
    const sx = dir === 'right' ? -2 : 2;
    r(ctx, sx, -25, 2, 15, '#6b4a2c');
    r(ctx, sx - 4, -23, 8, 9, '#e8dcc0');
    r(ctx, sx - 3, -22, 6, 1, '#c9b98f');
  }
  // Rider torso (no legs).
  drawHero(ctx, 0, 1, dir === 'left' || dir === 'right' ? dir : 'down', 0, look, { boat: true, bob: -5, scale: 0.92 });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// World props and overworld drawing
// ---------------------------------------------------------------------------

function drawBeaconProp(ctx, b, x, y, lit, time) {
  // Plinth.
  r(ctx, x - 11, y + 1, 22, 5, 'rgba(0,0,0,0.25)');
  r(ctx, x - 10, y - 4, 20, 9, '#76737d');
  r(ctx, x - 8, y - 7, 16, 4, '#96939d');
  r(ctx, x - 6, y - 25, 12, 19, '#696670');
  r(ctx, x - 4, y - 25, 3, 17, '#85828c');
  r(ctx, x - 9, y - 27, 18, 4, '#a19da8');
  r(ctx, x + 1, y - 18, 2, 6, lit ? '#ffb347' : '#3e3c44');
  r(ctx, x - 6, y - 10, 12, 2, lit ? '#ffcf6b' : '#484650');
  if (lit) {
    const f = Math.sin(time * 8 + b.tx) * 1.5;
    ctx.globalAlpha = 0.22;
    r(ctx, x - 18, y - 46, 36, 34, '#ffb347');
    ctx.globalAlpha = 1;
    r(ctx, x - 5, y - 37 + f, 10, 10, '#ff8a3d');
    r(ctx, x - 3, y - 42 - f, 6, 10, '#ffb347');
    r(ctx, x - 2, y - 38, 4, 7, '#fff0a6');
    r(ctx, x - 1, y - 47 - f, 2, 6, '#ffd36b');
  } else {
    r(ctx, x - 4, y - 32, 8, 5, '#4a4852');
    r(ctx, x - 2, y - 31, 4, 2, '#2e2c34');
  }
}

function drawPortal(ctx, p, x, y, time) {
  const main = p.main;
  const tint = main ? '#b56cff' : '#4fc9d8';
  ctx.save();
  // Shadow and steps.
  r(ctx, x - 22, y + 2, 44, 7, 'rgba(0,0,0,0.28)');
  r(ctx, x - 20, y - 4, 40, 7, '#6b6873');
  r(ctx, x - 16, y - 8, 32, 5, '#87848f');
  // Arch pillars.
  r(ctx, x - 22, y - 34, 7, 32, '#4e4b57');
  r(ctx, x + 15, y - 34, 7, 32, '#4e4b57');
  r(ctx, x - 22, y - 34, 3, 30, '#777480');
  r(ctx, x + 15, y - 34, 3, 30, '#777480');
  r(ctx, x - 18, y - 34, 36, 6, '#5d5a66');
  r(ctx, x - 12, y - 40, 24, 7, '#777480');
  r(ctx, x - 12, y - 40, 24, 2, '#9895a0');
  // Arch runes.
  const rune = Math.sin(time * 2 + p.tx) > 0 ? '#ffe08a' : tint;
  r(ctx, x - 5, y - 37, 3, 3, rune);
  r(ctx, x + 2, y - 37, 3, 3, rune);
  // Swirl.
  const rx = 11 + Math.sin(time * 2.3) * 1.5;
  for (let k = 0; k < 4; k++) {
    const a = time * 1.5 + k * 1.5;
    const ox = Math.cos(a) * 5;
    const oy = Math.sin(a) * 5;
    ctx.globalAlpha = 0.28;
    r(ctx, x - rx, y - 27, rx * 2, 22, k % 2 ? tint : '#1e1530');
    ctx.globalAlpha = 0.85;
    r(ctx, x + ox - 2, y - 19 + oy - 3, 4, 4, k % 2 ? '#f0dcff' : tint);
  }
  ctx.globalAlpha = 1;
  // Pillar lanterns.
  const glow = main ? '#ffb347' : '#7de6f0';
  r(ctx, x - 20, y - 39, 3, 4, glow);
  r(ctx, x + 17, y - 39, 3, 4, glow);
  ctx.restore();
}

function drawSpringProp(ctx, s, x, y, time) {
  r(ctx, x - 16, y - 2, 32, 14, 'rgba(0,0,0,0.18)');
  r(ctx, x - 15, y - 11, 30, 17, '#77757e');
  r(ctx, x - 13, y - 13, 26, 4, '#a5a2ab');
  r(ctx, x - 11, y - 8, 22, 10, '#3f9fbd');
  r(ctx, x - 8, y - 7, 16, 3, '#79d5e8');
  for (let k = 0; k < 3; k++) {
    const a = time * 2 + k * 2.1;
    r(ctx, x + Math.cos(a) * 7 - 1, y - 4 + Math.sin(a * 1.3) * 2, 2, 2, '#d9fbff');
  }
  const sp = Math.sin(time * 3 + s.tx) * 2;
  r(ctx, x - 1 + sp, y - 26, 2, 2, '#e8ffff');
  r(ctx, x + 5 - sp, y - 21, 2, 2, '#b6f4ff');
  r(ctx, x - 8, y - 16, 2, 2, '#d0f8ff');
}

function drawCampProp(ctx, c, x, y, time) {
  // Tent off to one side and a fire in the middle-right.
  const tx = x - 12, ty = y - 6;
  r(ctx, tx - 8, ty + 5, 20, 4, 'rgba(0,0,0,0.2)');
  r(ctx, tx - 8, ty, 16, 12, '#a8895b');
  for (let k = 0; k < 5; k++) {
    r(ctx, tx - 8 + k * 1.7, ty - k * 1.2, 16 - k * 3.4, 2, k % 2 ? '#c4a473' : '#b39262');
  }
  r(ctx, tx - 2, ty + 4, 4, 8, '#4f3a29');
  r(ctx, tx - 8, ty, 1, 4, '#6b4a2f');
  r(ctx, x + 8, y + 1, 12, 4, 'rgba(0,0,0,0.2)');
  r(ctx, x + 4, y - 3, 10, 3, '#6b4a2f');
  r(ctx, x + 13, y - 3, 3, 3, '#6b4a2f');
  r(ctx, x + 6, y - 2, 6, 2, '#4a3322');
  const f = Math.sin(time * 9 + c.tx) * 1.2;
  r(ctx, x + 7, y - 10 + f, 4, 8, '#ff8a3d');
  r(ctx, x + 8, y - 13 - f, 2, 7, '#ffd36b');
  r(ctx, x + 8, y - 8, 2, 4, '#fff2b0');
  ctx.globalAlpha = 0.16;
  r(ctx, x, y - 22, 18, 20, '#ffb347');
  ctx.globalAlpha = 1;
}

function drawRuinProp(ctx, ru, x, y) {
  r(ctx, x - 14, y, 28, 6, 'rgba(0,0,0,0.22)');
  r(ctx, x - 12, y - 20, 6, 23, '#73717c');
  r(ctx, x - 12, y - 20, 2, 23, '#9997a3');
  r(ctx, x - 10, y - 24, 7, 5, '#8a8894');
  r(ctx, x + 7, y - 12, 6, 15, '#676571');
  r(ctx, x + 8, y - 16, 6, 5, '#8a8894');
  r(ctx, x - 4, y - 30, 12, 4, '#7b7985');
  r(ctx, x - 4, y - 30, 12, 2, '#a09eaa');
  r(ctx, x + 1, y - 26, 2, 6, '#8a8794');
  // Moss.
  r(ctx, x - 12, y - 12, 3, 2, '#6a9a5c');
  r(ctx, x + 8, y - 8, 2, 3, '#6a9a5c');
  r(ctx, x - 5, y - 27, 4, 2, '#6a9a5c');
  // Glow rune on the standing stone.
  r(ctx, x - 10, y - 10, 2, 4, '#b9d66a');
}

function drawChest(ctx, x, y, opened, time, scale = 1) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (scale !== 1) ctx.scale(scale, scale);
  r(ctx, -9, -2, 18, 5, 'rgba(0,0,0,0.25)');
  r(ctx, -8, -9, 16, 9, '#8a5a32');
  if (opened) {
    r(ctx, -8, -15, 16, 6, '#5f3d25');
    r(ctx, -6, -14, 12, 2, '#a06c3e');
    r(ctx, -6, -7, 12, 5, '#2e1f15');
    r(ctx, -7, -4, 14, 2, '#c8963e');
  } else {
    r(ctx, -8, -13, 16, 5, '#a56d3b');
    r(ctx, -6, -12, 12, 2, '#c58d55');
    r(ctx, -8, -8, 16, 2, '#d6a23f');
    r(ctx, -2, -9, 4, 5, '#ffe08a');
    r(ctx, -1, -8, 2, 3, '#6b4a2f');
  }
  r(ctx, -8, -5, 2, 5, '#d6a23f');
  r(ctx, 6, -5, 2, 5, '#d6a23f');
  if (!opened) {
    const g = 0.4 + 0.3 * Math.sin(time * 4 + x);
    ctx.globalAlpha = g;
    r(ctx, 6, -16, 2, 2, '#fff2a8');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawBoardProp(ctx, x, y) {
  r(ctx, x - 12, y + 1, 24, 4, 'rgba(0,0,0,0.22)');
  r(ctx, x - 11, -18 + y, 3, 20, '#5e4028');
  r(ctx, x + 8, -18 + y, 3, 20, '#5e4028');
  r(ctx, x - 13, -22 + y, 26, 14, '#8c6039');
  r(ctx, x - 11, -20 + y, 22, 10, '#c9a36b');
  r(ctx, x - 8, -18 + y, 6, 7, '#f4ead2');
  r(ctx, x, -19 + y, 7, 6, '#f4ead2');
  r(ctx, x - 8, -16 + y, 5, 1, '#9a7b52');
  r(ctx, x + 1, -17 + y, 5, 1, '#9a7b52');
  r(ctx, x + 1, -15 + y, 4, 1, '#9a7b52');
  r(ctx, x - 1, -23 + y, 3, 3, '#e0b250');
}

function drawSignProp(ctx, s, x, y, text, near) {
  r(ctx, x - 1, y - 8, 2, 10, '#5e4028');
  r(ctx, x - 7, y - 15, 14, 8, '#a97c4d');
  r(ctx, x - 6, y - 14, 12, 2, '#c99a63');
  r(ctx, x - 4, y - 11, 8, 1, '#6b4a2f');
  if (near) {
    ctx.fillStyle = '#fff6d6';
    ctx.font = '5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 19);
  }
}

function propVisible(x, y, cam, margin = 48) {
  return x >= cam.x - margin && x <= cam.x + VIEW_W + margin && y >= cam.y - margin - 24 && y <= cam.y + VIEW_H + margin;
}

/**
 * Draw the overworld around camera (cam.x, cam.y) in screen coordinates.
 */
export function drawOverworld(ctx, world, cam, time, state = {}) {
  const flags = state.flags || { beacons: {}, chests: {} };
  ctx.imageSmoothingEnabled = false;
  r(ctx, 0, 0, VIEW_W, VIEW_H, '#174c73');
  const tx0 = Math.floor(cam.x / TILE) - 1;
  const ty0 = Math.floor(cam.y / TILE) - 1;
  const tx1 = tx0 + Math.ceil(VIEW_W / TILE) + 3;
  const ty1 = ty0 + Math.ceil(VIEW_H / TILE) + 3;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const i = ty * world.w + tx;
      const sx = tx * TILE - cam.x;
      const sy = ty * TILE - cam.y;
      drawTerrainTile(ctx, world.terrain[i], sx, sy, tx, ty, time, world);
    }
  }
  // Decorations one row at a time so tall trees overlap correctly.
  for (let ty = ty0 - 1; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const d = world.deco[ty * world.w + tx];
      if (!d) continue;
      drawDeco(ctx, d, tx * TILE - cam.x, ty * TILE - cam.y, tx, ty, time);
    }
  }
  // Buildings.
  for (const b of world.buildings) drawBuilding(ctx, b, cam, time);

  const hours = state.hour ?? 12;
  // Beacons.
  for (const b of world.beacons) {
    if (!propVisible(b.x, b.y, cam, 60)) continue;
    drawBeaconProp(ctx, b, b.x - cam.x, b.y - cam.y, !!flags.beacons?.[b.id], time);
  }
  // Portals.
  for (const p of world.portals) {
    if (!propVisible(p.x, p.y, cam, 70)) continue;
    drawPortal(ctx, p, p.x - cam.x, p.y - cam.y, time);
  }
  // Springs, camps, ruins.
  for (const s of world.springs) if (propVisible(s.x, s.y, cam, 50)) drawSpringProp(ctx, s, s.x - cam.x, s.y - cam.y, time);
  for (const c of world.camps) if (propVisible(c.x, c.y, cam, 50)) drawCampProp(ctx, c, c.x - cam.x, c.y - cam.y, time);
  for (const ru of world.ruins) if (propVisible(ru.x, ru.y, cam, 50)) drawRuinProp(ctx, ru, ru.x - cam.x, ru.y - cam.y);
  // Fishing spots.
  for (const f of world.fishingSpots) {
    if (!propVisible(f.waterX, f.waterY, cam, 40)) continue;
    const wx = f.waterX - cam.x, wy = f.waterY - cam.y;
    const p = (time * 0.8 + f.tx * 0.17) % 1;
    ctx.globalAlpha = 0.6 * (1 - p);
    ctx.strokeStyle = '#d6f6ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 3 + p * 8, 2 + p * 3.5, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    r(ctx, wx - 1, wy - 5 + Math.sin(time * 4 + f.tx) * 1, 2, 2, '#ff8a5a');
    r(ctx, wx - 1, wy - 8 + Math.sin(time * 4 + f.tx) * 1, 1, 3, '#fff6d6');
    r(ctx, f.x - cam.x - 1, f.y - cam.y - 10, 2, 12, '#7a5a36');
  }
  // Chests.
  for (const c of world.chests) {
    if (!propVisible(c.x, c.y, cam, 40)) continue;
    drawChest(ctx, c.x - cam.x, c.y - cam.y, !!flags.chests?.[c.id], time);
  }
  // Boards and signs.
  for (const b of world.boards) if (propVisible(b.x, b.y, cam, 40)) drawBoardProp(ctx, b.x - cam.x, b.y - cam.y);
  for (const s of world.signs) if (propVisible(s.x, s.y, cam, 40)) drawSignProp(ctx, s, s.x - cam.x, s.y - cam.y, s.text, state.nearSign === s.id);
  // Dock posts.
  for (const d of world.docks) {
    if (!propVisible(d.x, d.y, cam, 40)) continue;
    const x = d.x - cam.x, y = d.y - cam.y;
    r(ctx, x - 2, y - 16, 4, 18, '#6b4528');
    r(ctx, x - 2, y - 16, 2, 18, '#94653e');
    r(ctx, x - 3, y - 18, 6, 3, '#d8aa65');
    // Little mooring rope ring.
    ctx.strokeStyle = '#e8d8b0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x + 6, y - 7, 3, 0, TAU);
    ctx.stroke();
  }
}

export function drawBossBar(ctx, boss) {
  if (!boss) return;
  const pct = Math.max(0, Math.min(1, boss.hp / boss.mhp));
  const w = 214, x = (VIEW_W - w) / 2, y = 328 / 1.6; // 205, tucked above the bottom of the play field
  r(ctx, x - 4, y - 15, w + 8, 27, 'rgba(12,10,22,0.82)');
  r(ctx, x - 2, y - 13, w + 4, 23, 'rgba(0,0,0,0)');
  ctx.fillStyle = '#ffe7b0';
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(boss.name || 'Guardian', VIEW_W / 2, y - 4);
  r(ctx, x, y + 2, w, 5, '#2b141b');
  r(ctx, x, y + 2, w * pct, 5, pct > 0.35 ? '#e3525c' : '#ff9a3d');
  r(ctx, x, y + 2, w * pct, 1, '#ff9c9c');
}

export function drawAimArrow(ctx, x, y, dir, color = '#fff2b0') {
  const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  r(ctx, x - 4 * Math.abs(dx) + (dx ? 0 : -1), y - 9 + dy * 6, 8 * Math.abs(dx) + 2, 2, color);
  r(ctx, x + dx * 4 - 1, y - 9 + dy * 6, 3, 3, '#ffb347');
  if (dy) r(ctx, x - 1, y - 9 + dy * 6, 2, 4, '#ffb347');
}

// ---------------------------------------------------------------------------
// Dungeon room drawing
// ---------------------------------------------------------------------------

export function drawDungeonRoom(ctx, room, cam, time, state = {}) {
  const theme = THEMES[room.theme] || THEMES.forest;
  const openedChest = !!state.dungeonChestOpen;
  ctx.imageSmoothingEnabled = false;
  r(ctx, 0, 0, VIEW_W, VIEW_H, theme.wall);
  // The whole room fits one 480x272 screen; camera for dungeons is always (0,2) so the bottom 2 px crop nicely.
  const ox = -cam.x, oy = -cam.y;
  // Floor tiles.
  for (let y = 1; y < ROOM_H - 1; y++) {
    for (let x = 1; x < ROOM_W - 1; x++) {
      const sx = x * TILE + ox, sy = y * TILE + oy;
      const h = hash2(x, y, room.seed & 0xffff);
      r(ctx, sx, sy, TILE, TILE, (x + y) % 2 ? theme.floor : theme.floor2);
      if (h > 0.72) r(ctx, sx + 3 + ((h * 10) | 0) % 7, sy + 4 + ((h * 40) | 0) % 7, 5, 2, shade(theme.floor, -14));
      if (h < 0.12) r(ctx, sx + 5, sy + 5, 2, 2, theme.accent);
      if (h > 0.55 && h < 0.62) r(ctx, sx + 10, sy + 10, 3, 1, shade(theme.floor, 18));
    }
  }
  // Thin screen-edge wall.
  r(ctx, ox, oy, ROOM_W * TILE, TILE + 2, theme.wall);
  r(ctx, ox, oy + TILE - 2, ROOM_W * TILE, 3, theme.wallTop);
  r(ctx, ox, oy + ROOM_H * TILE - TILE, ROOM_W * TILE, TILE, theme.wall);
  r(ctx, ox, oy + (ROOM_H - 1) * TILE, ROOM_W * TILE, 3, shade(theme.wallTop, -24));
  r(ctx, ox, oy, TILE, ROOM_H * TILE, theme.wall);
  r(ctx, ox + (ROOM_W - 1) * TILE, oy, TILE, ROOM_H * TILE, theme.wall);

  // Boss or challenge floor sigil near the centre.
  if (room.kind === 'boss') {
    const cx = 15 * TILE + ox, cy = 8 * TILE + oy;
    ctx.globalAlpha = 0.32 + 0.08 * Math.sin(time * 2);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 36, 0, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 23, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    r(ctx, cx - 2, cy - 44, 4, 8, theme.accent);
    r(ctx, cx - 2, cy + 36, 4, 8, theme.accent);
    r(ctx, cx - 58, cy - 2, 8, 4, theme.accent);
    r(ctx, cx + 50, cy - 2, 8, 4, theme.accent);
    ctx.globalAlpha = 1;
  }

  // Solid cells.
  for (let y = 1; y < ROOM_H - 1; y++) {
    for (let x = 1; x < ROOM_W - 1; x++) {
      if (!room.solid[y * ROOM_W + x]) continue;
      const sx = x * TILE + ox, sy = y * TILE + oy;
      r(ctx, sx, sy, TILE, TILE, theme.wallTop);
      r(ctx, sx, sy, TILE, 4, shade(theme.wallTop, 26));
      r(ctx, sx, sy + 11, TILE, 5, shade(theme.wallTop, -26));
      const h = hash2(x, y, room.seed & 0xffff);
      r(ctx, sx + 2 + ((h * 9) | 0), sy + 5, 5, 2, theme.wall);
      if (h > 0.6) r(ctx, sx + 3, sy + 6, 2, 2, theme.glow);
      if (room.solid[(y + 1) * ROOM_W + x] === 0) r(ctx, sx, sy + TILE - 2, TILE, 2, 'rgba(0,0,0,0.25)');
    }
  }
  // Top-wall torches and banners.
  for (let x = 3; x < ROOM_W - 2; x += 6) {
    const sx = x * TILE + ox + 4, sy = oy + 8;
    r(ctx, sx - 1, sy - 5, 3, 8, '#4c3a2d');
    const f = Math.sin(time * 9 + x) * 1.2;
    r(ctx, sx - 2, sy - 10 + f, 5, 5, '#ff9a3d');
    r(ctx, sx - 1, sy - 12 - f, 3, 5, theme.glow);
    ctx.globalAlpha = 0.12;
    r(ctx, sx - 9, sy - 18, 18, 22, theme.glow);
    ctx.globalAlpha = 1;
  }
  // Entry and exit doorways.
  drawDungeonDoor(ctx, ox + 0 * TILE, oy + 8 * TILE, theme, true, room.kind === 'start', false, time, true);
  const exitOpen = room.kind === 'start' ? true : !!state.exitOpen;
  drawDungeonDoor(ctx, ox + (ROOM_W - 1) * TILE, oy + 8 * TILE, theme, false, exitOpen, room.kind === 'boss', time, false);
  // Entrance stairs glow in start room.
  if (room.kind === 'start') {
    const sx = ox + 3 * TILE, sy = oy + 8 * TILE + 2;
    r(ctx, sx - 6, sy - 2, 20, 16, '#2b2734');
    r(ctx, sx - 4, sy, 16, 3, '#55506a');
    r(ctx, sx - 2, sy + 4, 12, 3, '#3d3850');
    r(ctx, sx, sy + 8, 8, 3, '#292534');
    r(ctx, sx - 1, sy + 1, 3, 2, theme.glow);
    r(ctx, sx + 7, sy + 5, 3, 2, theme.glow);
  }
  // Dungeon chest.
  if (room.chest) drawChest(ctx, room.chest.x + ox, room.chest.y + oy + 2, openedChest, time, 1.05);
  // Sealed runes beside a locked exit.
  if (room.kind !== 'start' && !exitOpen) {
    const dx = (ROOM_W - 2) * TILE + ox, dy = 8 * TILE + oy;
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 3);
    r(ctx, dx + 2, dy + 2, 2, 8, '#ff6b7a');
    r(ctx, dx + 4, dy + 5, 2, 2, '#ffb3ba');
    r(ctx, dx - 2, dy - 10, 10, 1, '#ff6b7a');
    r(ctx, dx - 2, dy + 21, 10, 1, '#ff6b7a');
    ctx.globalAlpha = 1;
  }
}

function drawDungeonDoor(ctx, x, y, theme, isEntry, open, isBoss, time, isStart) {
  // Covers the border tile at the door row and shows a recessed archway.
  r(ctx, x, y, TILE, TILE, '#1a1520');
  r(ctx, x + 2, y + 1, TILE - 4, TILE - 2, open ? (isStart && isEntry ? '#2e5c6a' : '#232a36') : '#2a1a22');
  r(ctx, x + 2, y + 1, 2, TILE - 2, '#5b5568');
  r(ctx, x + TILE - 4, y + 1, 2, TILE - 2, '#5b5568');
  const glow = open ? (isBoss ? '#ffb347' : '#8be9c1') : '#ff6b7a';
  const flick = 0.55 + 0.3 * Math.sin(time * 4 + x);
  ctx.globalAlpha = flick;
  if (open) {
    r(ctx, x + 5, y + 5, TILE - 10, TILE - 10, glow);
    r(ctx, x + 6, y + 3, TILE - 12, 2, glow);
  } else {
    r(ctx, x + 5, y + 6, TILE - 10, 2, '#ff6b7a');
    r(ctx, x + 7, y + 8, 2, 4, '#ff6b7a');
    r(ctx, x + 5, y + 11, TILE - 10, 2, '#ff6b7a');
  }
  ctx.globalAlpha = 1;
  // Small outer frame.
  r(ctx, x + 1, y - 2, TILE - 2, 3, theme.wallTop);
  r(ctx, x + 1, y + TILE - 1, TILE - 2, 3, theme.wallTop);
}

// ---------------------------------------------------------------------------
// World map
// ---------------------------------------------------------------------------

let mapBaseCache = null;
let mapBaseWorld = null;

function buildMapBase(world) {
  const c = document.createElement('canvas');
  c.width = 448;
  c.height = 320;
  const ctx = c.getContext('2d');
  const pal = {
    [TERRAIN.DEEP]: '#174c73', [TERRAIN.WATER]: '#2f8bb3', [TERRAIN.SAND]: '#d9c07a', [TERRAIN.GRASS]: '#4f9b46',
    [TERRAIN.FOREST]: '#2f6b44', [TERRAIN.HILL]: '#7c8a55', [TERRAIN.ROCK]: '#77757f', [TERRAIN.SNOW]: '#dfeaf0',
    [TERRAIN.ICE]: '#a2d6e9', [TERRAIN.SWAMP]: '#4d633f', [TERRAIN.DESERT]: '#d59e55', [TERRAIN.PATH]: '#e3cfaa',
    [TERRAIN.BRIDGE]: '#a37045', [TERRAIN.DOCK]: '#c28c5a', [TERRAIN.FLOWERS]: '#5fa650', [TERRAIN.ASH]: '#4c4347',
  };
  for (let ty = 0; ty < world.h; ty++) for (let tx = 0; tx < world.w; tx++) {
    ctx.fillStyle = pal[world.terrain[ty * world.w + tx]] || '#000';
    ctx.fillRect(tx * 2, ty * 2, 2, 2);
  }
  return c;
}

export function drawWorldMap(canvas, world, profile, party = []) {
  if (mapBaseWorld !== world) {
    mapBaseCache = buildMapBase(world);
    mapBaseWorld = world;
  }
  const W = 448, H = 320;
  if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mapBaseCache, 0, 0);
  const sx = W / world.w, sy = H / world.h;
  const px = (v) => (v / TILE) * sx;
  const py = (v) => (v / TILE) * sy;
  // Region aura for lit beacons.
  // Beacons.
  for (const b of world.beacons) {
    const lit = !!profile.flags?.beacons?.[b.id];
    ctx.fillStyle = lit ? '#7df0ff' : '#ffb347';
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px(b.x), py(b.y), 3.5, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = lit ? '#ffffff' : '#ffe08a';
    ctx.fillRect(px(b.x) - 1, py(b.y) - 1, 2, 2);
  }
  // Springs, camps, docks, islands.
  for (const s of world.springs) { ctx.fillStyle = '#6fe6ff'; ctx.fillRect(px(s.x) - 1.5, py(s.y) - 1.5, 3, 3); }
  for (const c of world.camps) { ctx.fillStyle = '#ffb347'; ctx.fillRect(px(c.x) - 1.5, py(c.y) - 1.5, 3, 3); }
  for (const d of world.docks) {
    ctx.fillStyle = '#ffe08a'; ctx.strokeStyle = '#2b1c13'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px(d.x), py(d.y), 3, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // Islands with labels only if small enough.
  for (const isle of world.islands) {
    ctx.fillStyle = '#8ee08a'; ctx.strokeStyle = '#173b2a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px(isle.x), py(isle.y), 3, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // Dungeons.
  for (const p of world.portals) {
    const cleared = (profile.dungeonClears[p.dungeonId]?.clears || 0) > 0;
    ctx.save();
    ctx.translate(px(p.x), py(p.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = p.main ? (cleared ? '#b59cff' : '#b056e0') : (cleared ? '#9cc9d8' : '#4fc9d8');
    ctx.strokeStyle = '#160f22';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-3.3, -3.3, 6.6, 6.6);
    ctx.strokeRect(-3.3, -3.3, 6.6, 6.6);
    ctx.restore();
  }
  // Towns.
  for (const t of world.towns || TOWNS) {
    const tx = (t.tx / world.w) * W, ty = (t.ty / world.h) * H;
    ctx.fillStyle = '#ffe08a'; ctx.strokeStyle = '#2b1c13'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(tx, ty, 4.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7b3d2a';
    ctx.fillRect(tx - 2.2, ty - 0.5, 4.4, 2.6);
    ctx.fillRect(tx - 1.2, ty - 2.2, 2.4, 2.2);
  }
  // Labels.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 7px "Press Start 2P", monospace';
  const label = (text, x, y, color = '#fff6d6') => {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(12,10,22,0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  for (const t of TOWNS) label(t.name, px(t.tx * TILE + 8), py(t.ty * TILE + 8) - 10, '#ffe9b0');
  for (const p of world.portals) {
    if (p.tier <= 4 || p.main) label(p.tier + (p.main ? '★' : ''), px(p.x), py(p.y) + 11, p.main ? '#e0c8ff' : '#b6e8f0');
  }
  if (world.chests) for (const c of world.chests) {
    if (!profile.flags?.chests?.[c.id]) { ctx.fillStyle = 'rgba(255,224,138,0.75)'; ctx.fillRect(px(c.x) - 1, py(c.y) - 1, 2, 2); }
  }
  // Party markers.
  const colors = ['#ffffff', '#6fe6ff', '#ffb86b', '#ff8fb8', '#b6ff8a'];
  party.forEach((pl, i) => {
    const x = px(pl.x), y = py(pl.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    ctx.fillStyle = colors[i % colors.length];
    ctx.strokeStyle = '#141020'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#141020'; ctx.fillRect(x - 1, y - 1, 2, 2);
    if (i === 0) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 7.5, 0, TAU); ctx.stroke();
    }
  });
}

export { RARITY };
