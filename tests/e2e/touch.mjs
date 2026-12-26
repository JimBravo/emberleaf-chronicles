// End-to-end check for the on-screen touch controls.
// Usage: npm run build && node tests/e2e/touch.mjs
// Opens the built game in Chrome with phone/tablet touch emulation, plays a short session with
// touch input only, and checks that the controls show up on touch devices, stay out of the HUD's way,
// and stay hidden on a desktop browser.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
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
let failed = 0;
function check(name, cond, extra = '') {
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

async function touchContext(browser, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(`console: ${m.text()}`); });
  return { ctx, page };
}

// Real touch press-and-hold through the DevTools protocol (so pointerdown/up fire like on a phone).
async function touchHold(cdp, x, y, ms) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await sleep(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function startNewGame(page) {
  await page.tap('[data-title="new"]');
  await sleep(350);
  await page.tap('[data-cc="submit"]');
  await sleep(1300);
  // Stand next to Bryn on a walkable tile so the "Press E to talk" prompt shows during the layout check.
  await page.evaluate(() => {
    const g = window.__emberleaf;
    const n = g.world.npcs.find((x) => x.name === 'Bryn') || g.world.npcs[0];
    const W = g.world.w, H = g.world.h;
    let spot = { x: n.x, y: n.y + 20 };
    for (const [ox, oy] of [[0, 20], [0, -20], [20, 0], [-20, 0], [16, 20], [-16, 20], [20, 16], [-20, 16], [0, 28], [24, 0]]) {
      const x = n.x + ox, y = n.y + oy;
      const tx = Math.floor(x / 16), ty = Math.floor(y / 16);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      if (g.world.blocked[ty * W + tx]) continue;
      spot = { x, y };
      break;
    }
    g.player.x = spot.x; g.player.y = spot.y;
    window.__brynSpot = spot;
  });
  await sleep(600);
}

// Move the hero to the open plaza south of Emberfall's centre for free walking tests.
const toPlaza = (page) => page.evaluate(() => { const g = window.__emberleaf; g.player.x = 1808; g.player.y = 1336; });

const LAYOUT = () => {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
  };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

  const hud = [];
  const add = (sel, el) => { if (el && vis(el)) hud.push({ sel, ...rect(el) }); };
  add('#hud-left', document.querySelector('#hud-left'));
  add('#hud-right', document.querySelector('#hud-right'));
  add('#hud-actions', document.querySelector('#hud-actions'));
  add('#hud-weapons', document.querySelector('#hud-weapons'));
  document.querySelectorAll('#hud-top-center > *').forEach((el) => {
    if (el.id === 'location-banner' || el.id === 'party-pill') { if (el.classList.contains('show') || el.id === 'party-pill') add(`#${el.id}`, el); return; }
    add('#hud-top-center > *', el);
  });
  const prompt = document.querySelector('#hud-prompt');
  if (prompt.classList.contains('show')) add('#hud-prompt', prompt);
  document.querySelectorAll('#hud .chatlog').forEach((el) => { if (el.classList.contains('show')) add('.chatlog', el); });
  add('#chatbox', document.querySelector('#chatbox'));

  const shell = document.querySelector('#shell').getBoundingClientRect();
  const btns = [...document.querySelectorAll('#touch-controls .tbtn')].filter(vis).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      sel: `[data-touch="${el.dataset.touch || ''}"]${el.className}`.trim(), ...rect(el),
      inside: r.left >= shell.left - 1 && r.top >= shell.top - 1 && r.right <= shell.right + 1 && r.bottom <= shell.bottom + 1,
      minSide: Math.min(r.width, r.height),
    };
  });
  const hits = [];
  for (const b of btns) for (const hEl of hud) {
    const area = overlap(b, hEl);
    if (area > 4) hits.push(`${b.sel} x ${hEl.sel} (${Math.round(area)}px²)`);
  }
  return {
    shell: { w: shell.width, h: shell.height },
    hudVisible: hud.map((x) => x.sel),
    btnCount: btns.length,
    outside: btns.filter((b) => !b.inside).map((b) => b.sel),
    tiny: btns.filter((b) => b.minSide < 26).map((b) => `${b.sel}:${Math.round(b.minSide)}`),
    hits,
  };
};

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist/index.html missing. Run `npm run build` first.');
  const server = await startServer();
  const browser = await chromium.launch({ headless: true, executablePath: CHROME || undefined });
  const errorsAll = [];
  try {
    // ---------------- Desktop: controls must stay hidden ----------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(URL, { waitUntil: 'load' });
      await sleep(1400);
      await page.click('[data-title="new"]');
      await sleep(300);
      await page.click('[data-cc="submit"]');
      await sleep(1300);
      const desktop = await page.evaluate(() => ({
        touchMode: document.body.classList.contains('touch-mode'),
        layerHidden: document.getElementById('touch-controls').classList.contains('hidden'),
        actionsShown: getComputedStyle(document.getElementById('hud-actions')).display !== 'none',
        keysShown: getComputedStyle(document.getElementById('below-shell')).display !== 'none',
        dev: !!window.__emberleaf.touch,
      }));
      check('desktop: touch layer and touch-mode stay off', !desktop.touchMode && desktop.layerHidden && !desktop.dev, JSON.stringify(desktop));
      check('desktop: keyboard HUD rows still shown', desktop.actionsShown && desktop.keysShown);
      check('desktop: no page errors', errs.length === 0, errs.join(' | '));
      await ctx.close();
    }

    // ---------------- Phone, landscape ----------------
    const land = await touchContext(browser, { width: 844, height: 390 });
    const hp = land.page;
    const cdp = await land.ctx.newCDPSession(hp);
    await hp.goto(URL, { waitUntil: 'load' });
    await sleep(1500);
    await hp.screenshot({ path: join(SHOT_DIR, 't01-title-phone.png') });
    await startNewGame(hp);

    const shown = await hp.evaluate(() => ({
      touchMode: document.body.classList.contains('touch-mode'),
      visible: !document.getElementById('touch-controls').classList.contains('hidden'),
      narrow: document.getElementById('touch-controls').classList.contains('narrow'),
      hudActions: getComputedStyle(document.getElementById('hud-actions')).display,
      hudWeapons: getComputedStyle(document.getElementById('hud-weapons')).display,
      keysBar: getComputedStyle(document.getElementById('below-shell')).display,
    }));
    check('phone: touch controls appear in play', shown.touchMode && shown.visible, JSON.stringify(shown));
    check('phone: keyboard-only HUD rows are hidden on touch', shown.hudActions === 'none' && shown.hudWeapons === 'none' && shown.keysBar === 'none');
    await hp.screenshot({ path: join(SHOT_DIR, 't02-phone-landscape.png') });

    const lay = await hp.evaluate(LAYOUT);
    check('phone landscape: controls fit inside the game shell', lay.outside.length === 0, JSON.stringify(lay.outside));
    check('phone landscape: controls are big enough to tap', lay.tiny.length === 0, JSON.stringify(lay.tiny));
    check('phone landscape: controls do not overlap the HUD', lay.hits.length === 0, `hud=${JSON.stringify(lay.hudVisible)} hits=${JSON.stringify(lay.hits)}`);
    check('phone landscape: prompt and banner were visible during the check', lay.hudVisible.includes('#hud-prompt'), JSON.stringify(lay.hudVisible));

    // Movement: hold the right arrow of the pad and check the hero walks and stops on release.
    await toPlaza(hp);
    await sleep(300);
    const right = await hp.locator('.d-right').boundingBox();
    const before = await hp.evaluate(() => window.__emberleaf.player.x);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: right.x + right.width / 2, y: right.y + right.height / 2, id: 1 }] });
    await sleep(600);
    const pressed = await hp.evaluate(() => ({ x: window.__emberleaf.player.x, pressed: document.querySelector('.d-right').classList.contains('pressed'), keys: [...window.__emberleaf.keys] }));
    await hp.screenshot({ path: join(SHOT_DIR, 't03-phone-moving.png') });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(60);
    const t60 = await hp.evaluate(() => ({ x: window.__emberleaf.player.x, keys: [...window.__emberleaf.keys] }));
    await sleep(300);
    const after = await hp.evaluate(() => ({ x: window.__emberleaf.player.x, keys: [...window.__emberleaf.keys], pressed: document.querySelector('.d-right').classList.contains('pressed') }));
    check('touch d-pad moves the hero while held', pressed.pressed && pressed.x > before + 25, `${before.toFixed(0)} -> ${pressed.x.toFixed(0)} keys=${pressed.keys}`);
    check('touch d-pad stops the hero on release', t60.keys.length === 0 && after.keys.length === 0 && !after.pressed && Math.abs(after.x - t60.x) < 1 && after.x - pressed.x < 40, `pressed=${JSON.stringify(pressed)} t60=${JSON.stringify(t60)} after=${JSON.stringify(after)}`);

    // Diagonal slide on the pad: move the finger from right to down.
    const pad = await hp.locator('#touch-move').boundingBox();
    const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx + pad.width * 0.3, y: cy, id: 2 }] });
    await sleep(120);
    const k1 = await hp.evaluate(() => [...window.__emberleaf.keys].sort());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy + pad.height * 0.3, id: 2 }] });
    await sleep(120);
    const k2 = await hp.evaluate(() => [...window.__emberleaf.keys].sort());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(120);
    const k3 = await hp.evaluate(() => [...window.__emberleaf.keys].sort());
    check('touch d-pad follows the finger across directions', k1.join() === 'arrowright' && k2.join() === 'arrowdown' && k3.length === 0, `${k1} -> ${k2} -> ${k3}`);

    // Attack button (swing) — hero faces a direction and swings.
    await hp.evaluate(() => { const g = window.__emberleaf; g.player.attackCd = 0; });
    await hp.tap('[data-touch="sword"]');
    await sleep(120);
    const atk = await hp.evaluate(() => ({ cd: window.__emberleaf.player.attackCd, t: window.__emberleaf.player.attackT }));
    check('touch Attack button swings the sword', atk.cd > 0 && atk.t > 0, JSON.stringify(atk));

    // Interact button: talk to Bryn, controls hide during dialogue, close dialogue with taps.
    await hp.evaluate(() => { const g = window.__emberleaf; g.player.x = window.__brynSpot.x; g.player.y = window.__brynSpot.y; });
    await sleep(600);
    const promptText = await hp.locator('#hud-prompt').textContent();
    await hp.tap('[data-touch="interact"]');
    await sleep(450);
    const dlg = await hp.evaluate(() => ({
      open: !document.getElementById('dialogue-root').classList.contains('hidden'),
      layerHidden: document.getElementById('touch-controls').classList.contains('hidden'),
    }));
    check('touch Interact button talks to the nearby NPC', dlg.open, `prompt="${promptText}"`);
    check('touch controls hide while dialogue is open', dlg.layerHidden);
    await hp.screenshot({ path: join(SHOT_DIR, 't04-phone-dialogue.png') });
    for (let i = 0; i < 16; i++) {
      const open = await hp.evaluate(() => !document.getElementById('dialogue-root').classList.contains('hidden'));
      if (!open) break;
      const btns = hp.locator('.dialogue-buttons button');
      if (await btns.count()) await btns.last().tap().catch(() => {});
      await sleep(220);
    }
    await sleep(350);
    const dlgClosed = await hp.evaluate(() => ({
      open: !document.getElementById('dialogue-root').classList.contains('hidden'),
      visible: !document.getElementById('touch-controls').classList.contains('hidden'),
    }));
    check('touch controls come back after dialogue closes', !dlgClosed.open && dlgClosed.visible, JSON.stringify(dlgClosed));

    // Menu button opens the pause menu; Bag opens the inventory; Map opens the world map.
    await hp.tap('#touch-menus [data-touch="menu"]');
    await sleep(450);
    const pause = await hp.evaluate(() => ({
      modal: !document.getElementById('modal-root').classList.contains('hidden'),
      layerHidden: document.getElementById('touch-controls').classList.contains('hidden'),
      title: document.querySelector('.modal-title')?.textContent || '',
    }));
    check('touch Menu button opens the pause menu', pause.modal && pause.layerHidden, JSON.stringify(pause));
    await hp.screenshot({ path: join(SHOT_DIR, 't05-phone-pause.png') });
    await hp.tap('.modal-x');
    await sleep(450);
    check('touch controls return after closing the pause menu', await hp.evaluate(() => !document.getElementById('touch-controls').classList.contains('hidden')));

    await hp.tap('#touch-menus [data-touch="inventory"]');
    await sleep(700);
    const inv = await hp.evaluate(() => ({ modal: !document.getElementById('modal-root').classList.contains('hidden'), title: document.querySelector('.modal-title')?.textContent || '' }));
    check('touch Bag button opens the inventory', inv.modal && /pack|bag|inventory/i.test(inv.title), JSON.stringify(inv));
    await hp.tap('.modal-x');
    await sleep(450);

    await hp.tap('#touch-menus [data-touch="map"]');
    await sleep(500);
    const map = await hp.evaluate(() => ({ modal: !document.getElementById('modal-root').classList.contains('hidden'), title: document.querySelector('.modal-title')?.textContent || '' }));
    check('touch Map button opens the world map', map.modal && /atlas|map/i.test(map.title), JSON.stringify(map));
    await hp.screenshot({ path: join(SHOT_DIR, 't06-phone-map.png') });
    await hp.tap('.modal-x');
    await sleep(450);

    // Held Attack button keeps swinging (each swing restarts the attack animation timer).
    const swordBtn = await hp.locator('[data-touch="sword"]').boundingBox();
    await hp.evaluate(() => {
      const g = window.__emberleaf; g.player.attackCd = 0; g.player.attackT = 0;
      window.__swings = 0; window.__lastT = -1;
      window.__swingPoll = setInterval(() => { if (g.player.attackT < window.__lastT - 0.01 && window.__lastT > 0) window.__swings += 1; window.__lastT = g.player.attackT; }, 25);
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: swordBtn.x + swordBtn.width / 2, y: swordBtn.y + swordBtn.height / 2, id: 3 }] });
    await sleep(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
    const swings = await hp.evaluate(() => { clearInterval(window.__swingPoll); return window.__swings; });
    check('holding Attack keeps swinging', swings >= 2, `swings=${swings}`);

    check('phone: no page errors', hp.errors.length === 0, hp.errors.join(' | '));
    errorsAll.push(...hp.errors);
    await land.ctx.close();

    // ---------------- Phone, portrait (narrow layout) ----------------
    const port = await touchContext(browser, { width: 390, height: 844 });
    const pp = port.page;
    await pp.goto(URL, { waitUntil: 'load' });
    await sleep(1500);
    await startNewGame(pp);
    const pstate = await pp.evaluate(() => ({
      visible: !document.getElementById('touch-controls').classList.contains('hidden'),
      narrow: document.getElementById('touch-controls').classList.contains('narrow'),
      menus: getComputedStyle(document.getElementById('touch-menus')).display,
      compact: getComputedStyle(document.getElementById('touch-menu-compact')).display,
    }));
    check('portrait: narrow layout shows the compact Menu button', pstate.visible && pstate.narrow && pstate.menus === 'none' && pstate.compact !== 'none', JSON.stringify(pstate));
    const playout = await pp.evaluate(LAYOUT);
    check('portrait: controls fit inside the game shell', playout.outside.length === 0, JSON.stringify(playout.outside));
    check('portrait: controls are big enough to tap', playout.tiny.length === 0, JSON.stringify(playout.tiny));
    check('portrait: controls do not overlap the HUD', playout.hits.length === 0, `hud=${JSON.stringify(playout.hudVisible)} hits=${JSON.stringify(playout.hits)}`);
    await pp.screenshot({ path: join(SHOT_DIR, 't07-phone-portrait.png') });
    await pp.tap('#touch-menu-compact');
    await sleep(450);
    check('portrait: compact Menu button opens the pause menu', await pp.evaluate(() => !document.getElementById('modal-root').classList.contains('hidden')));
    await pp.screenshot({ path: join(SHOT_DIR, 't08-phone-portrait-pause.png') });
    await pp.tap('.modal-x');
    await sleep(400);
    const p2 = await pp.locator('[data-touch="sword"]').boundingBox();
    const pcdp = await port.ctx.newCDPSession(pp);
    await pp.evaluate(() => { const g = window.__emberleaf; g.player.attackCd = 0; });
    await pcdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p2.x + p2.width / 2, y: p2.y + p2.height / 2, id: 1 }] });
    await sleep(80);
    await pcdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(100);
    const patk = await pp.evaluate(() => ({ cd: window.__emberleaf.player.attackCd, t: window.__emberleaf.player.attackT }));
    check('portrait: Attack button swings the sword', patk.cd > 0, JSON.stringify(patk));
    const dx0 = await pp.evaluate(() => window.__emberleaf.player.x);
    const pright = await pp.locator('.d-right').boundingBox();
    await touchHold(pcdp, pright.x + pright.width / 2, pright.y + pright.height / 2, 450);
    await sleep(250);
    const dx1 = await pp.evaluate(() => ({ x: window.__emberleaf.player.x, keys: [...window.__emberleaf.keys] }));
    check('portrait: d-pad moves the hero', dx1.x > dx0 + 15 && dx1.keys.length === 0, `${dx0.toFixed(0)} -> ${dx1.x.toFixed(0)}`);
    check('portrait: no page errors', pp.errors.length === 0, pp.errors.join(' | '));
    errorsAll.push(...pp.errors);
    await port.ctx.close();

    // ---------------- Tablet, landscape ----------------
    const tab = await touchContext(browser, { width: 1024, height: 768 });
    const tp = tab.page;
    await tp.goto(URL, { waitUntil: 'load' });
    await sleep(1500);
    await startNewGame(tp);
    const tlay = await tp.evaluate(LAYOUT);
    const tstate = await tp.evaluate(() => ({
      visible: !document.getElementById('touch-controls').classList.contains('hidden'),
      narrow: document.getElementById('touch-controls').classList.contains('narrow'),
      tracker: getComputedStyle(document.getElementById('hud-right')).display !== 'none',
    }));
    check('tablet: full menu row shown on a wide shell', tstate.visible && !tstate.narrow, JSON.stringify(tstate));
    check('tablet: controls fit inside the game shell', tlay.outside.length === 0, JSON.stringify(tlay.outside));
    check('tablet: controls are big enough to tap', tlay.tiny.length === 0, JSON.stringify(tlay.tiny));
    check('tablet: controls do not overlap the HUD (incl. journal tracker)', tlay.hits.length === 0, `hud=${JSON.stringify(tlay.hudVisible)} hits=${JSON.stringify(tlay.hits)}`);
    await tp.screenshot({ path: join(SHOT_DIR, 't09-tablet-landscape.png') });
    check('tablet: no page errors', tp.errors.length === 0, tp.errors.join(' | '));
    errorsAll.push(...tp.errors);
    await tab.ctx.close();

    // ---------------- Forced on/off switches ----------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
      const page = await ctx.newPage();
      await page.goto(`${URL}?touch=1`, { waitUntil: 'load' });
      await sleep(1200);
      await page.click('[data-title="new"]');
      await sleep(300);
      await page.click('[data-cc="submit"]');
      await sleep(1200);
      const forced = await page.evaluate(() => !document.getElementById('touch-controls').classList.contains('hidden') && document.body.classList.contains('touch-mode'));
      check('?touch=1 shows the controls on a desktop browser (testing switch)', forced);
      await page.evaluate(() => { location.search = '?touch=0'; });
      await sleep(1400);
      const off = await page.evaluate(() => document.getElementById('touch-controls').classList.contains('hidden') && !document.body.classList.contains('touch-mode'));
      check('?touch=0 hides the controls', off);
      await ctx.close();
    }
  } finally {
    await browser.close();
    if (process.platform === 'win32' && server.pid) spawn('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    else server.kill();
  }
  console.log(failed === 0 ? '\nALL TOUCH CHECKS PASSED' : `\n${failed} TOUCH CHECK(S) FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => { console.error(err); process.exit(1); });
