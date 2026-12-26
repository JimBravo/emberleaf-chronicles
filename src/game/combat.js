// Combat, enemy AI, bosses, projectiles, drops, and co-op snapshot serialization.

import {
  ENEMIES, REGIONS, BOSS_LOOK, DUNGEONS, DUNGEON_BY_ID, TILE, BEACONS,
} from '../data/worlddata.js';
import { WEAPONS } from '../data/items.js';
import {
  computeStats, swordDamage, bowDamage, boomerangDamage, maxHp, addGear, addMaterial, addConsumable,
} from './inventory.js';
import { canWalkFoot, tileAt } from './world.js';
import { generateRoom, canWalkRoom, roomAt, THEMES, ROOM_W, ROOM_H } from './dungeon.js';
import { TAU, clamp, dist } from '../core/utils.js';

const DIRV = { right: { x: 1, y: 0 }, left: { x: -1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };
const DIRS = ['down', 'up', 'left', 'right'];

export function dirFromVec(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

function clampToRoom(game, x, y) {
  if (game.scene.k === 'd') return { x: clamp(x, 22, 458), y: clamp(y, 28, 240) };
  const w = game.world.w * TILE, h = game.world.h * TILE;
  return { x: clamp(x, 16, w - 16), y: clamp(y, 16, h - 16) };
}

// ---------------------------------------------------------------------------
// Enemy creation
// ---------------------------------------------------------------------------

export function makeEnemy(game, o) {
  const { type, x, y, tier = 1, elite = false, boss = null, bossKind = null, bossName = '', pattern = '', main = true, seed = Math.random() * 10 } = o;
  if (boss) {
    const enh = main ? 1 : 0.82;
    const mhp = Math.round((108 + tier * 68) * enh);
    return {
      id: game.nextEnemyId++, type: 'boss', shape: 'boss', boss: true, bossKind, name: bossName || boss?.name || 'Guardian',
      pattern: pattern || boss?.pattern || 'charge', x, y, tx: x, ty: y, homeX: x, homeY: y, hp: mhp, mhp,
      dmg: 3 + Math.floor(tier * 0.75), spd: 32 + tier * 2, radius: 15, aggro: 99999, ranged: false, range: 0,
      elite: false, tier, seed, state: 'idle', dir: 'down', cooldown: 0.8, attackT: 0, stun: 0, hitT: 0, kx: 0, ky: 0,
      phase: 1, specialT: 1.6 + Math.random() * 0.6, dashT: 0, dashVx: 0, dashVy: 0, pendingMove: null, windup: 0,
      moveIdx: 0, dead: false, coins: 0, mat: null,
    };
  }
  const def = ENEMIES[type] || ENEMIES.slime;
  const hp = Math.round(def.hp * (1 + 0.34 * (tier - 1)) * (elite ? 1.7 : 1));
  return {
    id: game.nextEnemyId++, type, shape: def.shape, boss: false, bossKind: null, name: def.name + (elite ? ' ✦' : ''),
    x, y, tx: x, ty: y, homeX: x, homeY: y, hp, mhp: hp, dmg: Math.max(1, def.dmg + Math.floor((tier - 1) * 0.45)),
    spd: def.spd * (1 + 0.025 * (tier - 1)), radius: def.radius, aggro: def.aggro, ranged: !!def.ranged, range: def.range || 0,
    elite, tier, seed, state: 'idle', dir: 'down', cooldown: 0.5 + Math.random() * 0.9, attackT: 0, stun: 0, hitT: 0,
    kx: 0, ky: 0, wanderT: 1 + Math.random() * 2, wx: x, wy: y, phase: 1, specialT: 2, dashT: 0, pendingMove: null, windup: 0,
    dead: false, coins: def.coins, mat: def.mat,
  };
}

export function spawnEnemy(game, o) {
  const e = makeEnemy(game, o);
  game.enemies.push(e);
  return e;
}

export function spawnRoomEnemies(game) {
  game.enemies = [];
  game.enemyProjectiles = [];
  game.projectiles = [];
  game.drops = [];
  const room = game.scene.room;
  if (!room) return;
  for (const sp of room.spawns) {
    if (sp.type === 'boss') {
      game.enemies.push(makeEnemy(game, { type: 'boss', boss: sp.boss, bossKind: sp.boss.kind, bossName: sp.boss.name, pattern: sp.boss.pattern, tier: sp.tier, x: sp.x, y: sp.y, main: DUNGEON_BY_ID[game.scene.id]?.main !== false }));
    } else {
      game.enemies.push(makeEnemy(game, { type: sp.type, x: sp.x, y: sp.y, tier: sp.tier, elite: sp.elite }));
    }
  }
}

// ---------------------------------------------------------------------------
// Damage helpers
// ---------------------------------------------------------------------------

export function addFx(game, x, y, text, color = '#fff2b0', ttl = 0.9) {
  if (!text) return;
  const f = { x, y, text: String(text), color, ttl, maxTtl: ttl };
  game.fx.push(f);
  if (game.fx.length > 40) game.fx.splice(0, game.fx.length - 40);
  if (game.role === 'host') {
    game.pendingFx.push(f);
    if (game.pendingFx.length > 40) game.pendingFx.splice(0, game.pendingFx.length - 40);
  }
}

export function updateFx(game, dt) {
  for (const f of game.fx) { f.ttl -= dt; f.y -= 19 * dt; }
  game.fx = game.fx.filter((f) => f.ttl > 0);
}

export function damageEnemy(game, e, dmg, opts = {}) {
  if (!e || e.dead) return;
  let amount = Math.max(1, Math.round(dmg));
  if (opts.crit) amount = Math.round(amount * 1.5);
  e.hp -= amount;
  e.hitT = 0.14;
  addFx(game, e.x + (Math.random() * 10 - 5), e.y - (e.boss ? 38 : 22), String(amount), opts.crit ? '#ffcf6b' : '#fff2b0', 0.75);
  if (opts.stun) {
    e.stun = Math.max(e.stun, opts.stun);
    e.windup = 0;
    e.dashT = 0;
  }
  if (opts.knockX != null && !e.boss) { e.kx = opts.knockX; e.ky = opts.knockY || 0; }
  if (e.hp <= 0) {
    e.hp = 0;
    e.dead = true;
    game.onEnemyKilled(e, opts);
  }
}

export function hurtLocal(game, rawDmg) {
  if (game.state !== 'playing' || !game.profile || !game.player) return;
  if (game.isLocalBlocked && game.isLocalBlocked()) return;
  if (game.player.invuln > 0 || game.player.boat) return;
  const p = game.profile;
  const def = computeStats(p).def;
  const dmg = Math.max(1, Math.round(rawDmg - Math.floor(def * 0.45)));
  p.hp = Math.max(0, p.hp - dmg);
  game.player.invuln = 0.8;
  game.player.hurtT = 0.25;
  game.shake = Math.max(game.shake, 4);
  game.audio.sfx('hurt');
  addFx(game, game.player.x, game.player.y - 26, `-${dmg}`, '#ff6b7a', 0.8);
  if (p.hp <= 0) game.handleDeath();
}

function canEnemyStand(game, x, y, r) {
  if (game.scene.k === 'd') return canWalkRoom(game.scene.room, x, y, Math.max(3, Math.min(r * 0.72, 8)));
  return canWalkFoot(game.world, x, y, Math.max(3, Math.min(r * 0.6, 6)));
}

function moveEnemy(game, e, dx, dy, dt, speed) {
  const nx = e.x + dx * speed * dt;
  if (canEnemyStand(game, nx, e.y, e.radius)) e.x = nx;
  const ny = e.y + dy * speed * dt;
  if (canEnemyStand(game, e.x, ny, e.radius)) e.y = ny;
}

function targetList(game) {
  const arr = [];
  if (game.player && !game.player.boat) arr.push({ x: game.player.x, y: game.player.y, local: true });
  for (const rp of game.remotePlayers.values()) if (!rp.boat) arr.push({ x: rp.x, y: rp.y, local: false });
  return arr;
}

function nearestTarget(game, e, targets) {
  let best = null;
  let bd = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (d < bd) { bd = d; best = t; }
  }
  return best ? { ...best, d: bd, dx: (best.x - e.x) / (bd || 1), dy: (best.y - e.y) / (bd || 1) } : null;
}

function projectileHitsWall(game, x, y) {
  if (game.scene.k === 'd') {
    if (game.scene.room) return roomAt(game.scene.room, x, y).solid;
    return false;
  }
  const t = tileAt(game.world, x, y);
  return !t.inb || !!game.world.blocked[t.i];
}

function spawnEnemyProjectile(game, x, y, vx, vy, dmg, color = '#ffcf6b', r = 3, ttl = 3.2) {
  game.enemyProjectiles.push({ id: game.nextProjId++, from: 'enemy', x, y, vx, vy, dmg, color, r, ttl });
}

function fireRing(game, e, count, speed, offset = 0, dmgMul = 1) {
  const theme = THEMES[game.scene.room?.theme] || THEMES.forest;
  const col = theme.glow || '#ffcf6b';
  for (let i = 0; i < count; i++) {
    const a = offset + (i * TAU) / count;
    spawnEnemyProjectile(game, e.x, e.y - 10, Math.cos(a) * speed, Math.sin(a) * speed, Math.max(1, Math.round(e.dmg * 0.72 * dmgMul)), col, 3.2, 3.6);
  }
}

// ---------------------------------------------------------------------------
// Boss AI
// ---------------------------------------------------------------------------

function bossInterval(e) {
  return Math.max(1.15, 2.6 - e.tier * 0.1) * (e.phase === 2 ? 0.72 : 1);
}

function chooseBossMove(e) {
  switch (e.pattern) {
    case 'rain': return 'rain';
    case 'blink': return 'blink';
    case 'slam': return 'slam';
    case 'summon': return 'summon';
    case 'charge': return 'charge';
    case 'dash': return 'dash';
    case 'dive': return 'dive';
    case 'royal': {
      const cyc = e.phase === 2 ? ['rain', 'charge', 'blink', 'slam', 'summon'] : ['rain', 'blink', 'charge', 'summon'];
      const m = cyc[e.moveIdx % cyc.length];
      e.moveIdx += 1;
      return m;
    }
    default: return 'charge';
  }
}

function executeBossMove(game, e, target, move) {
  const dx = target ? target.x - e.x : 0;
  const dy = target ? target.y - e.y : 0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len, ny = dy / len;
  if (move === 'charge' || move === 'dash' || move === 'dive') {
    const sp = move === 'dive' ? 215 : move === 'dash' ? 190 : 155;
    e.dashVx = nx * sp; e.dashVy = ny * sp;
    e.dashT = move === 'dive' ? 0.48 : 0.55;
    e.dir = dirFromVec(nx, ny);
    addFx(game, e.x, e.y - 38, move === 'dive' ? 'DIVE!' : 'CHARGE!', '#ffcf6b', 0.65);
  } else if (move === 'rain') {
    const n = e.phase === 2 ? 12 : 8;
    fireRing(game, e, n, 82, (e.seed || 0) + Math.random(), 1);
    addFx(game, e.x, e.y - 38, 'STARFALL!', '#ffcf6b', 0.65);
  } else if (move === 'blink') {
    const room = game.scene.room;
    let px = e.x, py = e.y;
    for (let k = 0; k < 12; k++) {
      const tx = (target ? target.x : e.x) + (Math.random() * 2 - 1) * 42;
      const ty = (target ? target.y : e.y) + (Math.random() * 2 - 1) * 34;
      if (room && canWalkRoom(room, tx, ty, 12)) { px = clamp(tx, 44, 436); py = clamp(ty, 48, 210); break; }
    }
    addFx(game, e.x, e.y - 26, '', '#c77dff', 0.4);
    e.x = px; e.y = py;
    fireRing(game, e, e.phase === 2 ? 9 : 6, 76, Math.random() * TAU, 0.9);
    addFx(game, e.x, e.y - 38, 'BLINK!', '#c77dff', 0.65);
  } else if (move === 'slam') {
    fireRing(game, e, e.phase === 2 ? 14 : 10, 88, Math.random() * TAU, 1);
    if (target?.local && dist(e.x, e.y, target.x, target.y) < 70) hurtLocal(game, Math.round(e.dmg * 1.5));
    game.shake = Math.max(game.shake, 4);
    addFx(game, e.x, e.y - 38, 'SLAM!', '#ffcf6b', 0.65);
  } else if (move === 'summon') {
    const room = game.scene.room;
    const theme = THEMES[room?.theme] || THEMES.forest;
    const alive = game.enemies.filter((x) => !x.dead && !x.boss).length;
    const count = Math.min(e.phase === 2 ? 3 : 2, Math.max(0, 7 - alive));
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      for (let a = 0; a < 24; a++) {
        const px = e.x + (Math.random() * 2 - 1) * 95;
        const py = e.y + (Math.random() * 2 - 1) * 68;
        if (room && canWalkRoom(room, px, py, 8)) {
          game.enemies.push(makeEnemy(game, { type: theme.enemies[Math.floor(Math.random() * theme.enemies.length)], x: px, y: py, tier: e.tier, elite: false }));
          spawned++;
          break;
        }
      }
    }
    if (spawned) addFx(game, e.x, e.y - 38, 'REINFORCEMENTS!', '#c77dff', 0.85);
  }
}

