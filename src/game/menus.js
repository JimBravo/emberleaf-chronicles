// Modal screens: inventory, character, journal, map, shops, quest boards, co-op and help.

import {
  GEAR, GEAR_LIST, CONSUMABLES, MATERIALS, WEAPONS, RARITY, DYE_PALETTE, RARITY as RAR, nextUpgradeCost,
} from '../data/items.js';
import {
  computeStats, swordDamage, bowDamage, boomerangDamage, gearStats, equippedGear, findGear,
  sellValue, reforgeCost, DYE_COST, describeGear, gearLook, maxHp, SAVE_KEY,
} from './inventory.js';
import {
  TOWNS, REGIONS, DUNGEONS, RESIDENT_BY_ID, TOWN_BY_ID, BEACONS,
} from '../data/worlddata.js';
import {
  MAIN_QUESTS, SIDE_QUESTS, SIDE_QUEST_LIST, townsQuests, currentMain, objectiveText, rewardText,
  activeSideCount, MAX_ACTIVE_SIDE_QUESTS, countLitBeacons,
} from '../data/quests.js';
import { dungeonStatus, formatHour, dungeonName } from './time.js';
import { drawWorldMap, drawHeroPreview } from './render.js';
import { showModal, closeModal, modalHead, coinTag, heroLevel, toast } from './ui.js';
import { esc, formatPlaytime, clamp } from '../core/utils.js';

const BOOMERANG_PRICE = 180;

function slotIcon(slot) {
  return slot === 'head' ? '♜' : slot === 'body' ? '♞' : '✦';
}
function rarityName(id) {
  return RARITY[GEAR[id]?.rarity]?.name || 'Common';
}
function rarityStyle(id) {
  return GEAR[id]?.rarity || 'common';
}
function gearName(item, withPlus = true) {
  const def = GEAR[item.id];
  if (!def) return 'Unknown Gear';
  return `${def.name}${withPlus && item.plus ? ` +${item.plus}` : ''}`;
}
function swatch(color, extra = '') {
  return `<span class="color-dot ${extra}" style="background:${esc(color || '#777')}"></span>`;
}

function statChips(profile, item) {
  const s = gearStats(profile, item);
  const bits = [];
  if (s.def) bits.push(`<span class="stat def">Def +${s.def}</span>`);
  if (s.atk) bits.push(`<span class="stat atk">Atk +${s.atk}</span>`);
  if (s.spd) bits.push(`<span class="stat spd">Spd +${s.spd}</span>`);
  if (s.luck) bits.push(`<span class="stat luck">Luck +${s.luck}</span>`);
  return bits.join('') || '<span class="stat">No bonus</span>';
}

function weaponLevelClass(lvl) {
  return lvl >= 8 ? 'hi' : lvl >= 5 ? 'mid' : '';
}

// ---------------------------------------------------------------------------
// Pause menu
// ---------------------------------------------------------------------------

export function showPause(profile, ctx, h) {
  const inner = `${modalHead('PAUSED', 'Adventure Menu', ctx.inSession ? 'Co-op is live. The world keeps turning while this menu is open.' : 'The world waits for you.')}
    <div class="menu-grid">
      <button type="button" class="menu-tile primary-tile" data-action="resume"><span class="menu-ico">▶</span><b>Resume</b><i>Back to the adventure</i></button>
      <button type="button" class="menu-tile" data-action="inventory"><span class="menu-ico">♞</span><b>Inventory</b><i>Gear, potions & materials</i></button>
      <button type="button" class="menu-tile" data-action="character"><span class="menu-ico">☺</span><b>Hero</b><i>Stats and appearance</i></button>
      <button type="button" class="menu-tile" data-action="journal"><span class="menu-ico">❖</span><b>Journal</b><i>${activeSideCount(profile)} active side quests</i></button>
      <button type="button" class="menu-tile" data-action="map"><span class="menu-ico">✧</span><b>World Map</b><i>Towns, dungeons & islands</i></button>
      <button type="button" class="menu-tile" data-action="coop"><span class="menu-ico">☍</span><b>Co-op Party</b><i>${ctx.inSession ? 'Session & voice chat' : 'Host or join friends'}</i></button>
      <button type="button" class="menu-tile" data-action="help"><span class="menu-ico">?</span><b>How to Play</b><i>Controls and tips</i></button>
      <button type="button" class="menu-tile" data-action="save"><span class="menu-ico">▣</span><b>Save Game</b><i>Progress saves automatically</i></button>
      <button type="button" class="menu-tile danger-tile" data-action="title"><span class="menu-ico">⌂</span><b>Save & Return to Title</b><i>${ctx.inSession ? 'Leaving may end the session' : 'Your progress is saved first'}</i></button>
    </div>
    <div class="modal-foot"><span class="foot-note">Autosave is active${ctx.inSession ? ' for your own character and quests' : ''}.</span><button type="button" class="btn" data-close>Close (Esc)</button></div>`;
  showModal(inner, (action) => {
    if (action === 'resume') closeModal();
    else if (action === 'save') { h.onSave?.(); }
    else h.onMenu?.(action);
  }, h.onClose);
}

// ---------------------------------------------------------------------------
// Inventory & character
// ---------------------------------------------------------------------------

