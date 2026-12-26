// Core UI: modal plumbing, HUD, title screen, chat, dialogue, toasts, character creator and fishing.

import {
  DEFAULT_APPEARANCE, GENDERS, HAIR_STYLES, HAIR_COLORS, SKIN_TONES, DYE_PALETTE, WEAPONS, CONSUMABLES,
} from '../data/items.js';
import { esc, formatPlaytime } from '../core/utils.js';
import { drawHeroPreview } from './render.js';

const $ = (id) => document.getElementById(id);

let modalHandler = null;
let modalOnClose = null;
let uiInitDone = false;
let hudHandler = null;
let titleHandler = null;
let uiRefs = null;
const setHTML = (el, html) => { if (el && el._last !== html) { el.innerHTML = html; el._last = html; } };

export function initUI(handlers = {}) {
  hudHandler = handlers.onHud || null;
  titleHandler = handlers.onTitle || null;
  if (uiInitDone) return;
  uiInitDone = true;
  uiRefs = {
    modalRoot: $('modal-root'), dialogueRoot: $('dialogue-root'), fishingRoot: $('fishing-root'),
    creatorRoot: $('creator-root'), title: $('title-screen'), veil: $('veil'), toastRoot: $('toast-root'),
    hud: $('hud'),
  };
  uiRefs.modalRoot.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) {
      if (e.target.closest('[data-noclose]')) return;
      closeModal();
      return;
    }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const data = { ...el.dataset };
    modalHandler?.(data.action, data, e);
  });
  uiRefs.dialogueRoot.addEventListener('click', (e) => {
    const el = e.target.closest('[data-dialogue-action]');
    if (!el) return;
    dialogueHandler?.(el.dataset.dialogueAction, el.dataset);
  });
  uiRefs.fishingRoot.addEventListener('click', (e) => {
    const el = e.target.closest('[data-fishing-action]');
    if (!el) return;
    fishingHandler?.(el.dataset.fishingAction);
  });
  document.querySelectorAll('[data-hud]').forEach((btn) => {
    btn.addEventListener('click', () => hudHandler?.(btn.dataset.hud));
  });
  document.querySelectorAll('[data-title]').forEach((btn) => {
    btn.addEventListener('click', () => titleHandler?.(btn.dataset.title));
  });
  $('chat-send')?.addEventListener('click', () => chatSendHandler?.($('chat-input')?.value || ''));
  $('chat-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); chatSendHandler?.($('chat-input')?.value || ''); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chatCloseHandler?.(); }
  });
}

export function bindHud(handler) { hudHandler = handler; }
export function bindTitle(handler) { titleHandler = handler; }

// ---------------------------------------------------------------------------
// Modal plumbing
// ---------------------------------------------------------------------------

export function showModal(innerHtml, onAction, onClose = null, opts = {}) {
  const root = uiRefs?.modalRoot || $('modal-root');
  const size = opts.size || '';
  root.innerHTML = `<div class="modal-backdrop"><div class="modal ${size}" role="document">
    <button type="button" class="modal-x" data-close aria-label="Close" title="Close (Esc)">×</button>
    ${innerHtml}
  </div></div>`;
  root.classList.remove('hidden');
  modalHandler = onAction || null;
  modalOnClose = onClose || null;
  const first = root.querySelector('[data-autofocus]');
  if (first) setTimeout(() => { try { first.focus(); } catch { /* ignore */ } }, 30);
}

export function closeModal(opts = {}) {
  const root = uiRefs?.modalRoot || $('modal-root');
  if (!root || root.classList.contains('hidden')) return;
  root.classList.add('hidden');
  root.innerHTML = '';
  const cb = modalOnClose;
  modalHandler = null;
  modalOnClose = null;
  if (!opts.silent) cb?.();
  else if (cb) { /* silent close skips the close callback (used when switching modals) */ }
}

export function isModalOpen() {
  return !($('modal-root')?.classList.contains('hidden') ?? true);
}

export function modalHead(kicker, title, sub = '') {
  return `<div class="modal-head">
    <div class="modal-kicker">${kicker}</div>
    <h2 class="modal-title">${title}</h2>
    ${sub ? `<p class="modal-sub">${sub}</p>` : ''}
  </div>`;
}