function updateBoss(game, e, t, dt) {
  if (e.windup > 0) {
    e.windup -= dt;
    if (e.windup <= 0) {
      executeBossMove(game, e, t, e.pendingMove || chooseBossMove(e));
      e.pendingMove = null;
    }
  } else if (e.dashT > 0) {
    e.dashT -= dt;
    const nx = e.x + e.dashVx * dt, ny = e.y + e.dashVy * dt;
    if (canEnemyStand(game, nx, e.y, e.radius)) e.x = nx; else e.dashT = 0;
    if (canEnemyStand(game, e.x, ny, e.radius)) e.y = ny; else e.dashT = 0;
    if (t && t.d < e.radius + 12 && e.cooldown <= 0) {
      if (t.local) hurtLocal(game, e.dmg);
      e.cooldown = 0.65;
    }
  } else if (t) {
    e.dir = dirFromVec(t.dx, t.dy);
    if (t.d > e.radius + 20) moveEnemy(game, e, t.dx, t.dy, dt, e.spd * 0.55);
    if (t.d < e.radius + 11 && e.cooldown <= 0) {
      if (t.local) hurtLocal(game, e.dmg);
      e.cooldown = 0.95;
    }
  }
  e.specialT -= dt;
  if (e.specialT <= 0 && e.windup <= 0 && e.dashT <= 0 && t) {
    const mv = chooseBossMove(e);
    e.pendingMove = mv;
    if (mv === 'charge' || mv === 'dash' || mv === 'dive' || mv === 'slam') {
      e.windup = 0.55;
      e.attackT = 0.55;
      addFx(game, e.x, e.y - 42, '!', '#ffcf6b', 0.5);
    } else {
      executeBossMove(game, e, t, mv);
    }
    e.specialT = bossInterval(e) + 0.35;
  }
  if (e.phase === 1 && e.hp <= e.mhp * 0.5) {
    e.phase = 2;
    e.specialT = Math.min(e.specialT, 0.9);
    e.stun = Math.max(e.stun, 0.45);
    addFx(game, e.x, e.y - 44, 'ENRAGED!', '#ff6b7a', 1.1);
    game.shake = Math.max(game.shake, 5);
  }
}

