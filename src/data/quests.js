// Main story acts and a large set of side quests generated from town templates.
// Every quest is data-driven so it can be tested without the rendering engine.

import { TOWNS, REGIONS, RESIDENTS, RESIDENT_BY_ID, DUNGEON_BY_ID } from './worlddata.js';
import { addGear, addMaterial, addConsumable, maxHp } from '../game/inventory.js';
import { clamp } from '../core/utils.js';

export const MAX_ACTIVE_SIDE_QUESTS = 8;

export const MAIN_QUESTS = [
  {
    id: 'main_0',
    title: 'An Ember Awakens',
    intro: 'A stranger in green has washed up at Emberfall with no memory of the road behind them.',
    steps: [{ type: 'talk', npcId: 'elder_emberfall', text: 'Speak with Elder Maren in the Elder Hall.' }],
    reward: { coins: 40, potion: 1, ore: 0 },
    rewardText: '40 coins · 1 Red Potion',
  },
  {
    id: 'main_1',
    title: 'The Whispering Hollow',
    intro: 'Roots are stirring beneath Mistwood. Elder Maren asks you to quiet them.',
    steps: [
      { type: 'dungeon', id: 'mosswick', text: 'Clear Mosswick Hollow, north-west of Emberfall in Mistwood.' },
      { type: 'talk', npcId: 'elder_emberfall', text: 'Bring word of the Hollow back to Elder Maren.' },
    ],
    reward: { coins: 80, weapon: 'bow', ore: 1 },
    rewardText: 'Whisperwood Bow · 80 coins · 1 Ember Ore',
  },
  {
    id: 'main_2',
    title: 'Light the Way',
    intro: 'The old beacons have gone dark. Light three of them to push the Hollow’s shadow back.',
    steps: [{ type: 'beacons', count: 3, text: 'Light any 3 of the six regional beacons.' }],
    reward: { coins: 120, gear: 'ranger_cap', ore: 1 },
    rewardText: 'Ranger Cap · 120 coins · 1 Ember Ore',
  },
  {
    id: 'main_3',
    title: 'Tide of Secrets',
    intro: 'Harbor Master Brine in Saltwind knows why the sea has been restless.',
    steps: [
      { type: 'talk', npcId: 'harbor_saltwind', text: 'Find Harbor Master Brine in Saltwind, on the southern coast.' },
      { type: 'dungeon', id: 'tidecaller', text: 'Clear Tidecaller Grotto on the far south-west shore.' },
      { type: 'talk', npcId: 'elder_emberfall', text: 'Return to Elder Maren with the Tidecaller’s pearl.' },
    ],
    reward: { coins: 150, gear: 'tidewoven_coat', ore: 1 },
    rewardText: 'Tidewoven Coat · 150 coins · 1 Ember Ore',
  },
  {
    id: 'main_4',
    title: 'Stars Over the Sands',
    intro: 'In Duneveil, a cartographer has charted a temple that only appears when the sun is high.',
    steps: [
      { type: 'talk', npcId: 'carto_duneveil', text: 'Speak with Sahira the Cartographer in Duneveil.' },
      { type: 'dungeon', id: 'sunscar', text: 'Clear Sunscar Sanctum south of Duneveil.' },
    ],
    reward: { coins: 220, tonic: 3, ore: 2 },
    rewardText: '220 coins · 3 Gold Tonics · 2 Ember Ore',
  },
  {
    id: 'main_5',
    title: 'Frostfang’s Crown',
    intro: 'A frozen king has woken in the northern peaks. His barrow must be sealed again.',
    steps: [{ type: 'dungeon', id: 'frostfang', text: 'Clear Frostfang Barrow in Frostpeak, east of Snowhollow.' }],
    reward: { coins: 260, gear: 'frost_talisman', ore: 2 },
    rewardText: 'Frost Talisman · 260 coins · 2 Ember Ore',
  },
  {
    id: 'main_6',
    title: 'Mirelight Vigil',
    intro: 'Lanterns drift over Ashen Marsh. Warden Fenwick has not slept in days.',
    steps: [{ type: 'dungeon', id: 'mirelight', text: 'Clear Mirelight Crypt in the eastern marsh.' }],
    reward: { coins: 290, gear: 'mirebloom_brooch', ore: 2 },
    rewardText: 'Mirebloom Brooch · 290 coins · 2 Ember Ore',
  },
  {
    id: 'main_7',
    title: 'The Stormforge',
    intro: 'The path to the Hollow King climbs through Galecrest Spire. Your blade must be ready.',
    steps: [
      { type: 'upgrade', weapon: 'sword', level: 3, text: 'Upgrade the Emberleaf Blade to level 3 at any Ember Forge.' },
      { type: 'dungeon', id: 'galecrest', text: 'Clear Galecrest Spire in the Highwind Cliffs.' },
    ],
    reward: { coins: 360, gear: 'gale_cuirass', ore: 2 },
    rewardText: 'Gale Cuirass · 360 coins · 2 Ember Ore',
  },
  {
    id: 'main_8',
    title: 'The Obsidian Heart',
    intro: 'The war-forge below Cinder Ridge still burns. Its keeper knows where the Hollow King sleeps.',
    steps: [
      { type: 'dungeon', id: 'obsidian', text: 'Clear the Obsidian Foundry north-east of Emberfall.' },
      { type: 'talk', npcId: 'elder_emberfall', text: 'Tell Elder Maren what you saw in the Foundry.' },
    ],
    reward: { coins: 450, gear: 'emberplate', ore: 3 },
    rewardText: 'Obsidian Emberplate · 450 coins · 3 Ember Ore',
  },
  {
    id: 'main_9',
    title: 'A Crown of Light',
    intro: 'Every beacon, every ally, every step has led here. Climb the Crown of Cinders and end it.',
    steps: [
      { type: 'beacons', count: 6, text: 'Light all six regional beacons.' },
      { type: 'dungeon', id: 'cinder_crown', text: 'Enter the Crown of Cinders and defeat the Hollow King.' },
      { type: 'talk', npcId: 'elder_emberfall', text: 'Return to Elder Maren and decide the Crown’s fate.' },
    ],
    reward: { coins: 500, gear: 'crown_ember', heart: 2, ore: 3 },
    rewardText: 'Crown Ember · 500 coins · 2 Heart Containers',
  },
];