export function coinTag(profile) {
  return `<span class="coin-tag">◈ ${profile.coins.toLocaleString('en-US')} coins</span>`;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

export function setHudVisible(visible) {
  const hud = uiRefs?.hud || $('hud');
  hud.classList.toggle('hidden', !visible);
  hud.setAttribute('aria-hidden', visible ? 'false' : 'true');
}

function heartsHtml(profile) {
  const max = profile.maxHearts;
  const hp = profile.hp;
  let out = '';
  for (let i = 0; i < max; i++) {
    const cls = hp >= i * 4 + 4 ? 'full' : hp >= i * 4 + 2 ? 'half' : 'empty';
    out += `<span class="heart ${cls}"></span>`;
  }
  return out;
}

export function heroLevel(profile) {
  let lv = 1;
  for (const k of ['sword', 'bow', 'boomerang']) if (profile.ownedWeapons?.[k]) lv += (profile.weapons[k] || 1) - 1;
  lv += (profile.inventory?.gear || []).reduce((a, g) => a + (g.plus || 0), 0);
  lv += Math.max(0, profile.maxHearts - 5);
  return lv;
}

export function updateHud(vm) {
  const { profile, timeText, regionName, trackerHtml, party, roomCode, isHost } = vm;
  setHTML($('hud-name'), esc(profile.name));
  setHTML($('hud-lv'), `Lv.${heroLevel(profile)}`);
  setHTML($('hud-hearts'), heartsHtml(profile));
  $('hud-hearts')?.setAttribute('aria-label', `Health: ${Math.ceil(profile.hp / 2) / 2} of ${profile.maxHearts} hearts`);
  setHTML($('hud-coins'), `◈ ${profile.coins.toLocaleString('en-US')}`);
  setHTML($('hud-time'), esc(timeText));
  setHTML($('tracker'), trackerHtml || '');
  // Weapons strip.
  const w = profile.weapons || {};
  const owned = profile.ownedWeapons || {};
  const potions = (profile.inventory?.consumables?.potion || 0) + (profile.inventory?.consumables?.tonic || 0) + (profile.inventory?.consumables?.elixir || 0);
  const slot = (key, icon, name, keyLabel, available) => `<div class="wslot ${available ? '' : 'locked'}" title="${esc(name)}">
      <span class="wicon">${icon}</span><span class="wmeta"><b>${keyLabel}</b><i>${available ? 'Lv.' + (w[key] || 1) : '—'}</i></span></div>`;
  setHTML($('hud-weapons'), [
    slot('sword', WEAPONS.sword.icon, 'Emberleaf Blade — J to swing', 'J', owned.sword),
    slot('bow', WEAPONS.bow.icon, 'Whisperwood Bow — K to shoot', 'K', owned.bow),
    slot('boomerang', WEAPONS.boomerang.icon, 'Gale Boomerang — R to throw', 'R', owned.boomerang),
    `<div class="wslot potion" title="Quick potion (Q)"><span class="wicon">♥</span><span class="wmeta"><b>Q</b><i>×${potions}</i></span></div>`,
  ].join(''));
  // Party pill.
  const pill = $('party-pill');
  if (pill) {
    if (roomCode) {
      pill.classList.remove('hidden');
      pill.innerHTML = `<span class="dot"></span> ROOM <b>${esc(roomCode)}</b><span class="sep">·</span>${party.length} adventurer${party.length === 1 ? '' : 's'}${isHost ? ' <span class="host-tag">HOST</span>' : ''}`;
    } else {
      pill.classList.add('hidden');
    }
  }
  // Location is handled by showLocationBanner; region name unused here.
  void regionName;
}

let bannerTimer = null;
export function showLocationBanner(title, region) {
  const el = $('location-banner');
  if (!el) return;
  el.innerHTML = `<b>${esc(title)}</b><span>${esc(region || '')}</span>`;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

export function setPrompt(html) {
  const el = $('hud-prompt');
  if (!el) return;
  if (!html) { el.classList.remove('show'); el.innerHTML = ''; el._last = ''; return; }
  setHTML(el, html);
  el.classList.add('show');
}

export function setHint(html) {
  setHTML($('hud-hint'), html || '');
}

// ---------------------------------------------------------------------------
// Toasts and veil
// ---------------------------------------------------------------------------

const TOAST_ICONS = {
  info: '✦', quest: '❖', main: '♛', item: '✦', gear: '♞', coin: '◈', warn: '!', voice: '♪', coop: '☍', heart: '♥', ore: '◆',
};

export function toast(text, kind = 'info', ms = 3600) {
  const root = $('toast-root');
  if (!root) return;
  while (root.children.length >= 5) root.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.innerHTML = `<span class="toast-ico">${TOAST_ICONS[kind] || '✦'}</span><span>${esc(text)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, ms);
}

export function showVeil(text = 'Loading…') {
  const veil = $('veil');
  $('veil-text').textContent = text;
  veil.classList.remove('hidden');
}
export function hideVeil() { $('veil')?.classList.add('hidden'); }
export function setVeilText(text) { const el = $('veil-text'); if (el) el.textContent = text; }

export function fadeScreen(callback, text = '') {
  let el = document.getElementById('fade-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fade-overlay';
    $('shell').appendChild(el);
  }
  el.innerHTML = text ? `<span>${esc(text)}</span>` : '';
  el.classList.add('show');
  setTimeout(() => {
    callback?.();
    setTimeout(() => el.classList.remove('show'), 420);
  }, 520);
}

// ---------------------------------------------------------------------------
// Title
// ---------------------------------------------------------------------------

export function showTitle() {
  const t = $('title-screen');
  t?.classList.remove('hidden');
  setHudVisible(false);
  closeModal({ silent: true });
  closeDialogue();
  closeCreator(true);
}
export function hideTitle() { $('title-screen')?.classList.add('hidden'); }
export function setContinueAvailable(on) {
  const btn = $('btn-continue');
  if (btn) btn.disabled = !on;
}
export function titleNotice(text, ms = 4200) {
  const el = $('title-toast');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), ms);
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

let chatSendHandler = null;
let chatCloseHandler = null;

export function bindChat(handlers) {
  chatSendHandler = handlers.onSend || null;
  chatCloseHandler = handlers.onClose || null;
}
function safeColor(c) {
  return /^#[0-9a-fA-F]{3,8}$/.test(c || '') ? c : '#ffe7b0';
}
function chatLine(m) {
  if (m.sys) return `<div class="chat-line sys">${esc(m.text)}</div>`;
  return `<div class="chat-line"><b style="color:${safeColor(m.color)}">${esc(m.from)}</b> <span>${esc(m.text)}</span></div>`;
}
export function renderChat(messages, open = false) {
  const log = $('hud-chatlog');
  if (log) {
    const recent = messages.slice(-4);
    setHTML(log, recent.map(chatLine).join(''));
    log.classList.toggle('show', recent.length > 0 && !open);
  }
  const full = $('chatlog-full');
  if (full) {
    setHTML(full, messages.slice(-60).map(chatLine).join(''));
    full.scrollTop = full.scrollHeight;
  }
}
export function openChatBoxUI(open) {
  $('chatbox')?.classList.toggle('hidden', !open);
  if (open) {
    $('hud-chatlog')?.classList.remove('show');
    const input = $('chat-input');
    setTimeout(() => input?.focus(), 20);
    const full = $('chatlog-full');
    if (full) full.scrollTop = full.scrollHeight;
  }
}
export function clearChatInput() { const el = $('chat-input'); if (el) el.value = ''; }
export function getChatInput() { return $('chat-input')?.value || ''; }
export function isChatFocused() { return document.activeElement === $('chat-input'); }

// ---------------------------------------------------------------------------
// Dialogue box
// ---------------------------------------------------------------------------

let dialogueHandler = null;
export function showDialogue({ name, badge = '', text, buttons = [] }, onAction) {
  const root = $('dialogue-root');
  dialogueHandler = onAction || null;
  root.innerHTML = `<div class="dialogue-box">
    <div class="dialogue-head"><span class="dialogue-name">${esc(name)}</span>${badge ? `<span class="dialogue-badge">${esc(badge)}</span>` : ''}</div>
    <div class="dialogue-text">${text}</div>
    <div class="dialogue-buttons">${buttons.map((b, i) => `<button type="button" class="btn small ${b.primary ? 'primary' : ''}" data-dialogue-action="${esc(b.action)}">${esc(b.label)}</button>`).join('')}</div>
  </div>`;
  root.classList.remove('hidden');
  const first = root.querySelector('[data-dialogue-action]');
  if (first) setTimeout(() => { try { first.focus(); } catch { /* ignore */ } }, 20);
}
export function closeDialogue() {
  const root = $('dialogue-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
  dialogueHandler = null;
}
export function isDialogueOpen() { return !$('dialogue-root')?.classList.contains('hidden'); }

// ---------------------------------------------------------------------------
// Fishing mini-game overlay
// ---------------------------------------------------------------------------

let fishingHandler = null;
export function openFishingUI({ regionName, targetFish, onReel }) {
  const root = $('fishing-root');
  fishingHandler = onReel || null;
  root.innerHTML = `<div class="fishing-box">
    <div class="fishing-title">♪ ${esc(regionName)} Fishing</div>
    <div class="fishing-desc">Hook a <b>${esc(targetFish)}</b>! Stop the bobber inside the glowing strike zone.</div>
    <div class="fishing-bar" id="fishing-bar">
      <div class="fishing-zone" id="fishing-zone"></div>
      <div class="fishing-marker" id="fishing-marker"></div>
    </div>
    <div class="fishing-status" id="fishing-status">Press <kbd>Space</kbd>, <kbd>F</kbd> or <kbd>E</kbd> to reel in.</div>
    <div class="fishing-actions"><button type="button" class="btn primary" data-fishing-action="reel">Reel In!</button><button type="button" class="btn ghost" data-fishing-action="cancel">Put Rod Away</button></div>
  </div>`;
  root.classList.remove('hidden');
}
export function updateFishingUI({ marker, zoneStart, zoneEnd, status, tone }) {
  const m = $('fishing-marker'), z = $('fishing-zone'), s = $('fishing-status'), bar = $('fishing-bar');
  if (!m) return;
  m.style.left = `${Math.max(0, Math.min(100, marker))}%`;
  z.style.left = `${zoneStart}%`;
  z.style.width = `${Math.max(2, zoneEnd - zoneStart)}%`;
  if (s && status != null) s.textContent = status;
  bar?.classList.toggle('hit', tone === 'hit');
  bar?.classList.toggle('miss', tone === 'miss');
}
export function closeFishingUI() {
  const root = $('fishing-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
  fishingHandler = null;
}
export function isFishingUIOpen() { return !$('fishing-root')?.classList.contains('hidden'); }

// ---------------------------------------------------------------------------
// Character creator / appearance editor
// ---------------------------------------------------------------------------

let creatorState = null;

export function openCreator(opts = {}) {
  const look = { ...DEFAULT_APPEARANCE, ...(opts.initial || {}) };
  delete look.headId; delete look.headColor; delete look.charmId; delete look.charmColor;
  creatorState = {
    look,
    name: opts.name || '',
    dir: 'down',
    mode: opts.mode || 'create',
    title: opts.title || 'Create Your Hero',
    subtitle: opts.subtitle || 'Your legend starts with a look. Everything can be changed later at any Mirror & Thread tailor.',
    submitLabel: opts.submitLabel || 'Begin Adventure',
    onSubmit: opts.onSubmit || null,
    onCancel: opts.onCancel || null,
  };
  renderCreator();
  $('creator-root').classList.remove('hidden');
}

export function closeCreator(silent = false) {
  const root = $('creator-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
  const st = creatorState;
  creatorState = null;
  if (!silent) st?.onCancel?.();
}

function renderCreator() {
  const st = creatorState;
  if (!st) return;
  const root = $('creator-root');
  const g = GENDERS[st.look.gender] || GENDERS.hero;
  const swatchRow = (kind, list, current, attr) => list.map((it, i) => {
    const active = current === i ? 'active' : '';
    return `<button type="button" class="swatch-btn ${active}" data-c="${attr}" data-value="${i}" title="${esc(it.name)}" aria-label="${esc(it.name)}"><span class="swatch" style="background:${it.color}"></span></button>`;
  }).join('');
  const tunicRow = DYE_PALETTE.map((c) => `<button type="button" class="swatch-btn ${st.look.tunicColor === c.color ? 'active' : ''}" data-c="tunicColor" data-value="${esc(c.color)}" title="${esc(c.name)}" aria-label="${esc(c.name)}"><span class="swatch" style="background:${c.color}"></span></button>`).join('');
  root.innerHTML = `<div class="creator-backdrop">
    <div class="creator-card" role="dialog" aria-modal="true" aria-label="${esc(st.title)}">
      <div class="creator-head">
        <div>
          <div class="modal-kicker">${st.mode === 'tailor' ? 'MIRROR & THREAD' : 'A NEW LEGEND'}</div>
          <h2 class="modal-title">${esc(st.title)}</h2>
          <p class="modal-sub">${esc(st.subtitle)}</p>
        </div>
        <button type="button" class="modal-x creator-x" data-cc="cancel" aria-label="Cancel">×</button>
      </div>
      <div class="creator-grid">
        <div class="creator-preview-pane">
          <div class="preview-stage"><canvas id="creator-preview" width="176" height="204"></canvas></div>
          ${st.mode === 'create' ? `<label class="field-label" for="creator-name">Hero name</label>
          <input id="creator-name" class="text-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Wanderer" value="${esc(st.name)}" />` : `<div class="creator-role">${esc(g.name)} · ${esc(HAIR_STYLES[st.look.hairStyle] || '')}<br><span>Appearance changes are free at every tailor.</span></div>`}
          <button type="button" class="btn small" data-cc="turn">Turn Preview</button>
        </div>
        <div class="creator-options">
          <div class="option-group">
            <div class="option-label">Style</div>
            <div class="segmented">${Object.entries(GENDERS).map(([k, v]) => `<button type="button" class="seg ${st.look.gender === k ? 'active' : ''}" data-c="gender" data-value="${k}">${esc(v.name)}<small>${esc(v.label)}</small></button>`).join('')}</div>
          </div>
          <div class="option-group">
            <div class="option-label">Hair</div>
            <div class="chip-row">${HAIR_STYLES.map((h, i) => `<button type="button" class="chip ${st.look.hairStyle === i ? 'active' : ''}" data-c="hairStyle" data-value="${i}">${esc(h)}</button>`).join('')}</div>
          </div>
          <div class="option-group">
            <div class="option-label">Skin tone</div>
            <div class="swatch-row">${swatchRow('skin', SKIN_TONES, st.look.skin, 'skin')}</div>
          </div>
          <div class="option-group">
            <div class="option-label">Hair color</div>
            <div class="swatch-row">${swatchRow('hairColor', HAIR_COLORS, st.look.hairColor, 'hairColor')}</div>
          </div>
          <div class="option-group">
            <div class="option-label">Starting outfit color</div>
            <div class="swatch-row">${tunicRow}</div>
          </div>
          <div class="creator-note">Everyone starts in a simple Traveler’s Tunic. Find, buy and dye gear as you explore; your clothes and gear show on your hero in-game and in co-op.</div>
        </div>
      </div>
      <div class="creator-foot">
        <button type="button" class="btn ghost" data-cc="random">Randomize</button>
        <div class="creator-foot-right">
          <button type="button" class="btn" data-cc="cancel">Cancel</button>
          <button type="button" class="btn primary" data-cc="submit">${esc(st.submitLabel)}</button>
        </div>
      </div>
    </div>
  </div>`;
  const nameInput = $('creator-name');
  if (nameInput) {
    nameInput.addEventListener('input', () => { if (creatorState) creatorState.name = nameInput.value; });
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitCreator(); } });
  }
  const canvas = $('creator-preview');
  if (canvas) drawHeroPreview(canvas, { ...st.look, headId: undefined, charmId: undefined }, st.dir, 0);
  root.onclick = (e) => {
    const cbtn = e.target.closest('[data-c]');
    if (cbtn) {
      if (!creatorState) return;
      const key = cbtn.dataset.c, val = cbtn.dataset.value;
      if (key === 'gender') creatorState.look.gender = val;
      else if (key === 'tunicColor') creatorState.look.tunicColor = val;
      else creatorState.look[key] = Number(val);
      if (creatorState.mode === 'create' && key === 'tunicColor') { /* starter clothes follow appearance.tunicColor */ }
      renderCreator();
      return;
    }
    const cc = e.target.closest('[data-cc]');
    if (!cc) return;
    const act = cc.dataset.cc;
    if (act === 'cancel') closeCreator();
    else if (act === 'turn') {
      const dirs = ['down', 'left', 'up', 'right'];
      creatorState.dir = dirs[(dirs.indexOf(creatorState.dir) + 1) % dirs.length];
      renderCreator();
    } else if (act === 'random') {
      const pick = (n) => Math.floor(Math.random() * n);
      creatorState.look = {
        ...creatorState.look,
        gender: ['hero', 'heroine', 'neutral'][pick(3)],
        hairStyle: pick(HAIR_STYLES.length),
        skin: pick(SKIN_TONES.length),
        hairColor: pick(HAIR_COLORS.length),
        tunicColor: DYE_PALETTE[pick(DYE_PALETTE.length)].color,
      };
      renderCreator();
    } else if (act === 'submit') submitCreator();
  };
}

function submitCreator() {
  const st = creatorState;
  if (!st) return;
  const nameEl = $('creator-name');
  const name = (nameEl ? nameEl.value : st.name || '').trim().slice(0, 16) || 'Wanderer';
  const payload = { name, appearance: { ...st.look } };
  const cb = st.onSubmit;
  closeCreator(true);
  cb?.(payload);
}

export { formatPlaytime, CONSUMABLES };