// ---------------------------------------------------------------------------
// Host simulation of enemies and projectiles
// ---------------------------------------------------------------------------

export function updateEnemiesHost(game, dt) {
  const targets = targetList(game);
  for (const e of game.enemies) {
    if (e.dead) continue;
    if (e.hitT > 0) e.hitT -= dt;
    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.attackT > 0) e.attackT -= dt;
    // Knockback.
    if (Math.abs(e.kx) > 1 || Math.abs(e.ky) > 1) {
      const nx = e.x + e.kx * dt, ny = e.y + e.ky * dt;
      if (canEnemyStand(game, nx, e.y, e.radius)) e.x = nx; else e.kx = 0;
      if (canEnemyStand(game, e.x, ny, e.radius)) e.y = ny; else e.ky = 0;
      const decay = Math.pow(0.0005, dt);
      e.kx *= decay; e.ky *= decay;
    }
    if (e.stun > 0) { e.stun -= dt; continue; }
    const t = nearestTarget(game, e, targets);
    if (e.boss) { updateBoss(game, e, t, dt); continue; }
    if (t && t.d < e.aggro) {
      e.state = 'chase';
      e.dir = dirFromVec(t.dx, t.dy);
      if (e.ranged) {
        if (t.d < 82) moveEnemy(game, e, -t.dx, -t.dy, dt, e.spd * 0.7);
        else if (t.d > e.range * 0.75) moveEnemy(game, e, t.dx, t.dy, dt, e.spd);
        if (t.d <= e.range && e.cooldown <= 0) {
          spawnEnemyProjectile(game, e.x, e.y - 9, t.dx * 132, t.dy * 132, Math.max(1, Math.round(e.dmg * 0.8)), e.type === 'wisp' ? '#9fe8ff' : '#d6ff9a', 3, 3);
          e.cooldown = 2.1 + Math.random() * 0.5;
          e.attackT = 0.2;
        }
      } else {
        if (t.d > e.radius + 9) moveEnemy(game, e, t.dx, t.dy, dt, e.spd);
        if (t.d < e.radius + 13 && e.cooldown <= 0) {
          if (t.local) hurtLocal(game, e.dmg);
          e.cooldown = 0.85 + Math.random() * 0.25;
          e.attackT = 0.18;
        }
      }
    } else {
      e.state = 'wander';
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = 1.6 + Math.random() * 2.6;
        const a = Math.random() * TAU;
        e.wx = e.homeX + Math.cos(a) * (18 + Math.random() * 42);
        e.wy = e.homeY + Math.sin(a) * (18 + Math.random() * 42);
      }
      const wdx = e.wx - e.x, wdy = e.wy - e.y;
      const wl = Math.hypot(wdx, wdy);
      if (wl > 6) {
        e.dir = dirFromVec(wdx, wdy);
        moveEnemy(game, e, wdx / wl, wdy / wl, dt, e.spd * 0.34);
      }
    }
  }
  // Soft separation so mobs do not stack completely.
  for (let i = 0; i < game.enemies.length; i++) {
    const a = game.enemies[i];
    if (a.dead || a.boss) continue;
    for (let j = i + 1; j < game.enemies.length; j++) {
      const b = game.enemies[j];
      if (b.dead || b.boss) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const min = (a.radius + b.radius) * 0.85;
      if (d < min) {
        const push = ((min - d) / 2) * 0.5;
        const px = (dx / d) * push, py = (dy / d) * push;
        if (canEnemyStand(game, a.x - px, a.y - py, a.radius)) { a.x -= px; a.y -= py; }
        if (canEnemyStand(game, b.x + px, b.y + py, b.radius)) { b.x += px; b.y += py; }
      }
    }
  }
  // Remove dead enemies after all rewards were handled in onEnemyKilled.
  if (game.enemies.some((e) => e.dead)) game.enemies = game.enemies.filter((e) => !e.dead);
}