export function countLitBeacons(profile) {
  return Object.keys(profile.flags?.beacons || {}).length;
}

function mainStepDone(profile, step) {
  if (step.type === 'dungeon') return (profile.dungeonClears[step.id]?.clears || 0) > 0;
  if (step.type === 'beacons') return countLitBeacons(profile) >= step.count;
  if (step.type === 'upgrade') return !!(profile.ownedWeapons?.[step.weapon] && (profile.weapons?.[step.weapon] || 1) >= step.level);
  return false; // talk steps need a talk event
}

function applyReward(profile, reward) {
  const granted = [];
  if (!reward) return granted;
  if (reward.coins) {
    profile.coins += reward.coins;
    granted.push(`${reward.coins} coins`);
  }
  if (reward.potion) {
    addConsumable(profile, 'potion', reward.potion);
    granted.push(`${reward.potion} Red Potion${reward.potion > 1 ? 's' : ''}`);
  }
  if (reward.tonic) {
    addConsumable(profile, 'tonic', reward.tonic);
    granted.push(`${reward.tonic} Gold Tonic${reward.tonic > 1 ? 's' : ''}`);
  }
  if (reward.ore) {
    addMaterial(profile, 'ember_ore', reward.ore);
    granted.push(`${reward.ore} Ember Ore`);
  }
  if (reward.material) {
    for (const [id, n] of Object.entries(reward.material)) {
      addMaterial(profile, id, n);
      granted.push(`${n} × ${id.replace(/_/g, ' ')}`);
    }
  }
  if (reward.gear) {
    const item = addGear(profile, reward.gear);
    if (item) granted.push(`gear:${reward.gear}`);
  }
  if (reward.weapon && !profile.ownedWeapons[reward.weapon]) {
    profile.ownedWeapons[reward.weapon] = true;
    granted.push(`weapon:${reward.weapon}`);
  }
  if (reward.heart) {
    profile.maxHearts += reward.heart;
    profile.hp = clamp(profile.hp + reward.heart * 4, 0, profile.maxHearts * 4);
    granted.push(`${reward.heart} Heart Container${reward.heart > 1 ? 's' : ''}`);
  }
  return granted;
}

/**
 * Advance the main story for an event. Non-talk steps are also checked on every call.
 * Returns { completedActs: [{act, granted}], finished, newWeapons }.
 */
