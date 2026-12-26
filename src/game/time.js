// In-game clock and dungeon reset rules. One real second = 2.5 in-game minutes,
// so a full in-game day lasts about 9.6 real minutes. Dungeons restore after 72 in-game hours.

import { DUNGEONS } from '../data/worlddata.js';

export const GAME_MINUTES_PER_SECOND = 2.5;
export const DUNGEON_RESET_HOURS = 72;

export function absHours(profile) {
  return (profile.day - 1) * 24 + profile.hour;
}

export function advanceClock(profile, hours) {
  let total = profile.hour + hours;
  const addDays = Math.floor(total / 24);
  profile.day += addDays;
  profile.hour = total - addDays * 24;
  return profile;
}

export function advanceRealtime(profile, realSeconds) {
  advanceClock(profile, (realSeconds * GAME_MINUTES_PER_SECOND) / 60);
  return profile;
}

export function formatHour(hour) {
  const h24 = ((Math.floor(hour) % 24) + 24) % 24;
  const minutes = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function timePhase(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 18) return 'day';
  if (h >= 18 && h < 20) return 'dusk';
  return 'night';
}

export function isNight(hour) {
  const h = ((hour % 24) + 24) % 24;
  return h >= 20 || h < 5;
}

export function dayLabel(profile) {
  return `Day ${profile.day} · ${formatHour(profile.hour)}`;
}

export function dungeonRecord(profile, id) {
  if (!profile.dungeonClears[id]) {
    profile.dungeonClears[id] = { clears: 0, lastClear: -9999, run: 0, rewarded: [] };
  }
  const rec = profile.dungeonClears[id];
  if (!Array.isArray(rec.rewarded)) rec.rewarded = [];
  return rec;
}

export function dungeonStatus(profile, id) {
  const rec = dungeonRecord(profile, id);
  const cleared = rec.clears > 0;
  const elapsed = absHours(profile) - rec.lastClear;
  const remaining = Math.max(0, DUNGEON_RESET_HOURS - elapsed);
  return {
    cleared,
    clears: rec.clears,
    run: rec.run,
    lastClear: rec.lastClear,
    resetReady: cleared && remaining <= 0,
    hoursUntilReset: remaining,
    daysUntilReset: remaining / 24,
  };
}

// Called when a player enters a dungeon on their own host/single session.
// If the rest timer has elapsed, the dungeon run counter advances so loot and the boss return.
export function prepareDungeonRun(profile, id) {
  const rec = dungeonRecord(profile, id);
  if (rec.clears > 0 && absHours(profile) - rec.lastClear >= DUNGEON_RESET_HOURS) {
    rec.run += 1;
  }
  return rec.run;
}

// Returns true when this clear is eligible for the boss reward (first clear of this run).
// Host runs use their local run index. Clients use a remote key so each hosted run pays once.
export function recordDungeonClear(profile, id, run, remote = false) {
  const rec = dungeonRecord(profile, id);
  const key = remote ? `remote:${run}` : `local:${run}`;
  const eligible = !rec.rewarded.includes(key);
  rec.clears += 1;
  rec.lastClear = absHours(profile);
  if (!rec.rewarded.includes(key)) rec.rewarded.push(key);
  // Keep the list bounded.
  if (rec.rewarded.length > 40) rec.rewarded = rec.rewarded.slice(-40);
  return eligible;
}

export function dungeonName(id) {
  return DUNGEONS.find((d) => d.id === id)?.name || id;
}