export function updateProjectilesHost(game, dt) {
  // Host player projectiles.
  for (const p of game.projectiles) {
    p.ttl -= dt;
    if (p.dead) continue;
    if (p.kind === 'arrow') {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.ttl <= 0 || projectileHitsWall(game, p.x, p.y)) { p.dead = true; continue; }
      for (const e of game.enemies) {
        if (e.dead) continue;
        if (Math.hypot(p.x - e.x, p.y - (e.y - 8)) < e.radius + 5) {
          const crit = Math.random() < (p.critChance || 0);
          damageEnemy(game, e, p.dmg, { crit });
          game.audio.sfx('hit');
          p.dead = true;
          break;
        }
      }
    } else if (p.kind === 'boomerang') {
      if (p.state === 'out') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.dist += Math.hypot(p.vx, p.vy) * dt;
        for (const e of game.enemies) {
          if (e.dead || p.hit.has(e.id)) continue;
          if (Math.hypot(p.x - e.x, p.y - (e.y - 8)) < e.radius + 9) { p.hit.add(e.id); damageEnemy(game, e, p.dmg, { stun: 1.3, crit: false }); game.audio.sfx('hit'); }
        }
        if (p.dist >= p.range || projectileHitsWall(game, p.x, p.y)) p.state = 'back';
        if (p.ttl <= 0) p.dead = true;
      } else {
        const px = game.player.x, py = game.player.y - 12;
        const dx = px - p.x, dy = py - p.y;
        const len = Math.hypot(dx, dy) || 1;
        p.x += (dx / len) * p.speed * dt; p.y += (dy / len) * p.speed * dt;
        for (const e of game.enemies) {
          if (e.dead || p.hit.has(e.id)) continue;
          if (Math.hypot(p.x - e.x, p.y - (e.y - 8)) < e.radius + 9) { p.hit.add(e.id); damageEnemy(game, e, p.dmg, { stun: 1.3 }); }
        }
        if (len < 16 || p.ttl <= 0) p.dead = true;
      }
    }
  }
  game.projectiles = game.projectiles.filter((p) => !p.dead);

  // Enemy projectiles are authoritative on the host and mirrored to guests.
  for (const p of game.enemyProjectiles) {
    p.ttl -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.ttl <= 0 || projectileHitsWall(game, p.x, p.y)) { p.dead = true; continue; }
    if (game.player && !game.player.boat && Math.hypot(p.x - game.player.x, p.y - (game.player.y - 8)) < p.r + 7) {
      hurtLocal(game, p.dmg || 2);
      p.dead = true;
    }
  }
  game.enemyProjectiles = game.enemyProjectiles.filter((p) => !p.dead);
}

