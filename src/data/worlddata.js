// Static world definition: regions, towns, dungeons, landmarks, enemies and bosses.

export const WORLD_W = 224;
export const WORLD_H = 160;
export const TILE = 16;

export const TERRAIN = {
  DEEP: 0,
  WATER: 1,
  SAND: 2,
  GRASS: 3,
  FOREST: 4,
  HILL: 5,
  ROCK: 6,
  SNOW: 7,
  ICE: 8,
  SWAMP: 9,
  DESERT: 10,
  PATH: 11,
  BRIDGE: 12,
  DOCK: 13,
  FLOWERS: 14,
  ASH: 15,
};

export const T_NAMES = [
  'deep', 'water', 'sand', 'grass', 'forest', 'hill', 'rock', 'snow', 'ice', 'swamp', 'desert', 'path', 'bridge', 'dock', 'flowers', 'ash',
];

export const DECO = {
  NONE: 0,
  TREE: 1,
  PINE: 2,
  ROCK: 3,
  FLOWER: 4,
  BUSH: 5,
  CACTUS: 6,
  REED: 7,
  DEADTREE: 8,
  CRYSTAL: 9,
  MUSHROOM: 10,
  LILY: 11,
  SEASHELL: 12,
  STUMP: 13,
};

export const DECO_SOLID = new Set([DECO.TREE, DECO.PINE, DECO.ROCK, DECO.CACTUS, DECO.DEADTREE, DECO.CRYSTAL, DECO.STUMP]);

export const REGIONS = {
  vale: {
    id: 'vale',
    name: 'Emberfall Vale',
    tier: 2,
    desc: 'Rolling green hills and the busy heartland of the realm.',
    enemies: ['slime', 'bat', 'wolf', 'bandit'],
    mat: 'slime_gel',
    fish: 'fish_emberfin',
    fishName: 'Emberfin Trout',
    ground: 'GRASS',
    color: '#4f9b46',
  },
  mistwood: {
    id: 'mistwood',
    name: 'Mistwood',
    tier: 1,
    desc: 'Old trees, older whispers, and paths that seem to move at dusk.',
    enemies: ['slime', 'spore', 'wolf', 'bat'],
    mat: 'slime_gel',
    fish: 'fish_mistscale',
    fishName: 'Mistscale Carp',
    ground: 'FOREST',
    color: '#2f6b44',
  },
  frostpeak: {
    id: 'frostpeak',
    name: 'Frostpeak',
    tier: 4,
    desc: 'A white-roofed mountain land where every breath hangs in the air.',
    enemies: ['wolf', 'skeleton', 'wisp', 'golem'],
    mat: 'frost_core',
    fish: 'fish_glacier',
    fishName: 'Glacier Char',
    ground: 'SNOW',
    color: '#a9d6e5',
  },
  coast: {
    id: 'coast',
    name: 'Sunreach Coast',
    tier: 2,
    desc: 'Salt wind, bright docks, and a sea full of secrets.',
    enemies: ['crab', 'slime', 'bat', 'bandit'],
    mat: 'tide_scale',
    fish: 'fish_tide',
    fishName: 'Tide Mackerel',
    ground: 'SAND',
    color: '#3f9fb8',
  },
  marsh: {
    id: 'marsh',
    name: 'Ashen Marsh',
    tier: 5,
    desc: 'Mist draped over black water. Lanterns are not optional.',
    enemies: ['spore', 'serpent', 'ghost', 'slime'],
    mat: 'mire_scale',
    fish: 'fish_bog',
    fishName: 'Bog Eel',
    ground: 'SWAMP',
    color: '#5d7045',
  },
  dunes: {
    id: 'dunes',
    name: 'Sunken Dunes',
    tier: 6,
    desc: 'Golden sand burying a kingdom that refused to stay buried.',
    enemies: ['scorpion', 'skeleton', 'wisp', 'golem'],
    mat: 'sun_shard',
    fish: 'fish_dune',
    fishName: 'Dune Puffer',
    ground: 'DESERT',
    color: '#d4a24a',
  },
  cliffs: {
    id: 'cliffs',
    name: 'Highwind Cliffs',
    tier: 4,
    desc: 'Wind-carved stone and goat paths above the western sea.',
    enemies: ['bat', 'golem', 'bandit', 'wolf'],
    mat: 'storm_feather',
    fish: 'fish_storm',
    fishName: 'Storm Ray',
    ground: 'HILL',
    color: '#8b7b6c',
  },
};