export function showInventory(profile, h) {
  const st = computeStats(profile);
  const eq = profile.equipped;
  const eqRow = (slot) => {
    const u = eq[slot];
    const item = u ? findGear(profile, u) : null;
    if (!item) {
      return `<div class="equip-row empty"><div class="equip-slot">${slotIcon(slot)}</div><div class="equip-info"><b>${slot === 'head' ? 'No headgear' : slot === 'charm' ? 'No charm' : 'No body gear'}</b><i>Empty ${slot} slot</i></div></div>`;
    }
    return `<div class="equip-row"><div class="equip-slot" style="border-color:${RARITY[rarityStyle(item.id)]?.color || '#777'}">${slotIcon(slot)}</div>
      <div class="equip-info"><b>${esc(gearName(item))}</b><i>${esc(rarityName(item.id))} · ${describeGear(item.id)}${item.plus ? ` · +${item.plus} reforge` : ''}</i></div>
      ${slot !== 'body' ? `<button type="button" class="btn tiny" data-action="unequip" data-slot="${slot}">Remove</button>` : ''}</div>`;
  };
  const equippedSet = new Set(Object.values(eq).filter(Boolean));
  const gearSorted = [...profile.inventory.gear].sort((a, b) => (equippedSet.has(b.uid) ? 1 : 0) - (equippedSet.has(a.uid) ? 1 : 0) || (GEAR[a.id]?.name || '').localeCompare(GEAR[b.id]?.name || ''));
  const gearRows = gearSorted.map((item) => {
    const def = GEAR[item.id];
    if (!def) return '';
    const isEq = equippedSet.has(item.uid);
    return `<div class="gear-row ${isEq ? 'equipped' : ''}">
      <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color || '#ddd'}">${slotIcon(def.slot)}</span>
      <span class="gear-swatch" style="background:${esc(item.color || def.color)}"></span>
      <span class="gear-main"><b>${esc(gearName(item))}</b><i>${statChips(profile, item)}</i></span>
      ${isEq ? `<span class="pill equipped-pill">${def.slot === 'body' ? 'Worn' : 'Equipped'}</span>` : `<button type="button" class="btn tiny primary" data-action="equip" data-id="${item.uid}">Equip</button>`}
    </div>`;
  }).join('') || '<div class="empty-note">Your pack is empty.</div>';
  const consumables = Object.values(CONSUMABLES).map((c) => {
    const n = profile.inventory.consumables[c.id] || 0;
    return `<div class="mat-row"><span class="mat-icon">${c.icon}</span><span class="mat-name"><b>${esc(c.name)}</b><i>${esc(c.desc)}</i></span><span class="mat-count">×${n}</span><button type="button" class="btn tiny" data-action="use" data-id="${c.id}" ${n <= 0 ? 'disabled' : ''}>Use</button></div>`;
  }).join('');
  const mats = Object.entries(profile.inventory.materials).filter(([, n]) => n > 0).sort((a, b) => (MATERIALS[a[0]]?.kind === 'fish' ? 1 : 0) - (MATERIALS[b[0]]?.kind === 'fish' ? 1 : 0) || (MATERIALS[a[0]]?.name || '').localeCompare(MATERIALS[b[0]]?.name || ''));
  const matRows = mats.map(([id, n]) => {
    const def = MATERIALS[id];
    if (!def) return '';
    return `<div class="mat-row"><span class="mat-icon">${def.kind === 'fish' ? '≈' : id === 'ember_ore' ? '◆' : '•'}</span><span class="mat-name"><b>${esc(def.name)}</b><i>${esc(def.desc)}</i></span><span class="mat-count">×${n}</span><span class="mat-price">${sellValue(id)}◈</span></div>`;
  }).join('') || '<div class="empty-note">No materials yet. Defeat monsters, fish, and open chests.</div>';

  const inner = `${modalHead('INVENTORY', `${esc(profile.name)}’s Pack`, `Coin purse: ${profile.coins} · Hero rank Lv.${heroLevel(profile)} · ${Math.ceil(profile.hp / 2) / 2}/${profile.maxHearts} hearts`)}
    <div class="stat-strip">
      <div class="stat-box"><span>Blade</span><b>${swordDamage(profile)}</b></div>
      <div class="stat-box"><span>Bow${profile.ownedWeapons.bow ? '' : ' (locked)'}</span><b>${profile.ownedWeapons.bow ? bowDamage(profile) : '—'}</b></div>
      <div class="stat-box"><span>Boomerang${profile.ownedWeapons.boomerang ? '' : ' (locked)'}</span><b>${profile.ownedWeapons.boomerang ? boomerangDamage(profile) : '—'}</b></div>
      <div class="stat-box"><span>Defense</span><b>${st.def}</b></div>
      <div class="stat-box"><span>Move speed</span><b>${Math.round(st.moveSpeed)}</b></div>
      <div class="stat-box"><span>Luck</span><b>${st.luck}</b></div>
    </div>
    <div class="inv-columns">
      <div class="inv-col">
        <h3 class="col-title">Equipped</h3>
        <div class="equip-list">${eqRow('head')}${eqRow('body')}${eqRow('charm')}</div>
        <h3 class="col-title">Consumables <small>Q uses one in the field</small></h3>
        <div class="mat-list">${consumables}</div>
      </div>
      <div class="inv-col">
        <h3 class="col-title">Gear <small>${profile.inventory.gear.length} owned</small></h3>
        <div class="gear-list scroll-list">${gearRows}</div>
        <h3 class="col-title">Materials & Fish <small>sell at Curio & Trade</small></h3>
        <div class="mat-list scroll-list short">${matRows}</div>
      </div>
    </div>
    <div class="modal-foot"><span class="foot-note">Body gear is swapped by equipping another body item. Gear can be dyed at any tailor.</span><button type="button" class="btn" data-close>Close (Esc)</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'equip') h.onEquip?.(data.id);
    else if (action === 'unequip') h.onUnequip?.(data.slot);
    else if (action === 'use') h.onUse?.(data.id);
  }, h.onClose, { size: 'wide' });
}

export function showCharacter(profile, h) {
  const st = computeStats(profile);
  const kills = Object.values(profile.stats.kills || {}).reduce((a, b) => a + b, 0);
  const completedSide = Object.keys(profile.side.completed || {}).length;
  const weaponRows = Object.entries(WEAPONS).map(([k, w]) => {
    const own = profile.ownedWeapons[k];
    const lv = profile.weapons[k] || 1;
    return `<div class="mini-row ${own ? '' : 'locked'}"><span class="mini-ico">${w.icon}</span><b>${esc(w.name)}</b><span class="mini-meta">${own ? `Lv.${lv} / 10` : 'Not found yet'}</span></div>`;
  }).join('');
  const inner = `${modalHead('HERO', esc(profile.name), `${esc(GEAR[0] ? '' : '')}Adventurer since Day 1 · Play time ${formatPlaytime(profile.stats.playtime || 0)}`)}
    <div class="char-grid">
      <div class="char-portrait">
        <canvas id="char-preview" width="176" height="204"></canvas>
        <div class="char-rank">Hero rank <b>Lv.${heroLevel(profile)}</b></div>
      </div>
      <div class="char-info">
        <div class="stat-strip compact">
          <div class="stat-box"><span>Hearts</span><b>${profile.maxHearts}</b></div>
          <div class="stat-box"><span>Defense</span><b>${st.def}</b></div>
          <div class="stat-box"><span>Attack gear</span><b>+${st.atk}</b></div>
          <div class="stat-box"><span>Luck</span><b>${st.luck}</b></div>
        </div>
        <h3 class="col-title">Weapons</h3>
        <div class="mini-list">${weaponRows}</div>
        <h3 class="col-title">Journey</h3>
        <div class="journey-grid">
          <div><span>Story acts</span><b>${Math.min(profile.mainIndex + 1, MAIN_QUESTS.length)} / ${MAIN_QUESTS.length}</b></div>
          <div><span>Side quests</span><b>${completedSide} / ${SIDE_QUEST_LIST.length}</b></div>
          <div><span>Monsters felled</span><b>${kills}</b></div>
          <div><span>Fish caught</span><b>${profile.stats.fishCaught || 0}</b></div>
          <div><span>Beacons lit</span><b>${countLitBeacons(profile)} / 6</b></div>
          <div><span>Dungeons cleared</span><b>${Object.values(profile.dungeonClears || {}).filter((d) => d.clears > 0).length} / ${DUNGEONS.length}</b></div>
          <div><span>Islands visited</span><b>${Object.keys(profile.stats.islands || {}).length} / 5</b></div>
          <div><span>Coins earned</span><b>${profile.stats.coinsEarned || 0}</b></div>
        </div>
        ${profile.finished ? '<div class="banner-success">♛ Crownbearer — you finished the main story. Emberleaf is still yours to explore.</div>' : ''}
        <div class="foot-note">Want a new look or gear color? Visit any Mirror &amp; Thread tailor in town. Appearance changes are free; dyeing gear costs a few coins.</div>
      </div>
    </div>
    <div class="modal-foot"><span class="foot-note">Appearance is saved with your character and shown to co-op partners.</span><button type="button" class="btn" data-close>Close (Esc)</button></div>`;
  showModal(inner, () => {}, h.onClose, { size: 'wide' });
  setTimeout(() => {
    const cv = document.getElementById('char-preview');
    if (cv) drawHeroPreview(cv, gearLook(profile), 'down', 0);
  }, 0);
}

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

export function showJournal(profile, h) {
  const main = currentMain(profile);
  let mainHtml = '';
  if (main) {
    const steps = main.act.steps.map((s, i) => {
      const cls = i < main.stepIndex ? 'done' : i === main.stepIndex ? 'current' : '';
      return `<li class="${cls}"><span class="step-dot">${i < main.stepIndex ? '✓' : i + 1}</span>${esc(s.text)}</li>`;
    }).join('');
    mainHtml = `<div class="main-quest-card">
      <div class="mq-kicker">MAIN STORY · ACT ${main.index + 1} OF ${MAIN_QUESTS.length}</div>
      <div class="mq-title">${esc(main.act.title)}</div>
      <p class="mq-intro">${esc(main.act.intro)}</p>
      <ol class="mq-steps">${steps}</ol>
      <div class="mq-reward">Reward: ${esc(main.act.rewardText || rewardText(main.act.reward))}</div>
    </div>`;
  } else {
    mainHtml = `<div class="main-quest-card done"><div class="mq-kicker">MAIN STORY COMPLETE</div><div class="mq-title">The Hollow Crown Is Quiet</div><p class="mq-intro">You ended the Hollow King’s reign. The roads are still open, dungeons still reset, and every side quest is still waiting.</p></div>`;
  }
  const active = Object.entries(profile.side.active || {}).map(([id, p]) => {
    const q = SIDE_QUESTS[id];
    if (!q) return '';
    return `<div class="quest-row">
      <div class="quest-info"><div class="quest-title">${esc(q.title)}</div>
      <div class="quest-obj">${esc(objectiveText(q, p))}</div>
      <div class="quest-meta"><span>${esc(TOWN_BY_ID[q.town]?.name || q.town)}</span><span class="quest-reward">◈ ${esc(rewardText(q.reward))}</span></div></div>
      <button type="button" class="btn tiny danger-outline" data-action="abandon" data-id="${esc(id)}">Abandon</button>
    </div>`;
  }).join('') || '<div class="empty-note">No active side quests. Visit a town’s Quest Board (gold star on the notice board) to accept up to 8.</div>';
  const done = Object.entries(profile.side.completed || {}).map(([id, meta]) => {
    const q = SIDE_QUESTS[id];
    if (!q) return '';
    return `<div class="done-row"><span class="done-check">✓</span><span><b>${esc(q.title)}</b><i>${esc(TOWN_BY_ID[q.town]?.name || '')} · Day ${meta.day ?? '?'}</i></span></div>`;
  }).join('') || '<div class="empty-note">Nothing completed yet.</div>';
  const inner = `${modalHead('JOURNAL', 'Quests & Deeds', `${Object.keys(profile.side.completed || {}).length} of ${SIDE_QUEST_LIST.length} side quests completed · ${activeSideCount(profile)} / ${MAX_ACTIVE_SIDE_QUESTS} active`)}
    ${mainHtml}
    <div class="journal-cols">
      <div><h3 class="col-title">Active Side Quests <small>${activeSideCount(profile)} / ${MAX_ACTIVE_SIDE_QUESTS}</small></h3><div class="quest-list">${active}</div></div>
      <div><h3 class="col-title">Completed <small>${Object.keys(profile.side.completed || {}).length}</small></h3><div class="done-list scroll-list">${done}</div></div>
    </div>
    <div class="modal-foot"><span class="foot-note">Most side quests finish automatically when their goal is met. Letter deliveries finish when you talk to the named person.</span><button type="button" class="btn" data-close>Close (Esc)</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'abandon') h.onAbandon?.(data.id);
  }, h.onClose, { size: 'wide' });
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