export function checkMainProgress(profile, event = null) {
  const completedActs = [];
  const newWeapons = [];
  if (profile.finished || profile.mainIndex >= MAIN_QUESTS.length) {
    return { completedActs, finished: !!profile.finished, newWeapons };
  }
  let guard = 0;
  while (guard++ < 40 && profile.mainIndex < MAIN_QUESTS.length) {
    const act = MAIN_QUESTS[profile.mainIndex];
    const step = act.steps[profile.mainStep];
    let done = false;
    if (step.type === 'talk') {
      done = !!(event && event.type === 'talk' && event.npcId === step.npcId);
    } else {
      done = mainStepDone(profile, step);
    }
    if (!done) break;
    profile.mainStep += 1;
    if (profile.mainStep >= act.steps.length) {
      const reward = act.reward;
      const granted = applyReward(profile, reward);
      if (reward.weapon) newWeapons.push(reward.weapon);
      completedActs.push({ act, granted });
      profile.mainIndex += 1;
      profile.mainStep = 0;
      if (profile.mainIndex >= MAIN_QUESTS.length) {
        profile.finished = true;
        break;
      }
    }
  }
  return { completedActs, finished: !!profile.finished, newWeapons };
}

export function currentMain(profile) {
  if (profile.finished || profile.mainIndex >= MAIN_QUESTS.length) return null;
  const act = MAIN_QUESTS[profile.mainIndex];
  return {
    index: profile.mainIndex,
    act,
    step: act.steps[profile.mainStep] || act.steps[0],
    stepIndex: profile.mainStep,
  };
}

// ---------------------------------------------------------------------------
// Side quests
// ---------------------------------------------------------------------------

const HUNT_PLANS = {
  emberfall: [['slime', 6], ['bat', 5], ['bandit', 4]],
  mossmere: [['slime', 5], ['spore', 5], ['wolf', 4]],
  saltwind: [['crab', 5], ['slime', 5], ['bandit', 4]],
  cliffside: [['bat', 5], ['golem', 2], ['wolf', 5]],
  snowhollow: [['wolf', 5], ['skeleton', 5], ['wisp', 4]],
  bogwater: [['spore', 5], ['serpent', 4], ['ghost', 4]],
  duneveil: [['scorpion', 5], ['skeleton', 5], ['golem', 3]],
};

const UTILITY_PLANS = {
  emberfall: { type: 'sleep', count: 2, title: 'A Warm Bed', text: 'Sleep 2 times at any inn or camp.', coins: 70 },
  mossmere: { type: 'dye', count: 1, title: 'A Splash of Color', text: 'Dye any piece of gear at Mirror & Thread.', coins: 65 },
  saltwind: { type: 'islands', count: 1, title: 'Island Hopper', text: 'Land by boat on 1 island.', coins: 110 },
  cliffside: { type: 'dye', count: 2, title: 'Cliffside Colors', text: 'Dye gear 2 times at any Mirror & Thread.', coins: 95 },
  snowhollow: { type: 'sleep', count: 3, title: 'Winter’s Nap', text: 'Sleep 3 times at any inn or camp.', coins: 110 },
  bogwater: { type: 'islands', count: 2, title: 'Marsh Mariner', text: 'Land by boat on 2 different islands.', coins: 180 },
  duneveil: { type: 'islands', count: 2, title: 'Beyond the Map', text: 'Land by boat on 2 different islands.', coins: 230 },
};

const TRIAL_PLANS = {
  emberfall: { type: 'upgrade', weapon: 'sword', count: 2, title: 'Trial of the First Blade', text: 'Upgrade the Emberleaf Blade to level 2.', coins: 160, ore: 1 },
  mossmere: { type: 'dungeon', target: 'whispering', title: 'Trial of the Whispering Barrow', text: 'Clear the Whispering Barrow in northern Mistwood.', coins: 260, ore: 2 },
  saltwind: { type: 'dungeon', target: 'smugglers', title: 'Trial of the Smugglers’ Grotto', text: 'Clear Smugglers’ Grotto on the southern coast.', coins: 230, ore: 2 },
  cliffside: { type: 'upgrade', weapon: 'sword', count: 4, title: 'Trial of the Storm Blade', text: 'Upgrade the Emberleaf Blade to level 4.', coins: 430, gear: 'storm_feather' },
  snowhollow: { type: 'dungeon', target: 'frozen', title: 'Trial of the Frozen Reliquary', text: 'Clear the Frozen Reliquary in north-eastern Frostpeak.', coins: 520, ore: 3 },
  bogwater: { type: 'dungeon', target: 'mirelight', title: 'Trial of the Mirelight', text: 'Clear Mirelight Crypt in the eastern marsh.', coins: 320, ore: 2 },
  duneveil: { type: 'dungeon', target: 'mirage', title: 'Trial of the Mirage Vault', text: 'Clear the Mirage Vault in the deep dunes.', coins: 470, ore: 3 },
};