export const TOWNS = [
  {
    id: 'emberfall', name: 'Emberfall', region: 'vale', tx: 112, ty: 82, radius: 11,
    tagline: 'Where every lantern is lit at dusk.',
    roof: '#b54a36', wall: '#d9c39a', accent: '#f2c14e',
    innCost: 10, longRestCost: 30, dock: false,
    outfitterStock: ['scout_hood', 'mossweave_cloak', 'wayfarer_charm'],
    curioStock: ['moss_charm', 'potion'],
    elderName: 'Elder Maren',
  },
  {
    id: 'mossmere', name: 'Mossmere', region: 'mistwood', tx: 46, ty: 44, radius: 11,
    tagline: 'A village grown between the roots.',
    roof: '#4b7b4a', wall: '#b9a67f', accent: '#9fd07a',
    innCost: 8, longRestCost: 24, dock: false,
    outfitterStock: ['scout_hood', 'mossweave_cloak', 'moss_charm'],
    curioStock: ['traveler_tunic', 'potion'],
    elderName: 'Keeper Orrin',
  },
  {
    id: 'saltwind', name: 'Saltwind', region: 'coast', tx: 44, ty: 118, radius: 11,
    tagline: 'The tide brings stories and takes them back.',
    roof: '#3e7fa3', wall: '#dccda8', accent: '#6fd3d8',
    innCost: 10, longRestCost: 30, dock: true,
    outfitterStock: ['ranger_cap', 'leather_jerkin', 'tide_pendant'],
    curioStock: ['boomerang', 'tonic', 'potion'],
    elderName: 'Harbor Master Brine',
  },
  {
    id: 'cliffside', name: 'Cliffside', region: 'cliffs', tx: 28, ty: 82, radius: 11,
    tagline: 'Half the town is carved into the mountain.',
    roof: '#8a5a3a', wall: '#c8bba7', accent: '#d6a35c',
    innCost: 10, longRestCost: 30, dock: true,
    outfitterStock: ['iron_helm', 'leather_jerkin', 'wayfarer_charm'],
    curioStock: ['chain_hauberk', 'potion'],
    elderName: 'Foreman Haldor',
  },
  {
    id: 'snowhollow', name: 'Snowhollow', region: 'frostpeak', tx: 168, ty: 28, radius: 11,
    tagline: 'Warm hearths under a cold crown of stars.',
    roof: '#6c86a8', wall: '#e3e3de', accent: '#bfe8f5',
    innCost: 12, longRestCost: 36, dock: false,
    outfitterStock: ['frostweave_hood', 'chain_hauberk', 'frost_talisman'],
    curioStock: ['elixir', 'tonic', 'potion'],
    elderName: 'Matron Ysolde',
  },
  {
    id: 'bogwater', name: 'Bogwater', region: 'marsh', tx: 156, ty: 116, radius: 11,
    tagline: 'The frogs know everyone’s business.',
    roof: '#5f6d42', wall: '#a9a184', accent: '#b9c96a',
    innCost: 10, longRestCost: 30, dock: true,
    outfitterStock: ['moss_cap', 'mossweave_cloak', 'moss_charm'],
    curioStock: ['leather_jerkin', 'tonic', 'potion'],
    elderName: 'Warden Fenwick',
  },
  {
    id: 'duneveil', name: 'Duneveil', region: 'dunes', tx: 192, ty: 84, radius: 11,
    tagline: 'Last stop before the sands remember you.',
    roof: '#b9853f', wall: '#edd5a3', accent: '#ffd36b',
    innCost: 12, longRestCost: 36, dock: false,
    outfitterStock: ['dune_wrap', 'dune_raiment', 'sun_anklet'],
    curioStock: ['ember_ore', 'elixir', 'tonic'],
    elderName: 'Archivist Sahira',
  },
];