export function showMap(world, profile, party, h) {
  const inner = `${modalHead('WORLD MAP', 'Atlas of Emberleaf', 'Gold circles are towns. Purple diamonds are story dungeons; teal diamonds are optional dungeons. Numbers show danger tier; ★ marks a story dungeon.')}
    <div class="map-wrap">
      <canvas id="world-map" class="world-map" width="448" height="320"></canvas>
      <div class="map-legend">
        <div><span class="lg-icon town"></span> Town</div>
        <div><span class="lg-icon main"></span> Story dungeon</div>
        <div><span class="lg-icon side"></span> Optional dungeon</div>
        <div><span class="lg-icon beacon"></span> Beacon (gold = unlit, cyan = lit)</div>
        <div><span class="lg-icon spring"></span> Fairy spring</div>
        <div><span class="lg-icon camp"></span> Wayfarer camp</div>
        <div><span class="lg-icon dock"></span> Boat dock</div>
        <div><span class="lg-icon chest"></span> Unopened chest</div>
        <div><span class="lg-icon self"></span> Your position / party</div>
      </div>
    </div>
    <div class="modal-foot"><span class="foot-note">Tip: islands and outlying shores need a boat. Launch from a gold-ring dock, then press E near land to step ashore.</span><button type="button" class="btn" data-close>Close (Esc)</button></div>`;
  showModal(inner, () => {}, h.onClose, { size: 'wide' });
  setTimeout(() => {
    const cv = document.getElementById('world-map');
    if (cv) drawWorldMap(cv, world, profile, party);
  }, 0);
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

export function showOutfitter(profile, town, building, h) {
  const rows = town.outfitterStock.map((id) => {
    const def = GEAR[id];
    const owned = profile.inventory.gear.filter((g) => g.id === id).length;
    const can = profile.coins >= def.price;
    return `<div class="shop-row rarity-${def.rarity}">
      <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color}">${slotIcon(def.slot)}</span>
      <span class="gear-swatch" style="background:${def.color}"></span>
      <span class="gear-main"><b>${esc(def.name)} <em class="rarity-tag">${esc(RARITY[def.rarity]?.name)}</em></b><i>${esc(def.desc)}</i><span class="row-stats">${def.def ? `<span class="stat def">Def +${def.def}</span>` : ''}${def.atk ? `<span class="stat atk">Atk +${def.atk}</span>` : ''}${def.spd ? `<span class="stat spd">Spd +${def.spd}</span>` : ''}${def.luck ? `<span class="stat luck">Luck +${def.luck}</span>` : ''}<span class="owned-count">${owned ? `Owned ×${owned}` : 'New'}</span></span></span>
      <span class="shop-price">◈ ${def.price}</span>
      <button type="button" class="btn small primary" data-action="buy-gear" data-id="${id}" ${can ? '' : 'disabled'}>Buy</button>
    </div>`;
  }).join('');
  const inner = `${modalHead('TRAIL OUTFITTERS', `${esc(building.townName)} Outfitters`, 'Basic gear for sale. Stronger pieces come from dungeons, chests, islands and quests — or sell what you find at Curio &amp; Trade.')}
    <div class="shop-top">${coinTag(profile)}<span class="foot-note">Gear is added to your pack. Equip it from the inventory (I).</span></div>
    <div class="shop-list">${rows}</div>
    <div class="modal-foot"><span class="foot-note">Every forged piece can be improved at Ember Forge and dyed at Mirror &amp; Thread.</span><button type="button" class="btn" data-close>Leave Shop</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'buy-gear') h.onBuyGear?.(data.id);
  }, h.onClose, { size: 'wide' });
}

export function showSmith(profile, town, building, h) {
  const ore = profile.inventory.materials.ember_ore || 0;
  const weaponCards = Object.entries(WEAPONS).map(([k, w]) => {
    const own = profile.ownedWeapons[k];
    const lv = profile.weapons[k] || 1;
    const cost = nextUpgradeCost(lv);
    const dmgNow = k === 'sword' ? swordDamage(profile) : k === 'bow' ? bowDamage(profile) : boomerangDamage(profile);
    const pips = Array.from({ length: 10 }, (_, i) => `<span class="pip ${i < lv ? 'on' : ''}"></span>`).join('');
    if (!own) {
      return `<div class="weapon-card locked"><div class="weapon-head"><span class="weapon-ico">${w.icon}</span><div><b>${esc(w.name)}</b><i>Not found yet</i></div></div><div class="weapon-locked-note">Find this weapon during your adventure to unlock forging.</div></div>`;
    }
    const can = cost && profile.coins >= cost.coins && ore >= cost.ore;
    return `<div class="weapon-card">
      <div class="weapon-head"><span class="weapon-ico">${w.icon}</span><div><b>${esc(w.name)}</b><i>${esc(w.desc)}</i></div><span class="weapon-lv ${weaponLevelClass(lv)}">Lv.${lv}</span></div>
      <div class="pips">${pips}</div>
      <div class="weapon-stats"><span>Damage now <b>${dmgNow}</b></span>${cost ? `<span>Next level <b>${dmgNow + w.perLevel}</b></span>` : '<span><b>MAX LEVEL</b></span>'}</div>
      ${cost ? `<div class="weapon-cost"><span class="cost-item ${profile.coins >= cost.coins ? 'ok' : 'no'}">◈ ${cost.coins}</span>${cost.ore ? `<span class="cost-item ${ore >= cost.ore ? 'ok' : 'no'}">◆ ${cost.ore} Ember Ore</span>` : '<span class="cost-item ok">No ore needed</span>'}</div>
      <button type="button" class="btn small primary" data-action="upgrade-weapon" data-kind="${k}" ${can ? '' : 'disabled'}>${can ? 'Forge Upgrade' : 'Not Enough'}</button>` : '<div class="maxed">Fully forged.</div>'}
    </div>`;
  }).join('');
  const gear = profile.inventory.gear;
  const reforgeRows = gear.map((item) => {
    const def = GEAR[item.id];
    if (!def) return '';
    const cost = reforgeCost(item);
    const equipped = Object.values(profile.equipped).includes(item.uid);
    const can = cost && profile.coins >= cost.coins && ore >= cost.ore;
    const isMax = (item.plus || 0) >= 3;
    return `<div class="reforge-row">
      <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color}">${slotIcon(def.slot)}</span>
      <span class="gear-swatch" style="background:${esc(item.color || def.color)}"></span>
      <span class="gear-main"><b>${esc(gearName(item))}</b><i>${describeGear(item.id)} → ${describeGear(item.id)}${' '}${equipped ? '· Equipped' : ''}</i></span>
      ${isMax ? '<span class="pill max-pill">MAX +3</span>' : `<span class="shop-price">◈ ${cost.coins}${cost.ore ? ` + ◆${cost.ore}` : ''}</span><button type="button" class="btn tiny primary" data-action="reforge" data-id="${item.uid}" ${can ? '' : 'disabled'}>Reforge</button>`}
    </div>`;
  }).join('') || '<div class="empty-note">No gear to reforge yet.</div>';
  const inner = `${modalHead('EMBER FORGE', `${esc(building.townName)} Smithy`, 'Spend coins and Ember Ore to improve weapons. Weapons cap at level 10. Gear can be reforged up to +3.')}
    <div class="shop-top"><span class="coin-tag">◈ ${profile.coins.toLocaleString('en-US')} coins</span><span class="ore-tag">◆ ${ore} Ember Ore</span><span class="foot-note">Ember Ore drops from bosses and golems, and is sold in Duneveil.</span></div>
    <div class="weapon-grid">${weaponCards}</div>
    <h3 class="col-title">Reforge Gear <small>+1 Def and half an Atk per level</small></h3>
    <div class="reforge-list scroll-list short">${reforgeRows}</div>
    <div class="modal-foot"><span class="foot-note">Forging is permanent and applies in co-op too.</span><button type="button" class="btn" data-close>Leave Forge</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'upgrade-weapon') h.onUpgradeWeapon?.(data.kind);
    else if (action === 'reforge') h.onReforge?.(data.id);
  }, h.onClose, { size: 'wide' });
}