export function updateDropsHost(game, dt) {
  for (const d of game.drops) {
    d.ttl -= dt;
    if (d.taken) continue;
    let taker = null;
    if (game.player && !game.player.boat && Math.hypot(d.x - game.player.x, d.y - (game.player.y - 6)) < 18) taker = 'host';
    if (!taker) {
      for (const rp of game.remotePlayers.values()) {
        if (rp.boat) continue;
        if (Math.hypot(d.x - rp.x, d.y - (rp.y - 6)) < 20) { taker = rp.id; break; }
      }
    }
    if (taker) {
      d.taken = true;
      game.giveDrop(taker, d);
    }
  }
  game.drops = game.drops.filter((d) => !d.taken && d.ttl > 0);
}

// ---------------------------------------------------------------------------
// Player attacks (local authority for host/single, request events for guests)
// ---------------------------------------------------------------------------

function dirToVec(dir) { return DIRV[dir] || DIRV.down; }

export function sweepSwordHost(game, reach, dmg, critChance, dir, px, py) {
  const v = dirToVec(dir);
  let hits = 0;
  for (const e of game.enemies) {
    if (e.dead) continue;
    const dx = e.x - px, dy = (e.y - 8) - (py - 10);
    const d = Math.hypot(dx, dy);
    if (d > reach + e.radius) continue;
    const dot = d < 1 ? 1 : (dx * v.x + dy * v.y) / d;
    if (dot < 0.05) continue;
    const crit = Math.random() < critChance;
    damageEnemy(game, e, dmg, { crit, knockX: v.x * 130, knockY: v.y * 130 });
    hits++;
    if (hits >= 6) break;
  }
  if (hits > 0) game.audio.sfx('hit');
  return hits;
}

/**
 * Run a local attack for host, single player or guest. Guests play the animation immediately
 * and send an attack event so the host applies damage to the authoritative enemies.
 */
export function performLocalAttack(game, kind) {
  if (game.state !== 'playing' || game.isLocalBlocked() || !game.player) return;
  if (game.player.boat) return;
  const p = game.profile;
  if (!p.ownedWeapons?.[kind]) {
    if (!game._warnedWeapon) game._warnedWeapon = {};
    if (!game._warnedWeapon[kind]) {
      game._warnedWeapon[kind] = true;
      game.uiToast?.(`${WEAPONS[kind].name} has not been found yet.`, 'info');
    }
    return;
  }
  const pl = game.player;
  const lvl = p.weapons[kind] || 1;
  const stats = computeStats(p);
  if (kind === 'sword') {
    if (pl.attackCd > 0) return;
    pl.attackCd = Math.max(0.24, 0.36 - lvl * 0.008);
    pl.attackT = 0.2;
    pl.attackDir = pl.dir;
    game.audio.sfx('slash');
    const crit = Math.random() < stats.critChance;
    if (game.role === 'client') {
      game.net.sendToHost({ t: 'attack', kind: 'sword', x: pl.x, y: pl.y, dir: pl.dir, dmg: swordDamage(p), crit });
    } else {
      sweepSwordHost(game, 28 + lvl * 1.5, swordDamage(p), stats.critChance, pl.dir, pl.x, pl.y);
    }
  } else if (kind === 'bow') {
    if (pl.bowCd > 0) return;
    pl.bowCd = Math.max(0.28, 0.52 - lvl * 0.018);
    pl.attackT = 0.16;
    pl.attackDir = pl.dir;
    game.audio.sfx('shoot');
    const v = dirToVec(pl.dir);
    const speed = 310 + lvl * 8;
    const crit = Math.random() < stats.critChance;
    if (game.role === 'client') {
      game.localProjectiles.push({ kind: 'arrow', x: pl.x + v.x * 8, y: pl.y - 10 + v.y * 8, vx: v.x * speed, vy: v.y * speed, ttl: 0.9 });
      game.net.sendToHost({ t: 'attack', kind: 'bow', x: pl.x, y: pl.y, dir: pl.dir, dmg: bowDamage(p), crit });
    } else {
      game.projectiles.push({ id: game.nextProjId++, kind: 'arrow', x: pl.x, y: pl.y - 10, vx: v.x * speed, vy: v.y * speed, ttl: 0.95, dmg: bowDamage(p), critChance: stats.critChance, from: 'player' });
    }
  } else if (kind === 'boomerang') {
    if (pl.boomCd > 0) return;
    pl.boomCd = Math.max(0.45, 0.9 - lvl * 0.03);
    pl.attackT = 0.18;
    pl.attackDir = pl.dir;
    game.audio.sfx('boomerang');
    const v = dirToVec(pl.dir);
    const speed = 220 + lvl * 6;
    const range = 92 + lvl * 6;
    if (game.role === 'client') {
      game.localBoomerangs.push({ x: pl.x, y: pl.y - 10, vx: v.x * speed, vy: v.y * speed, speed, dist: 0, range, state: 'out', ttl: 3.2, angle: 0 });
      game.net.sendToHost({ t: 'attack', kind: 'boomerang', x: pl.x, y: pl.y, dir: pl.dir, dmg: boomerangDamage(p), crit: false });
    } else {
      game.projectiles.push({ id: game.nextProjId++, kind: 'boomerang', x: pl.x, y: pl.y - 10, vx: v.x * speed, vy: v.y * speed, speed, dist: 0, range, state: 'out', hit: new Set(), ttl: 3.2, dmg: boomerangDamage(p), critChance: stats.critChance, from: 'player' });
    }
  }
}