export const TOWN_IDS = TOWNS.map((t) => t.id);

export const BUILDING_ORDER = ['elder', 'inn', 'outfitter', 'smith', 'tailor', 'curio'];

export const BUILDING_LAYOUT = {
  elder: { dx: -11, dy: -8, w: 5, h: 4, name: 'Elder Hall', icon: '♜' },
  inn: { dx: -3, dy: -11, w: 5, h: 4, name: 'Wayfarer’s Rest', icon: '☾' },
  outfitter: { dx: 5, dy: -9, w: 5, h: 4, name: 'Trail Outfitters', icon: '♞' },
  smith: { dx: -11, dy: 2, w: 5, h: 4, name: 'Ember Forge', icon: '⚒' },
  tailor: { dx: 6, dy: 1, w: 5, h: 4, name: 'Mirror & Thread', icon: '✂' },
  curio: { dx: -3, dy: 5, w: 5, h: 4, name: 'Curio & Trade', icon: '◈' },
};

export function townCenterPx(town) {
  return { x: town.tx * TILE + TILE / 2, y: town.ty * TILE + TILE / 2 };
}

export function buildingDoorPx(town, type) {
  const b = BUILDING_LAYOUT[type];
  return {
    x: (town.tx + b.dx + 2) * TILE + TILE / 2,
    y: (town.ty + b.dy + 3) * TILE + TILE / 2,
  };
}

export const BEACONS = [
  { id: 'beacon_0', name: 'Mistwood Beacon', region: 'mistwood', tx: 62, ty: 52 },
  { id: 'beacon_1', name: 'Sunreach Beacon', region: 'coast', tx: 66, ty: 116 },
  { id: 'beacon_2', name: 'Frostpeak Beacon', region: 'frostpeak', tx: 148, ty: 38 },
  { id: 'beacon_3', name: 'Marshlight Beacon', region: 'marsh', tx: 140, ty: 112 },
  { id: 'beacon_4', name: 'Dune Beacon', region: 'dunes', tx: 184, ty: 74 },
  { id: 'beacon_5', name: 'Highwind Beacon', region: 'cliffs', tx: 50, ty: 68 },
];

export const ISLANDS = [
  { id: 'isle_ember', name: 'Emberfall Cay', region: 'coast', tx: 35, ty: 150, chest: 'isle_ember_chest', loot: { coins: 90, gear: 'tide_hood' } },
  { id: 'isle_coral', name: 'Coral Crown Isle', region: 'coast', tx: 14, ty: 150, chest: 'isle_coral_chest', loot: { coins: 80, gear: 'tide_pendant' } },
  { id: 'isle_gull', name: 'Gullshriek Rock', region: 'marsh', tx: 180, ty: 150, chest: 'isle_gull_chest', loot: { coins: 120, gear: 'bogshroud' } },
  { id: 'isle_sun', name: 'Sunken Steps', region: 'dunes', tx: 214, ty: 128, chest: 'isle_sun_chest', loot: { coins: 150, gear: 'sun_visor' } },
  { id: 'isle_moon', name: 'Moonwake Atoll', region: 'frostpeak', tx: 214, ty: 40, chest: 'isle_moon_chest', loot: { coins: 170, gear: 'frostweave_hood' } },
];