export function showTailor(profile, town, building, h) {
  const equippedSet = new Set(Object.values(profile.equipped));
  const rows = profile.inventory.gear.map((item) => {
    const def = GEAR[item.id];
    if (!def) return '';
    const isEq = equippedSet.has(item.uid);
    const can = profile.coins >= DYE_COST;
    const swatches = DYE_PALETTE.map((c) => `<button type="button" class="swatch-btn small ${item.color === c.color ? 'active' : ''}" data-action="dye" data-id="${item.uid}" data-color="${c.color}" title="${esc(c.name)} — ${DYE_COST} coins" aria-label="${esc(c.name)}" ${can ? '' : 'disabled'}><span class="swatch" style="background:${c.color}"></span></button>`).join('');
    return `<div class="dye-row">
      <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color}">${slotIcon(def.slot)}</span>
      <span class="gear-swatch" style="background:${esc(item.color || def.color)}"></span>
      <span class="gear-main"><b>${esc(gearName(item))}</b><i>${isEq ? 'Equipped · ' : ''}${describeGear(item.id)}</i></span>
      <span class="dye-swatches">${swatches}</span>
    </div>`;
  }).join('') || '<div class="empty-note">No gear to dye.</div>';
  const inner = `${modalHead('MIRROR & THREAD', `${esc(building.townName)} Tailor`, 'Change your hero’s look for free, or dye any piece of gear a new color.')}
    <div class="shop-top">${coinTag(profile)}<span class="foot-note">Appearance: gender, hair style, skin tone, hair color and outfit color. Dyeing one piece costs ${DYE_COST} coins.</span></div>
    <div class="tailor-top">
      <div class="tailor-preview"><canvas id="tailor-preview" width="132" height="156"></canvas></div>
      <div class="tailor-copy"><h3>Mirror, Mirror</h3><p>Your look is yours. Every style and color is available from the start of the game, and your choices show in co-op.</p><button type="button" class="btn primary" data-action="appearance">Change Appearance (Free)</button></div>
    </div>
    <h3 class="col-title">Dye Gear <small>${DYE_COST} coins per piece</small></h3>
    <div class="dye-list scroll-list">${rows}</div>
    <div class="modal-foot"><span class="foot-note">The starter tunic follows your outfit color until it is dyed; dyeing it later makes that dye permanent.</span><button type="button" class="btn" data-close>Leave Tailor</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'appearance') h.onAppearance?.();
    else if (action === 'dye') h.onDye?.(data.id, data.color);
  }, h.onClose, { size: 'wide' });
  setTimeout(() => {
    const cv = document.getElementById('tailor-preview');
    if (cv) drawHeroPreview(cv, gearLook(profile), 'down', 0);
  }, 0);
}

export function showCurio(profile, town, building, tab, h) {
  const activeTab = tab || 'buy';
  const tabs = `<div class="tabs">
    <button type="button" class="tab ${activeTab === 'buy' ? 'active' : ''}" data-action="tab" data-id="buy">Buy</button>
    <button type="button" class="tab ${activeTab === 'sell' ? 'active' : ''}" data-action="tab" data-id="sell">Sell</button>
    <button type="button" class="tab ${activeTab === 'buyback' ? 'active' : ''}" data-action="tab" data-id="buyback">Buy Back <span class="tab-count">${profile.buyback.length}</span></button>
  </div>`;
  let body = '';
  if (activeTab === 'buy') {
    const consumables = Object.values(CONSUMABLES).map((c) => `<div class="shop-row">
      <span class="mat-icon big">${c.icon}</span><span class="gear-main"><b>${esc(c.name)}</b><i>${esc(c.desc)}</i></span><span class="shop-price">◈ ${c.price}</span>
      <button type="button" class="btn small primary" data-action="buy-consumable" data-id="${c.id}" ${profile.coins >= c.price ? '' : 'disabled'}>Buy</button></div>`).join('');
    const gearStock = town.curioStock.filter((id) => GEAR[id]);
    const gearRows = gearStock.map((id) => {
      const def = GEAR[id];
      const owned = profile.inventory.gear.filter((g) => g.id === id).length;
      return `<div class="shop-row rarity-${def.rarity}">
        <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color}">${slotIcon(def.slot)}</span>
        <span class="gear-swatch" style="background:${def.color}"></span>
        <span class="gear-main"><b>${esc(def.name)} <em class="rarity-tag">${esc(RARITY[def.rarity]?.name)}</em></b><i>${esc(def.desc)}</i><span class="row-stats">${def.def ? `<span class="stat def">Def +${def.def}</span>` : ''}${def.atk ? `<span class="stat atk">Atk +${def.atk}</span>` : ''}${def.spd ? `<span class="stat spd">Spd +${def.spd}</span>` : ''}${def.luck ? `<span class="stat luck">Luck +${def.luck}</span>` : ''}<span class="owned-count">${owned ? `Owned ×${owned}` : 'Rare find'}</span></span></span>
        <span class="shop-price">◈ ${def.price}</span>
        <button type="button" class="btn small primary" data-action="buy-gear" data-id="${id}" ${profile.coins >= def.price ? '' : 'disabled'}>Buy</button>
      </div>`;
    }).join('');
    const specials = [];
    if (town.curioStock.includes('boomerang')) {
      specials.push(`<div class="shop-row rarity-fine">
        <span class="gear-glyph" style="color:#6fd36f">🌀</span>
        <span class="gear-main"><b>Gale Boomerang <em class="rarity-tag">Weapon</em></b><i>Stuns enemies on the way out and back. Throw with R. Upgradable at any forge.</i><span class="row-stats"><span class="stat atk">Stuns foes</span><span class="owned-count">${profile.ownedWeapons.boomerang ? 'Owned' : 'One available'}</span></span></span>
        <span class="shop-price">◈ ${BOOMERANG_PRICE}</span>
        ${profile.ownedWeapons.boomerang ? '<span class="pill equipped-pill">Owned</span>' : `<button type="button" class="btn small primary" data-action="buy-boomerang" ${profile.coins >= BOOMERANG_PRICE ? '' : 'disabled'}>Buy</button>`}
      </div>`);
    }
    if (town.curioStock.includes('ember_ore')) {
      specials.push(`<div class="shop-row rarity-rare">
        <span class="mat-icon big">◆</span>
        <span class="gear-main"><b>Ember Ore</b><i>Rare forging ore for weapon levels above 3 and gear reforging. Sold one at a time.</i><span class="row-stats"><span class="owned-count">You have ${profile.inventory.materials.ember_ore || 0}</span></span></span>
        <span class="shop-price">◈ ${MATERIALS.ember_ore.price}</span>
        <button type="button" class="btn small primary" data-action="buy-ore" ${profile.coins >= MATERIALS.ember_ore.price ? '' : 'disabled'}>Buy 1</button>
      </div>`);
    }
    body = `<h3 class="col-title">Potions & Tonics</h3><div class="shop-list">${consumables}</div>
      ${specials.length ? `<h3 class="col-title">${esc(town.name)} Specials</h3><div class="shop-list">${specials.join('')}</div>` : ''}
      ${gearRows ? `<h3 class="col-title">Rare Gear</h3><div class="shop-list">${gearRows}</div>` : ''}`;
  } else if (activeTab === 'sell') {
    const eqSet = new Set(Object.values(profile.equipped));
    const gearRows = profile.inventory.gear.filter((g) => !eqSet.has(g.uid)).map((item) => {
      const def = GEAR[item.id];
      if (!def) return '';
      const price = sellValue(item.id);
      return `<div class="shop-row">
        <span class="gear-glyph" style="color:${RARITY[def.rarity]?.color}">${slotIcon(def.slot)}</span>
        <span class="gear-swatch" style="background:${esc(item.color || def.color)}"></span>
        <span class="gear-main"><b>${esc(gearName(item))}</b><i>${describeGear(item.id)}</i></span>
        <span class="shop-price">◈ ${price}</span>
        <button type="button" class="btn small" data-action="sell-gear" data-id="${item.uid}">Sell</button>
      </div>`;
    }).join('') || '<div class="empty-note">No spare gear to sell. Unequip an item first (body tunic stays on until you equip another).</div>';
    const matRows = Object.entries(profile.inventory.materials).filter(([, n]) => n > 0).map(([id, n]) => {
      const def = MATERIALS[id];
      if (!def) return '';
      const price = sellValue(id);
      return `<div class="shop-row">
        <span class="mat-icon big">${def.kind === 'fish' ? '≈' : id === 'ember_ore' ? '◆' : '•'}</span>
        <span class="gear-main"><b>${esc(def.name)}</b><i>${esc(def.desc)}</i></span>
        <span class="mat-count">×${n}</span><span class="shop-price">◈ ${price}</span>
        <button type="button" class="btn small" data-action="sell-material" data-id="${id}">Sell 1</button>
      </div>`;
    }).join('') || '<div class="empty-note">No materials or fish in your pack.</div>';
    body = `<h3 class="col-title">Sell Spare Gear <small>40% of shop value; kept in Buy Back</small></h3><div class="shop-list">${gearRows}</div>
      <h3 class="col-title">Sell Materials & Fish</h3><div class="shop-list">${matRows}</div>`;
  } else {
    const rows = profile.buyback.map((entry, i) => `<div class="shop-row">
      <span class="mat-icon big">${entry.kind === 'gear' ? '♞' : '•'}</span>
      <span class="gear-main"><b>${esc(entry.name)}</b><i>${entry.kind === 'gear' ? `${GEAR[entry.gear.id]?.slot || 'gear'}${entry.gear.plus ? ` · +${entry.gear.plus}` : ''}${entry.gear.id === 'traveler_tunic' ? '' : ''}` : 'Material'}</i></span>
      <span class="shop-price">◈ ${entry.price}</span>
      <button type="button" class="btn small primary" data-action="buyback" data-index="${i}" ${profile.coins >= entry.price ? '' : 'disabled'}>Buy Back</button>
    </div>`).join('') || '<div class="empty-note">Nothing sold yet. Gear and materials you sell appear here so you can buy them back.</div>';
    body = `<h3 class="col-title">Buy Back <small>same price you were paid</small></h3><div class="shop-list">${rows}</div>`;
  }
  const inner = `${modalHead('CURIO & TRADE', `${esc(building.townName)} Curio & Trade`, 'Potions, rare finds, and a fair price for spare gear. Sold gear stays in Buy Back until you reclaim it.')}
    <div class="shop-top">${coinTag(profile)}<span class="foot-note">Buy Back keeps your last 20 sales.</span></div>
    ${tabs}
    <div class="curio-body scroll-list">${body}</div>
    <div class="modal-foot"><span class="foot-note">Selling gear does not remove it from Buy Back. Equipped items cannot be sold.</span><button type="button" class="btn" data-close>Leave Shop</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'tab') h.onTab?.(data.id);
    else if (action === 'buy-gear') h.onBuyGear?.(data.id);
    else if (action === 'buy-consumable') h.onBuyConsumable?.(data.id);
    else if (action === 'buy-boomerang') h.onBuyBoomerang?.();
    else if (action === 'buy-ore') h.onBuyOre?.();
    else if (action === 'sell-gear') h.onSellGear?.(data.id);
    else if (action === 'sell-material') h.onSellMaterial?.(data.id);
    else if (action === 'buyback') h.onBuyback?.(Number(data.index));
  }, h.onClose, { size: 'wide' });
}