/** Host-side resolution of a guest's attack request. */
export function handleClientAttackHost(game, fromId, msg) {
  const rp = game.remotePlayers.get(fromId);
  if (!rp || !msg || typeof msg !== 'object') return;
  const kind = msg.kind;
  if (!['sword', 'bow', 'boomerang'].includes(kind)) return;
  const now = performance.now() / 1000;
  game.clientAtkCd ||= new Map();
  let cd = game.clientAtkCd.get(fromId);
  if (!cd) { cd = { sword: 0, bow: 0, boomerang: 0 }; game.clientAtkCd.set(fromId, cd); }
  const minGap = kind === 'sword' ? 0.22 : kind === 'bow' ? 0.25 : 0.42;
  if (now - (cd[kind] || 0) < minGap) return;
  cd[kind] = now;
  const dmg = clamp(Number(msg.dmg) || 1, 1, 260);
  const px = Number.isFinite(msg.x) ? msg.x : rp.x;
  const py = Number.isFinite(msg.y) ? msg.y : rp.y;
  const dir = DIRS.includes(msg.dir) ? msg.dir : 'down';
  const v = dirToVec(dir);
  const crit = !!msg.crit;
  if (kind === 'sword') {
    const reach = 43;
    let hits = 0;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const dx = e.x - px, dy = (e.y - 8) - (py - 10);
      const d = Math.hypot(dx, dy);
      if (d > reach + e.radius) continue;
      const dot = d < 1 ? 1 : (dx * v.x + dy * v.y) / d;
      if (dot < 0.0) continue;
      damageEnemy(game, e, dmg, { crit, knockX: v.x * 110, knockY: v.y * 110, by: fromId });
      hits++;
      if (hits >= 5) break;
    }
  } else if (kind === 'bow') {
    let best = null;
    let bestT = Infinity;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const rx = e.x - px, ry = (e.y - 8) - (py - 10);
      const t = rx * v.x + ry * v.y;
      if (t < 0 || t > 360) continue;
      const perp = Math.abs(rx * v.y - ry * v.x);
      if (perp > e.radius + 8) continue;
      if (t < bestT) { bestT = t; best = e; }
    }
    if (best) damageEnemy(game, best, dmg, { crit, by: fromId });
  } else {
    let best = null;
    let bestD = Infinity;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const rx = e.x - px, ry = (e.y - 8) - (py - 10);
      const d = Math.hypot(rx, ry);
      if (d > 112 + e.radius) continue;
      const dot = d < 1 ? 1 : (rx * v.x + ry * v.y) / d;
      if (dot < -0.1) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) damageEnemy(game, best, dmg, { stun: 1.25, crit: false, by: fromId });
  }
}

// ---------------------------------------------------------------------------
// Snapshot / client mirroring
// ---------------------------------------------------------------------------

export function buildSnapshot(game) {
  const sc = game.scene.k === 'ow'
    ? { k: 'ow' }
    : { k: 'd', id: game.scene.id, run: game.scene.run, room: game.scene.roomIndex, cl: !!game.scene.room?.isCleared };
  const players = [{
    id: 'host', x: Math.round(game.player.x), y: Math.round(game.player.y), d: game.player.dir, m: game.player.moving,
    a: game.player.attackT > 0 ? game.player.attackDir : null, boat: game.player.boat,
    look: game.lookForProfile ? game.lookForProfile() : null, c: '#ffffff', n: game.profile.name,
  }];
  for (const rp of game.remotePlayers.values()) {
    players.push({
      id: rp.id, x: Math.round(rp.x), y: Math.round(rp.y), d: rp.dir, m: rp.moving,
      a: rp.attackT > 0 ? rp.attackDir : null, boat: rp.boat, look: rp.look, c: rp.color, n: rp.name,
    });
  }
  const vs = [];
  if (game.net.voiceOn) vs.push('host');
  if (game.clientVoice) for (const [id, v] of game.clientVoice) if (v.on) vs.push(id);
  return {
    t: 's', tm: [game.profile.day, Math.round(game.profile.hour * 100) / 100], sc, pl: players,
    en: game.enemies.filter((e) => !e.dead).map((e) => [
      e.id, e.type, Math.round(e.x), Math.round(e.y), Math.round(e.hp), e.mhp, e.dir, e.stun > 0 ? 1 : 0,
      e.boss ? 1 : 0, e.bossKind || '', e.name || '', e.elite ? 1 : 0, e.phase || 1, e.pattern || '', Math.round((e.seed || 0) * 100) / 100,
    ]),
    pr: game.enemyProjectiles.map((p) => [p.id, Math.round(p.x), Math.round(p.y), p.color || '#ff8a5a', p.r || 3, p.dmg || 2]),
    dr: game.drops.map((d) => [d.id, Math.round(d.x), Math.round(d.y), d.kind, d.val ?? 0, d.item || '']),
    fx: game.pendingFx.length ? game.pendingFx.splice(0, 40).map((f) => [Math.round(f.x), Math.round(f.y), f.text, f.color, f.ttl]) : [],
    wf: game.buildWf(),
    vs,
  };
}

