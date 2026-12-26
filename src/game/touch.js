// On-screen touch controls for phones and tablets.
// The layer is switched on only for touch devices: ?touch=1 forces it on and ?touch=0 forces it off
// (both are useful for testing on a desktop browser).

const ACTION_KEYS = {
  sword: 'j', bow: 'k', boomerang: 'r', potion: 'q', interact: 'e', fish: 'f',
  inventory: 'i', map: 'm', journal: 'l', character: 'c', chat: 't', menu: 'escape',
};
const HOLD_ACTIONS = new Set(['sword', 'bow', 'boomerang']);
const HOLD_REPEAT_MS = 170;
const DIR_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
const OVERLAY_IDS = ['modal-root', 'dialogue-root', 'fishing-root', 'creator-root'];

export function isTouchDevice() {
  try {
    const q = new URLSearchParams(location.search).get('touch');
    if (q === '1') return true;
    if (q === '0') return false;
  } catch { /* ignore */ }
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    const points = navigator.maxTouchPoints || 0;
    if (points > 0 && ('ontouchstart' in window || 'ontouchstart' in document.documentElement)) return true;
  } catch { /* ignore */ }
  return false;
}

export function setupTouchControls(game) {
  if (!isTouchDevice()) return null;
  const shell = document.getElementById('shell');
  const layer = document.getElementById('touch-controls');
  if (!shell || !layer) return null;

  document.body.classList.add('touch-mode');

  const dpad = layer.querySelector('#touch-move');
  const dirButtons = {};
  for (const key of DIR_KEYS) dirButtons[key] = layer.querySelector(`.d-${key.slice(5)}`);

  const heldDirs = new Set();            // direction keys this pad is holding down
  const repeatTimers = new Map();        // pointerId -> interval for held action buttons
  let dpadPointer = null;
  let visible = false;
  let active = false;                    // true while the layer shows and can take input

  // -------------------------------------------------------------------------
  // D-pad: follows the finger across the pad (8-way, with a small dead zone)
  // -------------------------------------------------------------------------
  const padKeysAt = (e) => {
    const r = dpad.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const dead = r.width * 0.12;
    const keys = new Set();
    if (dx < -dead) keys.add('arrowleft');
    else if (dx > dead) keys.add('arrowright');
    if (dy < -dead) keys.add('arrowup');
    else if (dy > dead) keys.add('arrowdown');
    return keys;
  };

  const setDirs = (keys) => {
    for (const key of DIR_KEYS) {
      if (keys.has(key) && !heldDirs.has(key)) {
        heldDirs.add(key);
        game.keys.add(key);
      } else if (!keys.has(key) && heldDirs.has(key)) {
        heldDirs.delete(key);
        game.keys.delete(key);
      }
      dirButtons[key]?.classList.toggle('pressed', keys.has(key));
    }
  };

  // -------------------------------------------------------------------------
  // Actions and menu buttons
  // -------------------------------------------------------------------------
  const trigger = (action) => {
    const key = ACTION_KEYS[action];
    if (!key || !active) return;
    game.onKeyPress(key);
  };

  const stopRepeat = (pointerId) => {
    const t = repeatTimers.get(pointerId);
    if (t) { clearInterval(t); repeatTimers.delete(pointerId); }
  };

  const releaseAll = () => {
    for (const id of [...repeatTimers.keys()]) stopRepeat(id);
    setDirs(new Set());
    layer.querySelectorAll('.tbtn.pressed').forEach((el) => el.classList.remove('pressed'));
    dpadPointer = null;
  };

  layer.addEventListener('contextmenu', (e) => e.preventDefault());

  // A tap on these controls must never become a "ghost click" on whatever appears under the finger
  // next (for example, the Talk button sits where a dialogue button can pop up).
  // Only the first click right after the press is swallowed; later taps on menus work as usual.
  let lastControlPress = -1e9;
  window.addEventListener('click', (e) => {
    const dt = performance.now() - lastControlPress;
    if (dt >= 0 && dt < 450) {
      lastControlPress = -1e9;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  layer.addEventListener('pointerdown', (e) => {
    lastControlPress = performance.now();
    if (!active) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('#touch-move')) {
      e.preventDefault();
      dpadPointer = e.pointerId;
      try { dpad.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setDirs(padKeysAt(e));
      return;
    }
    const btn = e.target.closest('[data-touch]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    const action = btn.dataset.touch;
    btn.classList.add('pressed');
    try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    trigger(action);
    if (HOLD_ACTIONS.has(action)) {
      const id = e.pointerId;
      stopRepeat(id);
      repeatTimers.set(id, setInterval(() => trigger(action), HOLD_REPEAT_MS));
    }
  });

  layer.addEventListener('pointermove', (e) => {
    if (!active || dpadPointer === null || e.pointerId !== dpadPointer) return;
    e.preventDefault();
    setDirs(padKeysAt(e));
  });

  const endPointer = (e) => {
    if (dpadPointer !== null && e.pointerId === dpadPointer) {
      dpadPointer = null;
      setDirs(new Set());
    }
    stopRepeat(e.pointerId);
    const btn = e.target.closest?.('[data-touch]');
    if (btn) btn.classList.remove('pressed');
    else layer.querySelectorAll('.tbtn.pressed[data-touch]').forEach((el) => el.classList.remove('pressed'));
  };
  layer.addEventListener('pointerup', endPointer);
  layer.addEventListener('pointercancel', endPointer);
  layer.addEventListener('lostpointercapture', endPointer);

  // -------------------------------------------------------------------------
  // Show / hide: only during play, and never on top of a menu, dialogue or the chat box
  // -------------------------------------------------------------------------
  const overlayOpen = () => OVERLAY_IDS.some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  });

  const sync = () => {
    const show = game.state === 'playing' && !game.chatOpen && !overlayOpen();
    if (show !== visible) {
      visible = show;
      layer.classList.toggle('hidden', !show);
      layer.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    const canPlay = show && !game.isLocalBlocked();
    if (canPlay !== active) {
      active = canPlay;
      layer.classList.toggle('disabled', !canPlay);
      if (!canPlay) releaseAll();
    }
  };

  // -------------------------------------------------------------------------
  // Size helpers: the buttons scale with the height of the game shell
  // -------------------------------------------------------------------------
  const fit = () => {
    const h = shell.clientHeight || 0;
    const w = shell.clientWidth || 0;
    const root = document.documentElement.style;
    root.setProperty('--shell-h', `${h}px`);
    layer.classList.toggle('narrow', w < 600);
  };
  if (window.ResizeObserver) {
    new ResizeObserver(fit).observe(shell);
  } else {
    window.addEventListener('resize', fit);
  }
  fit();

  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  sync();
  return { sync, releaseAll, get visible() { return visible; } };
}