export const DUNGEONS = [
  {
    id: 'mosswick', name: 'Mosswick Hollow', region: 'mistwood', tx: 58, ty: 34, tier: 1, main: true, rooms: 8, theme: 'forest',
    desc: 'Root-choked burrows beneath Mistwood. Something large is turning in its sleep.',
    boss: { name: 'Thornback Sylvan', kind: 'sylvan', pattern: 'charge', title: 'Guardian of the Roots' },
    rewardGear: 'verdant_vestment', bossCoins: 70, bossOre: 1,
  },
  {
    id: 'tidecaller', name: 'Tidecaller Grotto', region: 'coast', tx: 26, ty: 138, tier: 2, main: true, rooms: 9, theme: 'coast',
    desc: 'A sea cave that fills with whispering tidewater at every step.',
    boss: { name: 'Tidecaller Morvane', kind: 'octo', pattern: 'rain', title: 'Voice of the Deep' },
    rewardGear: 'tide_hood', bossCoins: 95, bossOre: 2,
  },
  {
    id: 'frostfang', name: 'Frostfang Barrow', region: 'frostpeak', tx: 180, ty: 40, tier: 3, main: true, rooms: 10, theme: 'snow',
    desc: 'A frozen tomb where old kings sleep with their swords close.',
    boss: { name: 'Frostfang Rex', kind: 'wolf', pattern: 'dash', title: 'The Winter Fang' },
    rewardGear: 'glacial_plate', bossCoins: 120, bossOre: 2,
  },
  {
    id: 'mirelight', name: 'Mirelight Crypt', region: 'marsh', tx: 176, ty: 126, tier: 4, main: true, rooms: 11, theme: 'marsh',
    desc: 'Green lanterns drift through halls that should have been left sealed.',
    boss: { name: 'Mirelight Matron', kind: 'ghost', pattern: 'blink', title: 'Lantern of the Lost' },
    rewardGear: 'bogshroud', bossCoins: 145, bossOre: 3,
  },
  {
    id: 'sunscar', name: 'Sunscar Sanctum', region: 'dunes', tx: 194, ty: 104, tier: 5, main: true, rooms: 12, theme: 'desert',
    desc: 'A sunbaked temple half swallowed by the dunes.',
    boss: { name: 'Sunscar Colossus', kind: 'golem', pattern: 'slam', title: 'The Buried Sun' },
    rewardGear: 'sun_visor', bossCoins: 175, bossOre: 3,
  },
  {
    id: 'galecrest', name: 'Galecrest Spire', region: 'cliffs', tx: 36, ty: 66, tier: 6, main: true, rooms: 13, theme: 'cliffs',
    desc: 'A wind-bitten tower clinging to the highest cliff in the west.',
    boss: { name: 'Galecrest Roc', kind: 'bird', pattern: 'dive', title: 'Storm-Winged Terror' },
    rewardGear: 'gale_helm', bossCoins: 205, bossOre: 4,
  },
  {
    id: 'obsidian', name: 'Obsidian Foundry', region: 'vale', tx: 142, ty: 62, tier: 7, main: true, rooms: 14, theme: 'volcano',
    desc: 'The Hollow King’s war-forge still burns without fuel.',
    boss: { name: 'Obsidian Warden', kind: 'golem', pattern: 'summon', title: 'Keeper of the Forge' },
    rewardGear: 'ember_crown', bossCoins: 240, bossOre: 4,
  },
  {
    id: 'cinder_crown', name: 'Crown of Cinders', region: 'vale', tx: 108, ty: 54, tier: 8, main: true, rooms: 15, theme: 'citadel',
    desc: 'The Hollow Crown waits at the top of a citadel of black glass.',
    boss: { name: 'The Hollow King', kind: 'king', pattern: 'royal', title: 'The Hollow Crown' },
    rewardGear: 'crown_regalia', bossCoins: 320, bossOre: 5,
  },
  {
    id: 'smugglers', name: 'Smugglers’ Grotto', region: 'coast', tx: 64, ty: 138, tier: 2, main: false, rooms: 6, theme: 'coast',
    desc: 'A hidden cove stacked with crates, lantern oil, and trouble.',
    boss: { name: 'Smuggler King Rook', kind: 'bandit', pattern: 'charge', title: 'King of the Cove' },
    rewardGear: 'echo_shell', bossCoins: 110, bossOre: 2,
  },
  {
    id: 'whispering', name: 'Whispering Barrow', region: 'mistwood', tx: 76, ty: 20, tier: 3, main: false, rooms: 6, theme: 'barrow',
    desc: 'A mossy barrow that repeats your footsteps back to you.',
    boss: { name: 'Whispering Warden', kind: 'ghost', pattern: 'blink', title: 'Echo of the Barrow' },
    rewardGear: 'phantom_lantern', bossCoins: 125, bossOre: 2,
  },
  {
    id: 'mirage', name: 'Mirage Vault', region: 'dunes', tx: 176, ty: 116, tier: 5, main: false, rooms: 7, theme: 'desert',
    desc: 'It appears on no map for long. Inside, the air tastes like lightning.',
    boss: { name: 'Mirage Sphinx', kind: 'scorpion', pattern: 'rain', title: 'Riddle in the Sand' },
    rewardGear: 'mirage_mail', bossCoins: 190, bossOre: 3,
  },
  {
    id: 'frozen', name: 'Frozen Reliquary', region: 'frostpeak', tx: 190, ty: 26, tier: 6, main: false, rooms: 7, theme: 'ice',
    desc: 'A shrine locked in blue ice, humming with an old oath.',
    boss: { name: 'Reliquary Sentinel', kind: 'golem', pattern: 'slam', title: 'Oathbound Guardian' },
    rewardGear: 'shadow_hood', bossCoins: 230, bossOre: 4,
  },
];