export function applySnapshotClient(game, s, opts = {}) {
  if (!s || s.t !== 's') return;
  const p = game.profile;
  if (!p) return;
  if (Array.isArray(s.tm)) { p.day = s.tm[0]; p.hour = s.tm[1]; }
  let sceneChanged = false;
  const prevKey = game.scene.k === 'ow' ? 'ow' : `${game.scene.id}:${game.scene.run}:${game.scene.roomIndex}`;
  if (s.sc) {
    if (s.sc.k === 'ow') {
      if (game.scene.k !== 'ow') {
        game.scene = { k: 'ow' };
        sceneChanged = true;
        game.player.boat = false;
        game.onClientSceneChanged?.('ow');
      }
      if (opts.initial || sceneChanged) {
        // Spawn beside the host in the overworld when first joining or returning from a dungeon.
        const host = (s.pl || []).find((pl) => pl.id === 'host');
        if (host) {
          let nx = host.x - 16, ny = host.y + 12;
          if (!canWalkFoot(game.world, nx, ny) || (host.boat)) { nx = host.x; ny = host.y; }
          game.placeLocalPlayer(nx, ny);
        }
      }
    } else {
      const nextKey = `${s.sc.id}:${s.sc.run}:${s.sc.room}`;
      if (nextKey !== prevKey) {
        const d = DUNGEON_BY_ID[s.sc.id];
        if (!d) return;
        const room = generateRoom(d, s.sc.run, s.sc.room);
        room.isCleared = !!s.sc.cl;
        game.scene = { k: 'd', id: s.sc.id, run: s.sc.run, roomIndex: s.sc.room, room, cleared: !!s.sc.cl };
        sceneChanged = true;
        game.player.boat = false;
        game.placeLocalPlayer(room.entryPx.x, room.entryPx.y);
        game.localProjectiles = [];
        game.localBoomerangs = [];
        game.onClientSceneChanged?.('dungeon');
      } else if (game.scene.k === 'd' && game.scene.room) {
        const was = !!game.scene.room.isCleared;
        game.scene.room.isCleared = !!s.sc.cl;
        game.scene.cleared = !!s.sc.cl;
        if (!was && s.sc.cl) game.onClientRoomOpened?.();
      }
    }
  }

  // Remote players.
  const vs = Array.isArray(s.vs) ? s.vs : [];
  const prev = game.remotePlayers;
  const next = new Map();
  for (const pl of s.pl || []) {
    if (pl.id === game.myId) { game.myColor = pl.c || game.myColor; continue; }
    const old = prev.get(pl.id);
    const voiceOn = vs.includes(pl.id) || (pl.id === 'host' && vs.includes('host'));
    if (old && !sceneChanged && !opts.initial) {
      old.tx = pl.x; old.ty = pl.y; old.dir = pl.d; old.moving = !!pl.m;
      if (pl.a) { if (old._lastA !== pl.a || old.attackT <= 0.02) old.attackT = 0.16; }
      old._lastA = pl.a; old.boat = !!pl.boat; old.look = pl.look || old.look; old.name = pl.n || old.name;
      old.color = pl.c || old.color; old.voiceOn = voiceOn; old.connected = true;
      next.set(pl.id, old);
    } else {
      next.set(pl.id, {
        id: pl.id, name: pl.n || old?.name || 'Adventurer', look: pl.look || old?.look || null, color: pl.c || old?.color || '#6fe6ff',
        x: pl.x, y: pl.y, tx: pl.x, ty: pl.y, dir: pl.d || 'down', moving: !!pl.m, attackT: pl.a ? 0.16 : 0,
        attackDir: pl.a || null, _lastA: pl.a || null, boat: !!pl.boat, voiceOn, isHost: pl.id === 'host', connected: true, _guest: true,
      });
    }
  }
  game.remotePlayers = next;

  // Enemies.
  const prevEnemies = new Map(game.enemies.map((e) => [e.id, e]));
  const nextEnemies = [];
  for (const a of s.en || []) {
    const [id, type, x, y, hp, mhp, dir, stun, boss, bossKind, name, elite, phase, pattern, seed] = a;
    const old = prevEnemies.get(id);
    const def = ENEMIES[type];
    const base = {
      id, type, shape: boss ? 'boss' : def?.shape || 'slime', boss: !!boss, bossKind: bossKind || null,
      name: name || def?.name || 'Enemy', elite: !!elite, hp, mhp, dir: dir || 'down', phase: phase || 1, pattern: pattern || '', seed: seed || 0,
      stun: stun ? 1 : 0, stunT: stun ? Math.max(0.25, old?.stunT || 0.25) : 0, hitT: 0, dead: false, kx: 0, ky: 0, x, y, tx: x, ty: y,
    };
    if (old && !sceneChanged && !opts.initial) {
      old.tx = x; old.ty = y; old.hp = hp; old.mhp = mhp; old.dir = dir || old.dir; old.stunT = base.stunT; old.stun = base.stun;
      old.phase = base.phase; old.pattern = base.pattern; old.boss = base.boss; old.elite = base.elite; old.name = base.name;
      old.type = type; old.shape = base.shape; old.bossKind = base.bossKind;
      nextEnemies.push(old);
    } else {
      nextEnemies.push(base);
    }
  }
  game.enemies = nextEnemies;
  game.enemyProjectiles = (s.pr || []).map((a) => ({ id: a[0], x: a[1], y: a[2], color: a[3], r: a[4], dmg: a[5] || 2 }));
  game.drops = (s.dr || []).map((a) => ({ id: a[0], x: a[1], y: a[2], kind: a[3], val: a[4], item: a[5] || '' }));
  for (const f of s.fx || []) addClientFx(game, f[0], f[1], f[2], f[3], f[4]);
  if (s.wf) game.mergeWf(s.wf);
}

