// End-to-end smoke test: solo flow plus a two-browser co-op session.
// Usage: npm run test:e2e   (expects `dist/` from `npm run build`; starts `vite preview` itself)
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOT_DIR = join(tmpdir(), 'emberleaf-shots');
const PORT = Number(process.env.EMBERLEAF_PORT || (4210 + Math.floor(Math.random() * 600)));
const URL = `http://127.0.0.1:${PORT}/`;
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean).find((p) => existsSync(p));

mkdirSync(SHOT_DIR, { recursive: true });
const results = [];
let failed = 0;
function check(name, cond, extra = '') {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
      cwd: ROOT, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const onData = (d) => {
      out += d.toString();
      if (/http:\/\/127\.0\.0\.1/.test(out)) resolve(proc);
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => { if (!/http:\/\/127\.0\.0\.1/.test(out)) reject(new Error(`preview exited ${code}: ${out}`)); });
    setTimeout(() => resolve(proc), 6000);
  });
}

async function newPage(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
  page.errors = errors;
  return page;
}

const shot = (page, name) => page.screenshot({ path: join(SHOT_DIR, `${name}.png`) });
const state = (page) => page.evaluate(() => {
  const g = window.__emberleaf;
  return g ? { state: g.state, role: g.role, scene: g.scene.k, x: g.player.x, y: g.player.y, name: g.profile?.name, remotes: g.remotePlayers.size, room: g.net.code } : null;
});

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist/index.html missing. Run `npm run build` first.');
  const server = await startServer();
  const browser = await chromium.launch({ headless: true, executablePath: CHROME || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errorsAll = [];
  try {
    // ---------------- Solo flow ----------------
    const host = await newPage(browser, 'host');
    await host.goto(URL, { waitUntil: 'load' });
    await sleep(1600);
    check('title screen visible', await host.locator('#title-screen').isVisible());
    check('continue disabled on fresh browser', await host.locator('#btn-continue').isDisabled());
    await shot(host, '01-title');

    await host.click('[data-title="new"]');
    await sleep(300);
    check('creator opens', await host.locator('.creator-card').isVisible());
    await host.fill('#creator-name', 'Tester');
    await host.click('.seg[data-c="gender"][data-value="heroine"]');
    await host.click('.chip[data-c="hairStyle"][data-value="2"]');
    await shot(host, '02-creator');
    await host.click('[data-cc="submit"]');
    await sleep(1200);
    let st = await state(host);
    check('game starts in overworld', st?.state === 'playing' && st?.scene === 'ow', JSON.stringify(st));
    check('HUD visible', await host.locator('#hud').isVisible());
    check('hero named Tester', st?.name === 'Tester');
    await shot(host, '03-world');

    // Movement.
    const x0 = (await state(host)).x;
    await host.keyboard.down('d');
    await sleep(600);
    await host.keyboard.up('d');
    const x1 = (await state(host)).x;
    check('hero moves right', x1 > x0 + 20, `${x0.toFixed(1)} -> ${x1.toFixed(1)}`);
    await host.keyboard.down('s');
    await sleep(350);
    await host.keyboard.up('s');

    // Attack + potion.
    await host.keyboard.press('j');
    await sleep(120);
    const atk = await host.evaluate(() => window.__emberleaf.player.attackT);
    check('sword attack triggers', atk > 0, `attackT=${atk}`);

    // Inventory + pause menus.
    await host.keyboard.press('i');
    await sleep(350);
    check('inventory opens', await host.locator('.inv-columns').isVisible());
    await shot(host, '04-inventory');
    await host.keyboard.press('Escape');
    await sleep(250);
    await host.keyboard.press('m');
    await sleep(500);
    check('map opens', await host.locator('#world-map').isVisible());
    await shot(host, '05-map');
    await host.keyboard.press('Escape');
    await sleep(200);
    await host.keyboard.press('Escape');
    await sleep(300);
    check('pause menu opens', await host.locator('.menu-grid').isVisible());
    await shot(host, '06-pause');
    await host.keyboard.press('Escape');
    await sleep(200);

    // Talk to the elder (scripted interaction) and advance the story.
    await host.evaluate(() => {
      const g = window.__emberleaf;
      const elder = g.world.npcs.find((n) => n.id === 'elder_emberfall');
      g.talkNpc(elder);
    });
    await sleep(250);
    check('elder dialogue opens', await host.locator('.dialogue-box').isVisible());
    await shot(host, '07-dialogue');
    await host.click('[data-dialogue-action="story"]');
    await sleep(300);
    const mainIdx = await host.evaluate(() => window.__emberleaf.profile.mainIndex);
    check('main story advances to act 2', mainIdx === 1, `mainIndex=${mainIdx}`);
    if (await host.locator('.dialogue-box').isVisible()) {
      await host.locator('[data-dialogue-action="close"]').first().click().catch(() => {});
    }
    await sleep(250);

    // Shop UI in Emberfall.
    await host.evaluate(() => {
      const g = window.__emberleaf;
      g.profile.coins = 500;
      g.openBuilding(g.world.buildings.find((b) => b.id === 'emberfall_outfitter'));
    });
    await sleep(350);
    check('outfitter shop opens', (await host.locator('.shop-list .shop-row').count()) > 0);
    await shot(host, '08-outfitter');
    await host.locator('[data-action="buy-gear"]').first().click();
    await sleep(250);
    const gearCount = await host.evaluate(() => window.__emberleaf.profile.inventory.gear.length);
    check('buying gear adds to inventory', gearCount === 2, `gear=${gearCount}`);
    await host.keyboard.press('Escape');
    await sleep(200);
    await host.evaluate(() => window.__emberleaf.openBuilding(window.__emberleaf.world.buildings.find((b) => b.id === 'emberfall_smith')));
    await sleep(350);
    await shot(host, '09-smith');
    await host.keyboard.press('Escape');
    await sleep(150);

    // ---- Town services: curio, tailor, elder hall, quest board, inn, plus boat/beacon flows ----
    await host.evaluate(() => { const g = window.__emberleaf; g.profile.coins = 900; g.openBuilding(g.world.buildings.find((b) => b.id === 'emberfall_curio')); });
    await sleep(350);
    check('curio shop opens with tabs', (await host.locator('.tabs .tab').count()) === 3);
    await shot(host, '09b-curio');
    const potions0 = await host.evaluate(() => window.__emberleaf.profile.inventory.consumables.potion || 0);
    await host.locator('[data-action="buy-consumable"]').first().click();
    await sleep(250);
    const potions1 = await host.evaluate(() => window.__emberleaf.profile.inventory.consumables.potion || 0);
    check('curio sells consumables', potions1 === potions0 + 1, `${potions0} -> ${potions1}`);
    await host.locator('[data-action="tab"][data-id="buyback"]').click();
    await sleep(200);
    check('buyback tab renders', (await host.locator('.curio-body').textContent()).includes('Buy Back'));
    await host.keyboard.press('Escape');
    await sleep(250);

    await host.evaluate(() => window.__emberleaf.openBuilding(window.__emberleaf.world.buildings.find((b) => b.id === 'emberfall_tailor')));
    await sleep(350);
    check('tailor shop opens', (await host.locator('.dye-row').count()) >= 1);
    await shot(host, '09c-tailor');
    const coinsBeforeDye = await host.evaluate(() => window.__emberleaf.profile.coins);
    await host.locator('[data-action="dye"]').nth(1).click();
    await sleep(300);
    const dyeState = await host.evaluate(() => ({ dyes: window.__emberleaf.profile.stats.dyes, coins: window.__emberleaf.profile.coins, color: window.__emberleaf.profile.inventory.gear[0].color }));
    check('tailor dyes gear for coins', dyeState.dyes === 1 && dyeState.coins === coinsBeforeDye - 15, JSON.stringify(dyeState));
    await host.locator('[data-action="appearance"]').click();
    await sleep(400);
    check('tailor opens appearance editor', await host.locator('.creator-card').isVisible());
    await host.click('.chip[data-c="hairStyle"][data-value="4"]');
    await host.click('[data-cc="submit"]');
    await sleep(450);
    const lookAfter = await host.evaluate(() => window.__emberleaf.profile.appearance.hairStyle);
    const tailorBack = (await host.locator('.dye-row').count()) >= 1;
    check('appearance change applies and returns to tailor', lookAfter === 4 && tailorBack, `hairStyle=${lookAfter} tailorBack=${tailorBack}`);
    await host.keyboard.press('Escape');
    await sleep(250);

    await host.evaluate(() => { const g = window.__emberleaf; g.openBuilding(g.world.buildings.find((b) => b.id === 'emberfall_elder')); });
    await sleep(300);
    check('elder hall panel opens', await host.locator('.elder-card').isVisible());
    await host.locator('[data-action="talk"]').click();
    await sleep(350);
    check('elder hall story button opens dialogue', await host.locator('.dialogue-box').isVisible());
    if (await host.locator('.dialogue-box').isVisible()) {
      await host.locator('[data-dialogue-action="close"]').first().click().catch(() => {});
    }
    await sleep(300);
    if (await host.locator('#dialogue-root').isVisible()) await host.keyboard.press('Escape');
    if (await host.locator('.menu-grid').isVisible()) await host.keyboard.press('Escape');
    await sleep(250);

    await host.evaluate(() => window.__emberleaf.openBoard({ id: 'emberfall', name: 'Emberfall' }));
    await sleep(350);
    check('quest board opens', (await host.locator('.board-row').count()) >= 9);
    await shot(host, '09d-board');
    await host.locator('[data-action="accept"]').first().click();
    await sleep(300);
    const activeSide = await host.evaluate(() => Object.keys(window.__emberleaf.profile.side.active).length);
    check('accepting a quest adds it to the journal', activeSide === 1, `active=${activeSide}`);
    await host.keyboard.press('Escape');
    await sleep(250);

    const hourBefore = await host.evaluate(() => window.__emberleaf.profile.hour + window.__emberleaf.profile.day * 24);
    await host.evaluate(() => window.__emberleaf.openBuilding(window.__emberleaf.world.buildings.find((b) => b.id === 'emberfall_inn')));
    await sleep(350);
    await shot(host, '09e-inn');
    await host.locator('[data-action="sleep"][data-kind="night"]').click();
    await sleep(1400);
    const hourAfter = await host.evaluate(() => window.__emberleaf.profile.hour + window.__emberleaf.profile.day * 24);
    check('sleeping at the inn passes 8 hours', Math.abs((hourAfter - hourBefore) - 8) < 0.2, `${hourBefore.toFixed(2)} -> ${hourAfter.toFixed(2)}`);
    await sleep(600);

    const travel = await host.evaluate(() => {
      const g = window.__emberleaf; const out = {};
      const dock = g.world.docks.find((d) => d.id === 'dock_saltwind') || g.world.docks[0];
      g.player.boat = false; g.player.x = dock.x; g.player.y = dock.y;
      g.launchBoat(dock);
      out.boatAfterLaunch = g.player.boat;
      out.landingSpot = !!g.findLandingSpot();
      g.tryLand();
      out.boatAfterLand = g.player.boat;
      const isle = g.world.islands.find((i) => i.id === 'isle_coral') || g.world.islands[0];
      g.player.boat = true; g.player.x = isle.x; g.player.y = isle.y + isle.radius + 12;
      const spot = g.findLandingSpot();
      out.isleSpot = !!spot;
      if (spot) g.tryLand();
      out.islands = Object.keys(g.profile.stats.islands).length;
      const b = g.world.beacons[0];
      g.player.boat = false; g.player.x = b.x + 14; g.player.y = b.y + 12;
      g.lightBeacon(b);
      out.beacons = Object.keys(g.profile.flags.beacons).length;
      const chest = g.world.chests.find((c) => c.kind !== 'island' && c.loot && c.loot.gear) || g.world.chests[0];
      const gearBefore = g.profile.inventory.gear.length;
      g.hostOpenWorldChest(chest.id, 'host');
      out.chestGear = g.profile.inventory.gear.length - gearBefore;
      out.chestOpened = !!g.profile.flags.chests[chest.id];
      g.player.x = 1808; g.player.y = 1336;
      return out;
    });
    check('boat launches and lands', travel.boatAfterLaunch === true && travel.landingSpot && travel.boatAfterLand === false, JSON.stringify(travel));
    check('boat landing on an island counts', travel.isleSpot && travel.islands >= 1, `islands=${travel.islands}`);
    check('beacons can be lit', travel.beacons === 1, `beacons=${travel.beacons}`);
    check('world chests grant loot once and stay open', travel.chestOpened && travel.chestGear === 1, JSON.stringify(travel));

    // Dungeon entry, clearing a room, going deeper, leaving.
    await host.evaluate(() => window.__emberleaf.enterDungeon('mosswick'));
    await sleep(1600);
    st = await state(host);
    const startRoom = await host.evaluate(() => ({ kind: window.__emberleaf.scene.room?.kind, idx: window.__emberleaf.scene.roomIndex }));
    check('dungeon entry room loads', st?.scene === 'd' && startRoom.idx === 0 && startRoom.kind === 'start', JSON.stringify(startRoom));
    await host.evaluate(() => window.__emberleaf.requestExitDungeon('next'));
    await sleep(1500);
    const dcount = await host.evaluate(() => window.__emberleaf.enemies.length);
    const room1Kind = await host.evaluate(() => window.__emberleaf.scene.room?.kind);
    check('second room loads with enemies', dcount > 0, `kind=${room1Kind} enemies=${dcount}`);
    await shot(host, '10-dungeon');
    // Kill everything with the sword by scripting attacks through the normal damage path.
    await host.evaluate(() => {
      const g = window.__emberleaf;
      for (const e of [...g.enemies]) {
        const m = g.player;
        e.x = m.x + 14; e.y = m.y + 4;
        m.dir = 'right';
      }
    });
    for (let i = 0; i < 6; i++) {
      await host.keyboard.press('j');
      await sleep(320);
    }
    const cleared = await host.evaluate(() => !!window.__emberleaf.scene.room.isCleared);
    check('clearing a room opens the exit', cleared, `cleared=${cleared}`);
    await sleep(100);
    await host.evaluate(() => window.__emberleaf.requestExitDungeon('next'));
    await sleep(1500);
    const roomIdx = await host.evaluate(() => window.__emberleaf.scene.roomIndex);
    check('advancing to the next room works', roomIdx === 2, `roomIndex=${roomIdx}`);
    await host.evaluate(() => window.__emberleaf.finishDungeonRun());
    await sleep(400);
    check('leaving dungeon returns to overworld', (await state(host)).scene === 'ow');

    // Fishing overlay via the engine.
    await host.evaluate(() => { const g = window.__emberleaf; g.startFishing('vale', false); });
    await sleep(500);
    check('fishing overlay opens', await host.locator('.fishing-box').isVisible());
    await shot(host, '11-fishing');
    await host.evaluate(() => { const g = window.__emberleaf; g.fishing.marker = (g.fishing.zoneStart + g.fishing.zoneEnd) / 2; g.reelFishing(); });
    await sleep(350);
    const fishCount = await host.evaluate(() => window.__emberleaf.profile.stats.fishCaught);
    check('reeling in a fish works', fishCount === 1, `fishCaught=${fishCount}`);

    // ---------------- Co-op flow ----------------
    await host.keyboard.press('Escape');
    await sleep(250);
    await host.locator('[data-action="coop"]').click();
    await sleep(250);
    await host.locator('[data-action="host"]').click();
    await host.waitForFunction(() => window.__emberleaf.role === 'host' && window.__emberleaf.net.code, null, { timeout: 20000 }).catch(() => {});
    await sleep(500);
    st = await state(host);
    const code = st?.room;
    check('host room opens with a code', st?.role === 'host' && !!code && code.length === 5, `code=${code}`);
    check('co-op modal shows room code', (await host.locator('.room-code').textContent().catch(() => '')) === code);
    await shot(host, '12-coop-host');
    // Close the host's co-op panel so the host can play (menus pause local input).
    await host.keyboard.press('Escape');
    await sleep(250);
    check('host closes co-op panel', !(await host.locator('.room-code').isVisible()));

    const guest = await newPage(browser, 'guest');
    await guest.goto(`${URL}?join=${code}`, { waitUntil: 'load' });
    await sleep(1200);
    await guest.click('[data-title="join"]');
    await sleep(400);
    const guestCreator = await guest.locator('.creator-card').isVisible();
    check('guest gets creator for room invite', guestCreator);
    await guest.fill('#creator-name', 'Guesty');
    await guest.click('[data-cc="submit"]');
    await guest.waitForFunction(() => window.__emberleaf.state === 'playing' && window.__emberleaf.role === 'client', null, { timeout: 25000 }).catch(() => {});
    await sleep(1200);
    const gst = await state(guest);
    check('guest joins the room', gst?.role === 'client' && gst?.state === 'playing', JSON.stringify(gst));
    check('guest sees the host', (gst?.remotes || 0) >= 1, `remotes=${gst?.remotes}`);
    const hostRemotes = await host.evaluate(() => [...window.__emberleaf.remotePlayers.values()].map((r) => r.name));
    check('host sees the guest', hostRemotes.includes('Guesty'), JSON.stringify(hostRemotes));
    await shot(guest, '13-coop-guest');

    // Guest movement syncs to the host.
    const hostRp0 = await host.evaluate(() => { const r = [...window.__emberleaf.remotePlayers.values()][0]; return r ? { tx: r.tx, ty: r.ty } : null; });
    await guest.keyboard.down('a');
    await sleep(900);
    await guest.keyboard.up('a');
    await sleep(500);
    const hostRp1 = await host.evaluate(() => { const r = [...window.__emberleaf.remotePlayers.values()][0]; return r ? { tx: r.tx, ty: r.ty } : null; });
    check('guest movement syncs to host', !!hostRp0 && !!hostRp1 && Math.abs(hostRp1.tx - hostRp0.tx) > 20, `${JSON.stringify(hostRp0)} -> ${JSON.stringify(hostRp1)}`);

    // Text chat both ways.
    await guest.keyboard.press('t');
    await sleep(200);
    await guest.keyboard.type('hello from guest');
    await guest.keyboard.press('Enter');
    await sleep(600);
    const hostChat = await host.evaluate(() => window.__emberleaf.chatMessages.map((m) => `${m.from || 'sys'}: ${m.text}`));
    check('guest chat reaches host', hostChat.some((l) => l.includes('Guesty: hello from guest')), JSON.stringify(hostChat.slice(-3)));
    if (await guest.locator('#chatbox').isVisible()) await guest.keyboard.press('Escape');
    await sleep(200);
    await host.evaluate(() => { window.__emberleaf.openChat(); window.__emberleaf.sendChat('welcome aboard'); window.__emberleaf.closeChat(); });
    await sleep(600);
    const guestChat = await guest.evaluate(() => window.__emberleaf.chatMessages.map((m) => `${m.from || 'sys'}: ${m.text}`));
    check('host chat reaches guest', guestChat.some((l) => l.includes('Tester: welcome aboard')), JSON.stringify(guestChat.slice(-3)));

    // Host enters a dungeon while the guest is in the party; guest should follow.
    await host.evaluate(() => window.__emberleaf.enterDungeon('mosswick'));
    await sleep(2200);
    const bothInDungeon = await Promise.all([host.evaluate(() => window.__emberleaf.scene.k), guest.evaluate(() => window.__emberleaf.scene.k)]);
    check('guest follows host into a dungeon', bothInDungeon[0] === 'd' && bothInDungeon[1] === 'd', JSON.stringify(bothInDungeon));
    await host.evaluate(() => window.__emberleaf.requestExitDungeon('next'));
    await sleep(1600);
    await shot(guest, '14-coop-dungeon');
    // Clear the room on the host and confirm the guest sees the exit open.
    for (let i = 0; i < 12; i++) {
      await host.evaluate(() => {
        const g = window.__emberleaf;
        const e = g.enemies.find((x) => !x.dead);
        if (e) { g.player.x = Math.max(40, e.x - 14); g.player.y = e.y + 4; g.player.dir = 'right'; g.player.attackCd = 0; }
      });
      await host.keyboard.press('j');
      await sleep(300);
    }
    await host.waitForFunction(() => window.__emberleaf.scene.k === 'd' && window.__emberleaf.scene.room?.isCleared, null, { timeout: 4000 }).catch(() => {});
    await sleep(700);
    const clearInfo = await Promise.all([host, guest].map((pg) => pg.evaluate(() => {
      const g = window.__emberleaf;
      return { room: g.scene.roomIndex, enemies: g.enemies.length, cleared: !!g.scene.room?.isCleared, hp: g.profile.hp, modal: g.isLocalBlocked() };
    })));
    const guestCleared = clearInfo[1].enemies === 0 && clearInfo[1].cleared;
    check('guest sees the room clear', guestCleared, JSON.stringify(clearInfo));
    await host.evaluate(() => window.__emberleaf.finishDungeonRun());
    await sleep(1800);
    const bothBack = await Promise.all([host.evaluate(() => window.__emberleaf.scene.k), guest.evaluate(() => window.__emberleaf.scene.k)]);
    check('guest returns to the overworld with the host', bothBack[0] === 'ow' && bothBack[1] === 'ow', JSON.stringify(bothBack));

    // Guest leaves the session; host keeps playing; guest can rejoin.
    await guest.keyboard.press('Escape');
    await sleep(250);
    await guest.locator('[data-action="coop"]').click();
    await sleep(250);
    await guest.locator('[data-action="leave-session"]').click();
    await sleep(700);
    const afterLeave = await Promise.all([state(guest), state(host)]);
    check('guest leaves to solo play', afterLeave[0]?.role === 'single' && afterLeave[0]?.state === 'playing', JSON.stringify(afterLeave[0]));
    check('host continues after guest leaves', afterLeave[1]?.role === 'host' && afterLeave[1]?.remotes === 0, JSON.stringify({ role: afterLeave[1]?.role, remotes: afterLeave[1]?.remotes }));

    // Rejoin with the same code.
    await guest.evaluate((c) => window.__emberleaf.joinWithCode(c), code);
    await sleep(400);
    await guest.click('[data-cc="submit"]');
    await guest.waitForFunction(() => window.__emberleaf.role === 'client' && window.__emberleaf.state === 'playing', null, { timeout: 25000 }).catch(() => {});
    await sleep(1200);
    const rejoin = await state(guest);
    const hostRemotes2 = await host.evaluate(() => window.__emberleaf.remotePlayers.size);
    check('guest can rejoin the same room', rejoin?.role === 'client' && rejoin?.state === 'playing' && hostRemotes2 === 1, JSON.stringify({ rejoin, hostRemotes2 }));

    // Host ends session.
    await host.evaluate(() => window.__emberleaf.endHostSession(false));
    await sleep(900);
    const endStates = await Promise.all([state(host), state(guest)]);
    check('host ending session returns to solo', endStates[0]?.role === 'single' && endStates[0]?.state === 'playing');
    check('guest is returned to solo when host ends', endStates[1]?.role === 'single' && endStates[1]?.state === 'playing', JSON.stringify(endStates[1]));

    // Save / continue roundtrip on the host page.
    await host.evaluate(() => window.__emberleaf.returnToTitle());
    await sleep(700);
    check('title has Continue enabled after playing', !(await host.locator('#btn-continue').isDisabled()));
    await host.click('#btn-continue');
    await sleep(900);
    const cont = await state(host);
    check('continue resumes the saved hero', cont?.state === 'playing' && cont?.name === 'Tester', JSON.stringify(cont));

    // Collect console/page errors.
    errorsAll.push(...host.errors, ...guest.errors);
    check('no page or console errors', errorsAll.length === 0, errorsAll.slice(0, 6).join(' | '));
  } catch (err) {
    failed += 1;
    console.error('E2E crashed:', err);
    results.push(`FAIL  crashed — ${err.message}`);
  } finally {
    await browser.close().catch(() => {});
    if (process.platform === 'win32') { try { spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']); } catch { /* ignore */ } }
    try { server.kill(); } catch { /* ignore */ }
  }
  console.log(`\nScreenshots: ${SHOT_DIR}`);
  console.log(failed === 0 ? `\nALL ${results.length} CHECKS PASSED` : `\n${failed} CHECK(S) FAILED of ${results.length}`);
  if (failed) process.exitCode = 1;
}

main();