export const DUNGEON_BY_ID = Object.fromEntries(DUNGEONS.map((d) => [d.id, d]));
export const REGION_NAMES = Object.fromEntries(Object.values(REGIONS).map((r) => [r.id, r.name]));
export const TOWN_BY_ID = Object.fromEntries(TOWNS.map((t) => [t.id, t]));

export const ENEMIES = {
  slime: { name: 'Gel Slime', hp: 10, dmg: 1, spd: 26, radius: 7, aggro: 115, mat: 'slime_gel', coins: [2, 5], shape: 'slime', ranged: false },
  wolf: { name: 'Dusk Wolf', hp: 16, dmg: 2, spd: 56, radius: 7, aggro: 155, mat: 'wolf_fang', coins: [3, 7], shape: 'wolf', ranged: false },
  bat: { name: 'Gloom Bat', hp: 11, dmg: 2, spd: 62, radius: 6, aggro: 150, mat: 'bat_wing', coins: [2, 6], shape: 'bat', ranged: false },
  spore: { name: 'Sporeling', hp: 18, dmg: 2, spd: 28, radius: 7, aggro: 130, mat: 'spore_cap', coins: [3, 7], shape: 'spore', ranged: false },
  crab: { name: 'Reef Crab', hp: 18, dmg: 2, spd: 28, radius: 7, aggro: 110, mat: 'tide_scale', coins: [4, 8], shape: 'crab', ranged: false },
  skeleton: { name: 'Bone Sentry', hp: 24, dmg: 2, spd: 34, radius: 7, aggro: 150, mat: 'bone_charm', coins: [4, 9], shape: 'skeleton', ranged: false },
  wisp: { name: 'Wisp', hp: 14, dmg: 2, spd: 32, radius: 6, aggro: 175, mat: 'wisp_ember', coins: [5, 10], shape: 'wisp', ranged: true, range: 140 },
  serpent: { name: 'Mire Serpent', hp: 26, dmg: 3, spd: 42, radius: 7, aggro: 150, mat: 'mire_scale', coins: [6, 12], shape: 'serpent', ranged: false },
  ghost: { name: 'Marsh Wraith', hp: 22, dmg: 3, spd: 38, radius: 8, aggro: 170, mat: 'ghost_veil', coins: [7, 13], shape: 'ghost', ranged: false },
  scorpion: { name: 'Dune Scorpion', hp: 30, dmg: 3, spd: 46, radius: 8, aggro: 150, mat: 'sun_shard', coins: [8, 14], shape: 'scorpion', ranged: false },
  golem: { name: 'Stone Golem', hp: 58, dmg: 4, spd: 23, radius: 9, aggro: 140, mat: 'golem_core', coins: [10, 18], shape: 'golem', ranged: false },
  bandit: { name: 'Road Bandit', hp: 30, dmg: 3, spd: 46, radius: 7, aggro: 165, mat: 'wolf_fang', coins: [8, 16], shape: 'bandit', ranged: false },
};