function addClientFx(game, x, y, text, color, ttl) {
  if (!text) return;
  game.fx.push({ x, y, text: String(text), color: color || '#fff2b0', ttl: ttl ?? 0.9, maxTtl: ttl ?? 0.9 });
  if (game.fx.length > 50) game.fx.splice(0, game.fx.length - 50);
}

export function interpolateRemotePlayers(game, dt) {
  const k = 1 - Math.exp(-13 * dt);
  for (const rp of game.remotePlayers.values()) {
    if (Number.isFinite(rp.tx)) {
      const dx = rp.tx - rp.x, dy = rp.ty - rp.y;
      if (Math.abs(dx) + Math.abs(dy) > 130) { rp.x = rp.tx; rp.y = rp.ty; }
      else { rp.x += dx * k; rp.y += dy * k; }
    }
    if (rp.attackT > 0) rp.attackT = Math.max(0, rp.attackT - dt);
    if (rp._guest && rp.attackT === 0) rp.attackDir = null;
  }
}

export function updateClientProxies(game, dt) {
  const k = 1 - Math.exp(-14 * dt);
  for (const e of game.enemies) {
    if (e.boss) {
      // Bosses move in bursts; a slightly softer interpolation keeps their charges readable.
      e.x += (e.tx - e.x) * (1 - Math.exp(-18 * dt));
      e.y += (e.ty - e.y) * (1 - Math.exp(-18 * dt));
    } else {
      e.x += (e.tx - e.x) * k;
      e.y += (e.ty - e.y) * k;
    }
    if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);
    e.stun = e.stunT > 0 ? 1 : 0;
    if (e.hitT > 0) e.hitT = Math.max(0, e.hitT - dt);
  }
  game.enemyProjectiles.forEach((p) => { p.ttl = (p.ttl || 3) - dt; });
  game.drops.forEach((d) => { d.ttl = (d.ttl || 3) - dt; });
}

/** Local guest-side projectile visuals and contact damage from mirrored enemies. */
export function updateClientLocalCombat(game, dt, blocked) {
  // Local visual arrows.
  for (const p of game.localProjectiles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.ttl -= dt;
    if (p.ttl <= 0 || projectileHitsWall(game, p.x, p.y)) p.dead = true;
    // Visual hit test against mirrored enemies (damage is resolved by the host).
    for (const e of game.enemies) {
      if (Math.hypot(p.x - e.x, p.y - (e.y - 8)) < (e.radius || 8) + 5) { p.dead = true; break; }
    }
  }
  game.localProjectiles = game.localProjectiles.filter((p) => !p.dead);
  // Local visual boomerang.
  for (const b of game.localBoomerangs) {
    b.ttl -= dt; b.angle += dt * 14;
    if (b.state === 'out') {
      b.x += b.vx * dt; b.y += b.vy * dt; b.dist += b.speed * dt;
      if (b.dist >= b.range || projectileHitsWall(game, b.x, b.y)) b.state = 'back';
    } else {
      const dx = game.player.x - b.x, dy = game.player.y - 12 - b.y;
      const len = Math.hypot(dx, dy) || 1;
      b.x += (dx / len) * b.speed * dt; b.y += (dy / len) * b.speed * dt;
      if (len < 16 || b.ttl <= 0) b.dead = true;
    }
  }
  game.localBoomerangs = game.localBoomerangs.filter((b) => !b.dead);
  if (blocked) return;
  const pl = game.player;
  // Enemy projectiles from the host snapshot.
  game.localProjHits ||= new Set();
  for (const p of game.enemyProjectiles) {
    if (game.localProjHits.has(p.id) || pl.invuln > 0 || pl.boat) continue;
    if (Math.hypot(p.x - pl.x, p.y - (pl.y - 8)) < (p.r || 3) + 7) {
      game.localProjHits.add(p.id);
      hurtLocal(game, p.dmg || 2);
    }
  }
  if (game.localProjHits.size > 120) game.localProjHits = new Set([...game.localProjHits].slice(-60));
  // Contact with mirrored enemies (excluding stunned enemies and the player's own invulnerability window).
  if (pl.invuln <= 0 && !pl.boat && game.state === 'playing') {
    for (const e of game.enemies) {
      if (e.stunT > 0) continue;
      const r = e.boss ? 15 : (ENEMIES[e.type]?.radius || 7);
      if (Math.hypot(e.x - pl.x, e.y - pl.y) < r + 6) {
        const def = ENEMIES[e.type];
        const tier = game.scene.k === 'd' ? (DUNGEON_BY_ID[game.scene.id]?.tier || 1) : 1;
        const dmg = e.boss ? 3 + Math.floor((DUNGEON_BY_ID[game.scene.id]?.tier || 1) * 0.75) : Math.max(1, (def?.dmg || 1) + Math.floor((tier - 1) * 0.3));
        hurtLocal(game, dmg);
        break;
      }
    }
  }
}

export function resetTransient(game) {
  game.enemies = [];
  game.projectiles = [];
  game.enemyProjectiles = [];
  game.localProjectiles = [];
  game.localBoomerangs = [];
  game.drops = [];
  game.fx = [];
  game.pendingFx = [];
  game.localProjHits = new Set();
}

// Keep imports referenced for upstream callers/tests.
export { DUNGEONS, BEACONS, addGear, addMaterial, addConsumable, maxHp, REGIONS, BOSS_LOOK };