// ---------------------------------------------------------------------------
// Inn, quest board, elder
// ---------------------------------------------------------------------------

export function showInn(profile, town, building, h) {
  const night = town.innCost, long = town.longRestCost;
  const inner = `${modalHead('WAYFARER’S REST', `${esc(building.townName)} Inn`, 'A soft bed, a warm bowl of stew, and a safe place to let the hours pass.')}
    <div class="inn-art"><span>☾</span><span>☼</span><span>♨</span></div>
    <div class="inn-options">
      <div class="inn-option"><div><b>Sleep One Night</b><i>+8 in-game hours · fully restores hearts · monsters and shops refresh. Costs ${night} coins.</i></div><button type="button" class="btn primary" data-action="sleep" data-kind="night" ${profile.coins >= night ? '' : 'disabled'}>Sleep · ◈ ${night}</button></div>
      <div class="inn-option"><div><b>Long Retreat</b><i>+72 in-game hours (3 days) · fully restores hearts · lets cleared dungeons reset. Costs ${long} coins.</i></div><button type="button" class="btn primary" data-action="sleep" data-kind="long" ${profile.coins >= long ? '' : 'disabled'}>Long Retreat · ◈ ${long}</button></div>
    </div>
    <div class="inn-note">Cleared dungeons restock and their bosses return after 3 in-game days (72 hours). The Dungeon Journal at the door shows each dungeon’s timer. In co-op, sleeping advances the shared clock for everyone.</div>
    <div class="modal-foot"><span class="foot-note">${coinTag(profile)}</span><button type="button" class="btn" data-close>Not Now</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'sleep') h.onSleep?.(data.kind);
  }, h.onClose);
}

export function showBoard(profile, town, h) {
  const quests = townsQuests(town.id);
  const activeCount = activeSideCount(profile);
  const cards = quests.map((q) => {
    const status = profile.side.completed[q.id] ? 'completed' : profile.side.active[q.id] ? 'active' : 'available';
    const prog = profile.side.active[q.id];
    const giver = RESIDENT_BY_ID[q.giver];
    return `<div class="board-row ${status}">
      <div class="board-info">
        <div class="quest-title">${esc(q.title)} ${q.trial ? '<span class="trial-tag">TRIAL · HEART CONTAINER</span>' : ''}</div>
        <div class="quest-obj">${esc(status === 'active' ? objectiveText(q, prog) : q.flavor)}</div>
        <div class="quest-meta"><span>Posted by ${esc(giver?.name || 'a resident')}</span><span class="quest-reward">Reward: ${esc(rewardText(q.reward))}</span></div>
      </div>
      ${status === 'completed' ? '<span class="pill done-pill">Completed</span>' : status === 'active' ? '<span class="pill active-pill">In Journal</span>' : `<button type="button" class="btn small primary" data-action="accept" data-id="${esc(q.id)}" ${activeCount >= MAX_ACTIVE_SIDE_QUESTS ? 'disabled' : ''}>Accept</button>`}
    </div>`;
  }).join('');
  const inner = `${modalHead('QUEST BOARD', `${esc(town.name)} Notices`, `Active side quests: ${activeCount} / ${MAX_ACTIVE_SIDE_QUESTS}. Most quests complete automatically the moment their goal is met.`)}
    <div class="board-region-note">${esc(REGIONS[town.region]?.name)} — ${esc(REGIONS[town.region]?.desc || '')}</div>
    <div class="board-list scroll-list">${cards}</div>
    <div class="modal-foot"><span class="foot-note">Trials reward a Heart Container. Letter deliveries finish when you talk to the named resident in another town.</span><button type="button" class="btn" data-close>Step Away</button></div>`;
  showModal(inner, (action, data) => {
    if (action === 'accept') h.onAccept?.(data.id);
  }, h.onClose, { size: 'wide' });
}

export function showElder(profile, h) {
  const main = currentMain(profile);
  let body = '';
  if (main) {
    const steps = main.act.steps.map((s, i) => `<li class="${i < main.stepIndex ? 'done' : i === main.stepIndex ? 'current' : ''}"><span class="step-dot">${i < main.stepIndex ? '✓' : i + 1}</span>${esc(s.text)}</li>`).join('');
    body = `<div class="elder-card">
      <div class="mq-kicker">ACT ${main.index + 1} OF ${MAIN_QUESTS.length}</div>
      <div class="mq-title">${esc(main.act.title)}</div>
      <p class="mq-intro">${esc(main.act.intro)}</p>
      <ol class="mq-steps">${steps}</ol>
      <div class="mq-reward">Reward: ${esc(main.act.rewardText || rewardText(main.act.reward))}</div>
    </div>`;
  } else {
    body = `<div class="elder-card"><div class="mq-title">The Crown Is Quiet</div><p class="mq-intro">Elder Maren smiles at you over the hearth. “You did what no army could. Rest, wander, and let the roads remember peace.”</p></div>`;
  }
  const inner = `${modalHead('ELDER HALL', 'Elder Maren', 'Keeper of Emberfall’s hearth and the last person who remembers the Hollow King’s first war.')}
    ${body}
    <div class="modal-foot"><button type="button" class="btn" data-close>Leave</button>${main ? '<button type="button" class="btn primary" data-action="talk">Continue the Story</button>' : ''}</div>`;
  showModal(inner, (action) => {
    if (action === 'talk') h.onTalk?.();
  }, h.onClose, { size: 'wide' });
}

// ---------------------------------------------------------------------------
// Co-op, join, help, ending
// ---------------------------------------------------------------------------

export function showJoin(h) {
  const inner = `${modalHead('CO-OP', 'Join With a Game Code', 'Ask the host for their 5-character room code. You can join during their game, and leave whenever you like.')}
    <div class="join-box">
      <label class="field-label" for="join-code">Room code</label>
      <input id="join-code" class="text-input code-input" type="text" maxlength="7" autocomplete="off" spellcheck="false" placeholder="ABC12" data-autofocus />
      <div class="foot-note">If you arrived from an invite link, the code is filled in for you.</div>
      <button type="button" class="btn primary big" data-action="join">Join Adventure</button>
    </div>
    <div class="modal-foot"><span class="foot-note">The host must stay in the game for the room to stay open.</span><button type="button" class="btn" data-close>Cancel</button></div>`;
  showModal(inner, (action) => {
    if (action === 'join') {
      const code = document.getElementById('join-code')?.value || '';
      h.onJoin?.(code);
    }
  }, h.onClose);
  setTimeout(() => {
    const inp = document.getElementById('join-code');
    if (inp) {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); h.onJoin?.(inp.value || ''); }
      });
      inp.focus();
    }
  }, 30);
}

export function showCoop(opts, h) {
  const { code, shareUrl, party = [], isHost, isClient, status, voice = { on: false, muted: false, heard: 0 }, voiceSupported = true } = opts;
  let body = '';
  if (!isHost && !isClient) {
    body = `<div class="coop-intro">
      <div class="coop-spot"><span>☍</span><b>Adventure Together</b><i>Play solo, or open your world to up to 3 friends. They can join mid-game and leave at any time.</i></div>
      <div class="coop-actions">
        <button type="button" class="btn primary big" data-action="host">Host a Session</button>
        <button type="button" class="btn big" data-action="join">Join With Code</button>
      </div>
      <div class="coop-facts">
        <div><b>Drop-in</b><span>Friends join with your 5-character code while you play.</span></div>
        <div><b>Drop-out</b><span>Guests can leave at any point. The host keeps playing.</span></div>
        <div><b>Text chat</b><span>Press T, type, press Enter. Messages show in the corner.</span></div>
        <div><b>Voice chat</b><span>Optional push-to-join voice in the browser with mic permission.</span></div>
      </div>
      <div class="foot-note">The host’s game runs the shared world: enemies, loot, dungeons and the clock. Each adventurer keeps their own gear, quests and story progress. Room signals use the public PeerJS service; a direct connection needs no account.</div>
    </div>`;
  } else {
    const roleLine = isHost ? 'You are the host' : 'You are a guest';
    const members = party.map((p) => `<div class="party-row ${p.self ? 'self' : ''}">
      <span class="party-color" style="background:${esc(p.color || '#fff')}"></span>
      <span class="party-name"><b>${esc(p.name)}${p.self ? ' (you)' : ''}</b><i>${p.isHost ? 'Host' : 'Adventurer'}${p.isClient ? ' · connected' : ''}</i></span>
      ${p.voice ? '<span class="voice-on">♪ voice</span>' : ''}
    </div>`).join('');
    body = `<div class="coop-live">
      <div class="room-code-box">
        <div class="room-label">GAME CODE</div>
        <div class="room-code">${esc(code || '—')}</div>
        ${isHost ? '<div class="room-buttons"><button type="button" class="btn small primary" data-action="copy-code">Copy Code</button><button type="button" class="btn small" data-action="copy-link">Copy Invite Link</button></div>' : ''}
        <div class="room-url">${esc(shareUrl || '')}</div>
      </div>
      <div class="party-box">
        <h3 class="col-title">${roleLine} · ${party.length} in the party</h3>
        <div class="party-list">${members}</div>
        <div class="voice-box">
          <div class="voice-head"><b>Voice Chat</b><span class="voice-state">${voice.on ? (voice.muted ? 'Microphone muted' : 'Microphone on') + ` · hearing ${voice.heard}${voice.heard === 1 ? ' person' : ' people'}` : 'Voice is off'}</span></div>
          ${voiceSupported
            ? (voice.on
              ? `<button type="button" class="btn small" data-action="mute">${voice.muted ? 'Unmute Mic' : 'Mute Mic'}</button><button type="button" class="btn small danger-outline" data-action="voice-off">Turn Voice Off</button>`
              : '<button type="button" class="btn small primary" data-action="voice-on">Turn Voice On</button>')
            : '<span class="foot-note">Voice chat needs HTTPS (or localhost) and microphone permission. Text chat always works.</span>'}
        </div>
        <div class="foot-note">${isHost ? 'Guests can join at any time with this code. Ending the session returns everyone to solo play.' : 'Leaving returns you to your own solo world. You can rejoin later with the same code while the host stays.'}</div>
      </div>
    </div>
    ${status ? `<div class="coop-status">${esc(status)}</div>` : ''}`;
  }
  const foot = isHost
    ? '<button type="button" class="btn danger-outline" data-action="end-session">End Session</button><button type="button" class="btn" data-close>Close</button>'
    : isClient
      ? '<button type="button" class="btn danger-outline" data-action="leave-session">Leave Session</button><button type="button" class="btn" data-close>Close</button>'
      : '<button type="button" class="btn" data-close>Close</button>';
  const inner = `${modalHead('CO-OP PARTY', code && (isHost || isClient) ? `Room ${esc(code)}` : 'Adventure Together', code && (isHost || isClient) ? 'Share the code. Friends join from the title screen or the menu with “Join With Code”.' : 'Optional co-op for 1–4 adventurers.')}
    ${body}
    <div class="modal-foot"><span class="foot-note">${isHost || isClient ? `In-game text chat: press T.` : ''}</span><div class="foot-buttons">${foot}</div></div>`;
  showModal(inner, (action) => {
    h[action]?.();
  }, h.onClose, { size: 'wide' });
}

export function showHelp(h) {
  const inner = `${modalHead('HOW TO PLAY', 'Adventurer’s Primer', 'A classic top-down action-adventure. Explore, fight, fish, sail, forge and grow stronger.')}
    <div class="help-grid">
      <div class="help-card"><h3>Controls</h3>
        <div class="keyrow"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / Arrow keys <span>Move</span></div>
        <div class="keyrow"><kbd>J</kbd> or <kbd>Z</kbd> <span>Swing Emberleaf Blade</span></div>
        <div class="keyrow"><kbd>K</kbd> or <kbd>X</kbd> <span>Shoot Whisperwood Bow (once found)</span></div>
        <div class="keyrow"><kbd>R</kbd> <span>Throw Gale Boomerang (once found)</span></div>
        <div class="keyrow"><kbd>E</kbd> or <kbd>Enter</kbd> <span>Interact, talk, enter buildings</span></div>
        <div class="keyrow"><kbd>Q</kbd> <span>Drink best potion</span></div>
        <div class="keyrow"><kbd>F</kbd> <span>Fish from a boat</span></div>
        <div class="keyrow"><kbd>I</kbd> <span>Inventory</span> <kbd>M</kbd> <span>Map</span> <kbd>L</kbd> <span>Journal</span></div>
        <div class="keyrow"><kbd>C</kbd> <span>Hero</span> <kbd>T</kbd> <span>Chat</span> <kbd>Esc</kbd> <span>Menu / close</span></div>
      </div>
      <div class="help-card"><h3>Tips</h3>
        <ul class="tip-list">
          <li><b>Towns:</b> Inn (sleep), Outfitters (basic gear), Ember Forge (weapon upgrades + reforging), Mirror &amp; Thread (appearance + dye), Curio &amp; Trade (potions, rare gear, sell &amp; buy back), Elder Hall, Quest Board.</li>
          <li><b>Gold star boards</b> in every town post 9 side quests. You can hold 8 active side quests at once.</li>
          <li><b>Dungeons</b> seal each room until its guardians fall. Bosses guard epic gear. A cleared dungeon restocks after 3 in-game days (72 hours); the door shows its timer.</li>
          <li><b>Sleep</b> at an inn for 8 hours or a 3-day retreat. Camps offer a free 8-hour rest with partial healing.</li>
          <li><b>Boats:</b> at a dock press E to launch. Sail with WASD; press E beside land to step ashore. Fish from the boat with F. Five islands hide treasure.</li>
          <li><b>Fishing:</b> press E at a ripple or F on a boat, then press Space / F / E when the bobber crosses the ember zone.</li>
          <li><b>Touch screens:</b> on a phone or tablet an on-screen pad and buttons appear: the pad moves, J attacks, K bows, R throws, E interacts, Q drinks a potion, F fishes, and the bottom row opens the menus. Each button shows the same key letter that the prompts mention.</li>
          <li><b>Forge:</b> upgrades use coins, and from level 3 upward also Ember Ore. Sell unwanted finds to afford the next upgrade.</li>
          <li><b>Co-op:</b> Host from this menu at any time. Friends use Join With Code. Press T to chat; voice is optional.</li>
        </ul>
      </div>
    </div>
    <div class="modal-foot"><span class="foot-note">Progress saves automatically in this browser. Use the menu to save manually before closing the tab.</span><button type="button" class="btn" data-close>Got It</button></div>`;
  showModal(inner, () => {}, h.onClose, { size: 'wide' });
}

export function showEnding(profile, h) {
  const kills = Object.values(profile.stats.kills || {}).reduce((a, b) => a + b, 0);
  const sideDone = Object.keys(profile.side.completed || {}).length;
  const inner = `<div class="ending-wrap">
    <div class="ending-crown">♛</div>
    <div class="modal-kicker">THE HOLLOW CROWN IS QUIET</div>
    <h2 class="ending-title">Emberleaf Endures</h2>
    <p class="ending-copy">The last ember of the Hollow King fades into the morning. In Emberfall, lanterns flicker on one by one, and for the first time in an age nobody fears the dark. Elder Maren sets a crown of twisted ash on the hearth and smiles. “Keep the green cloak,” she says. “There are still roads to walk, fish to catch, and friends to meet.”</p>
    <div class="ending-stats">
      <div><span>Hero</span><b>${esc(profile.name)}</b></div>
      <div><span>Play time</span><b>${formatPlaytime(profile.stats.playtime || 0)}</b></div>
      <div><span>Side quests</span><b>${sideDone} / ${SIDE_QUEST_LIST.length}</b></div>
      <div><span>Monsters felled</span><b>${kills}</b></div>
      <div><span>Hearts</span><b>${profile.maxHearts}</b></div>
      <div><span>Beacons lit</span><b>${countLitBeacons(profile)} / 6</b></div>
    </div>
    <p class="ending-after">Your world stays open. Remaining side quests, unopened chests, islands and restocked dungeons are all waiting, and co-op still works.</p>
    <div class="ending-buttons"><button type="button" class="btn primary big" data-action="continue">Keep Exploring</button><button type="button" class="btn big" data-action="title">Return to Title</button></div>
  </div>`;
  showModal(inner, (action) => {
    if (action === 'continue') h.onContinue?.();
    else if (action === 'title') h.onTitle?.();
  }, null, { size: 'ending' });
}

export { closeModal };