export const BOSS_LOOK = {
  sylvan: { color: '#4f8a3d', accent: '#c7e06a' },
  octo: { color: '#3f8fa8', accent: '#f0d06a' },
  wolf: { color: '#b9d6e5', accent: '#5fb6ff' },
  ghost: { color: '#79c08d', accent: '#d7ffb0' },
  golem: { color: '#c9964a', accent: '#ffe08a' },
  bird: { color: '#6f86b8', accent: '#e8f0ff' },
  bandit: { color: '#7c4a5a', accent: '#f0b36a' },
  scorpion: { color: '#d9a13d', accent: '#fff0a6' },
  king: { color: '#8a4bb8', accent: '#ffb347' },
};

export const TOWN_RESIDENT_ROLES = ['villager', 'fisher', 'child', 'guard', 'trader', 'sailor', 'scholar', 'herbalist'];

export const RESIDENT_NAMES = [
  'Alden', 'Bryn', 'Cora', 'Dax', 'Elowen', 'Finn', 'Greta', 'Hob', 'Iris', 'Jory', 'Kael', 'Lira',
  'Milo', 'Nessa', 'Orin', 'Pippa', 'Quin', 'Rhea', 'Soren', 'Tessa', 'Ula', 'Vance', 'Wren', 'Yara',
  'Zeke', 'Aster', 'Bram', 'Celia', 'Dorian', 'Etta', 'Flint', 'Gale', 'Hana', 'Ivo', 'Juna', 'Kip',
];

export const SPECIAL_NPCS = [
  { id: 'elder_emberfall', town: 'emberfall', name: 'Elder Maren', role: 'elder', dx: 1, dy: 0 },
  { id: 'harbor_saltwind', town: 'saltwind', name: 'Harbor Master Brine', role: 'harbor', dx: -3, dy: 3 },
  { id: 'carto_duneveil', town: 'duneveil', name: 'Sahira the Cartographer', role: 'scholar', dx: 3, dy: 3 },
  { id: 'elder_snowhollow', town: 'snowhollow', name: 'Matron Ysolde', role: 'elder', dx: 1, dy: 0 },
];

// Five named residents live in every town. Quests, deliveries and chatter all refer to these IDs.
const RESIDENT_SPOTS = [
  { dx: -4, dy: 3 },
  { dx: -1, dy: 3 },
  { dx: 4, dy: -2 },
  { dx: -5, dy: -2 },
  { dx: 3, dy: 0 },
];

export const RESIDENTS = [];
TOWNS.forEach((town, ti) => {
  for (let i = 0; i < 5; i++) {
    RESIDENTS.push({
      id: `res_${town.id}_${i}`,
      town: town.id,
      name: RESIDENT_NAMES[(ti * 5 + i) % RESIDENT_NAMES.length],
      role: TOWN_RESIDENT_ROLES[(ti * 3 + i) % TOWN_RESIDENT_ROLES.length],
      dx: RESIDENT_SPOTS[i].dx,
      dy: RESIDENT_SPOTS[i].dy,
      residentIndex: i,
    });
  }
});

export const RESIDENT_BY_ID = Object.fromEntries(RESIDENTS.map((r) => [r.id, r]));

export const SIGNPOST_TEXTS = [
  'Emberfall Vale — “Every road here was once a rabbit trail.”',
  'Mistwood — Keep to the path. Or don’t. The trees have opinions.',
  'Sunreach Coast — Boats at the dock. Mind the tide and the crabs.',
  'Frostpeak — Warm socks, warm heart, cold nose.',
  'Ashen Marsh — If a lantern asks your name, do not answer.',
  'Sunken Dunes — Water is worth more than gold out here.',
  'Highwind Cliffs — Hold the rail. Then hold it tighter.',
];