const ENEMY_NAMES = {
  slime: 'Gel Slimes', bat: 'Gloom Bats', bandit: 'Road Bandits', spore: 'Sporelings', wolf: 'Dusk Wolves',
  crab: 'Reef Crabs', golem: 'Stone Golems', skeleton: 'Bone Sentries', wisp: 'Wisps', serpent: 'Mire Serpents',
  ghost: 'Marsh Wraiths', scorpion: 'Dune Scorpions',
};

export const SIDE_QUESTS = {};
export const SIDE_QUEST_LIST = [];

function addQuest(q) {
  q.side = true;
  SIDE_QUESTS[q.id] = q;
  SIDE_QUEST_LIST.push(q);
  return q;
}

TOWNS.forEach((town, ti) => {
  const region = REGIONS[town.region];
  const nextTown = TOWNS[(ti + 1) % TOWNS.length];
  const g = (i) => `res_${town.id}_${i % 5}`;
  const base = `${town.id}`;

  const hunts = HUNT_PLANS[town.id];
  const huntTitles = [
    ['A Pest Problem', 'Too Many Teeth'],
    ['Trouble in the Treeline', 'Something Wicked This Way Burrows'],
    ['Claws on the Coast', 'A Price on Their Heads'],
  ];
  hunts.forEach(([enemy, count], i) => {
    addQuest({
      id: `${base}_hunt_${i}`,
      town: town.id,
      title: i === 0 ? `Slay ${count} ${ENEMY_NAMES[enemy]}` : i === 1 ? `${count} ${ENEMY_NAMES[enemy]} More` : `${ENEMY_NAMES[enemy]}: Last Warning`,
      giver: g(i),
      flavor: `${town.name} has had enough of ${ENEMY_NAMES[enemy].toLowerCase()}. Thin them out and the town will pay.`,
      objective: { type: 'hunt', enemy, count },
      reward: { coins: 55 + ti * 22 + i * 20 + count * 6, ore: i === 2 ? 1 : 0 },
    });
  });

  addQuest({
    id: `${base}_gather`,
    town: town.id,
    title: `Trade Goods: ${region.mat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
    giver: g(3),
    flavor: `A local craftsperson needs ${region.mat.replace(/_/g, ' ')} from the wilds of ${region.name}.`,
    objective: { type: 'gather', item: region.mat, count: 4, consume: true },
    reward: { coins: 80 + ti * 20, tonic: 1 },
  });

  addQuest({
    id: `${base}_fish`,
    town: town.id,
    title: `${region.fishName} Supper`,
    giver: g(1),
    targetFish: region.fish,
    flavor: `Catch 2 ${region.fishName} from the waters of ${region.name}. Fishing spots and boats both work.`,
    objective: { type: 'fish', fish: region.fish, count: 2 },
    reward: { coins: 75 + ti * 24, potion: 2 },
  });

  const visitKind = ti % 2 === 0 ? 'spring' : 'camp';
  addQuest({
    id: `${base}_visit`,
    town: town.id,
    title: visitKind === 'spring' ? `Seek the ${region.name} Spring` : `Find the ${region.name} Camp`,
    giver: g(2),
    flavor: `Few take the time to visit the old ${visitKind === 'spring' ? 'fairy springs' : 'wayfarer camps'}. Find one in ${region.name}.`,
    objective: { type: 'visit', kind: visitKind, region: town.region, count: 1 },
    reward: { coins: 70 + ti * 18, gear: town.id === 'bogwater' ? 'moss_charm' : town.id === 'saltwind' ? 'wayfarer_charm' : null },
  });

  const target = RESIDENTS.find((r) => r.town === nextTown.id && r.residentIndex === 2);
  addQuest({
    id: `${base}_deliver`,
    town: town.id,
    title: `A Letter for ${nextTown.name}`,
    giver: g(4),
    targetNpc: target.id,
    flavor: `Carry a sealed letter to ${target.name} in ${nextTown.name}. Do not peek. (You may peek.)`,
    objective: { type: 'talk', npcId: target.id, count: 1 },
    reward: { coins: 70 + ti * 20 + 25, ore: 1 },
  });

  const util = UTILITY_PLANS[town.id];
  addQuest({
    id: `${base}_utility`,
    town: town.id,
    title: util.title,
    giver: g(0),
    flavor: util.text,
    objective: { type: util.type, count: util.count },
    reward: { coins: util.coins, ore: util.type === 'islands' ? 1 : 0 },
  });

  const trial = TRIAL_PLANS[town.id];
  addQuest({
    id: `${base}_trial`,
    town: town.id,
    title: trial.title,
    giver: g(3),
    flavor: `${trial.text} Prove your mettle and earn a Heart Container.`,
    objective: { type: trial.type, weapon: trial.weapon, target: trial.target, count: trial.count ?? 1 },
    reward: { coins: trial.coins, ore: trial.ore || 0, gear: trial.gear || null, heart: 1 },
    trial: true,
  });
});

export function getSideQuest(id) {
  return SIDE_QUESTS[id] || null;
}

export function townsQuests(townId) {
  return SIDE_QUEST_LIST.filter((q) => q.town === townId);
}

export function activeSideCount(profile) {
  return Object.keys(profile.side?.active || {}).length;
}

export function acceptSideQuest(profile, id) {
  const q = getSideQuest(id);
  if (!q) return { ok: false, msg: 'That quest does not exist.' };
  if (profile.side.completed[id]) return { ok: false, msg: 'Already completed.' };
  if (profile.side.active[id]) return { ok: false, msg: 'Already in your journal.' };
  if (activeSideCount(profile) >= MAX_ACTIVE_SIDE_QUESTS) {
    return { ok: false, msg: `Your journal is full (${MAX_ACTIVE_SIDE_QUESTS} active side quests). Finish or abandon one first.` };
  }
  profile.side.active[id] = { n: 0, seen: [] };
  return { ok: true, msg: `Accepted: ${q.title}` };
}

export function abandonSideQuest(profile, id) {
  if (!profile.side.active[id]) return { ok: false, msg: 'Not active.' };
  delete profile.side.active[id];
  return { ok: true, msg: 'Quest abandoned.' };
}

export function objectiveText(q, progress = null) {
  const o = q.objective;
  const n = progress?.n || 0;
  switch (o.type) {
    case 'hunt':
      return `Defeat ${o.count} ${ENEMY_NAMES[o.enemy] || o.enemy}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'gather':
      return `Gather ${o.count} × ${o.item.replace(/_/g, ' ')}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'fish':
      return `Catch ${o.count} × ${o.fish ? o.fish.replace(/_/g, ' ') : 'any fish'}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'visit':
      return `Visit a ${o.kind} in ${REGIONS[o.region]?.name || o.region}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'talk': {
      const npc = RESIDENT_BY_ID[o.npcId];
      return `Speak with ${npc ? `${npc.name} in ${TOWNS.find((t) => t.id === npc.town)?.name || npc.town}` : o.npcId}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    }
    case 'sleep':
      return `Sleep ${o.count} time${o.count > 1 ? 's' : ''}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'dye':
      return `Dye gear ${o.count} time${o.count > 1 ? 's' : ''}${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'islands':
      return `Land on ${o.count} different island${o.count > 1 ? 's' : ''} by boat${progress ? ` (${Math.min(n, o.count)}/${o.count})` : ''}`;
    case 'upgrade':
      return `Upgrade the ${o.weapon === 'bow' ? 'Whisperwood Bow' : o.weapon === 'boomerang' ? 'Gale Boomerang' : 'Emberleaf Blade'} to level ${o.count}${progress && progress.level ? ` (Lv.${progress.level})` : ''}`;
    case 'dungeon':
      return `Clear ${DUNGEON_BY_ID[o.target]?.name || o.target}${progress ? (progress.n >= 1 ? ' (done)' : '') : ''}`;
    default:
      return q.flavor;
  }
}

export function rewardText(reward) {
  const bits = [];
  if (reward.coins) bits.push(`${reward.coins} coins`);
  if (reward.potion) bits.push(`${reward.potion} Red Potion${reward.potion > 1 ? 's' : ''}`);
  if (reward.tonic) bits.push(`${reward.tonic} Gold Tonic${reward.tonic > 1 ? 's' : ''}`);
  if (reward.ore) bits.push(`${reward.ore} Ember Ore`);
  if (reward.gear) bits.push(reward.gear.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  if (reward.heart) bits.push(`${reward.heart} Heart Container`);
  return bits.join(' · ') || 'A thank-you';
}

function completeSide(profile, q, progress) {
  const granted = applyReward(profile, q.reward);
  delete profile.side.active[q.id];
  profile.side.completed[q.id] = { day: profile.day, hour: profile.hour };
  return { quest: q, granted, progress };
}

export function sideProgressText(q, progress) {
  return objectiveText(q, progress || null);
}

/**
 * Feed a game event to all active side quests.
 * Returns an array of completions: { quest, granted, progress }.
 */
export function advanceSideQuests(profile, event) {
  const completions = [];
  const active = profile.side?.active || {};
  for (const id of Object.keys(active)) {
    const q = SIDE_QUESTS[id];
    if (!q) {
      delete active[id];
      continue;
    }
    const p = active[id];
    const o = q.objective;
    let changed = false;
    switch (o.type) {
      case 'hunt':
        if (event.type === 'kill' && event.enemy === o.enemy) {
          p.n = Math.min(o.count, (p.n || 0) + 1);
          changed = true;
        }
        break;
      case 'fish':
        if (event.type === 'fish' && (!o.fish || event.fish === o.fish)) {
          p.n = Math.min(o.count, (p.n || 0) + 1);
          changed = true;
        }
        break;
      case 'talk':
        if (event.type === 'talk' && event.npcId === o.npcId) {
          p.n = Math.min(o.count, (p.n || 0) + 1);
          changed = true;
        }
        break;
      case 'visit':
        if (event.type === 'visit' && event.kind === o.kind && event.region === o.region) {
          if (!p.seen.includes(event.poiId)) {
            p.seen.push(event.poiId);
            p.n = Math.min(o.count, p.n + 1);
            changed = true;
          }
        }
        break;
      case 'islands':
        if (event.type === 'island') {
          if (!p.seen.includes(event.islandId)) {
            p.seen.push(event.islandId);
            p.n = Math.min(o.count, p.n + 1);
            changed = true;
          }
        }
        break;
      case 'sleep':
      case 'dye':
        if (event.type === o.type) {
          p.n = Math.min(o.count, (p.n || 0) + 1);
          changed = true;
        }
        break;
      case 'upgrade':
        if (event.type === 'upgrade') {
          const lvl = event.weapon === o.weapon ? event.level : (profile.weapons?.[o.weapon] || 1);
          if (event.weapon === o.weapon) p.level = lvl;
          if (profile.ownedWeapons?.[o.weapon] && lvl >= o.count) {
            p.n = o.count;
            changed = true;
          }
        }
        break;
      case 'dungeon':
        if (event.type === 'dungeon' && event.dungeonId === o.target) {
          p.n = 1;
          changed = true;
        }
        break;
      default:
        break;
    }
    if (changed && p.n >= o.count) {
      completions.push(completeSide(profile, q, p));
    }
  }
  return completions;
}

/**
 * Gather quests track the number of an item currently in the pack, and consume it on completion.
 * Call after any material is added. Returns completions.
 */
export function syncGatherQuests(profile) {
  const completions = [];
  const active = profile.side?.active || {};
  for (const id of Object.keys(active)) {
    const q = SIDE_QUESTS[id];
    if (!q || q.objective.type !== 'gather') continue;
    const o = q.objective;
    const have = profile.inventory.materials[o.item] || 0;
    const p = active[id];
    p.n = Math.min(o.count, have);
    if (have >= o.count) {
      profile.inventory.materials[o.item] = have - o.count;
      if (profile.inventory.materials[o.item] <= 0) delete profile.inventory.materials[o.item];
      completions.push(completeSide(profile, q, p));
    }
  }
  return completions;
}

export function mainRewardText(act) {
  return act.rewardText || '';
}

export { maxHp };
