// Item, gear, weapon, material and cosmetic definitions.

export const RARITY = {
  common: { name: 'Common', color: '#c7c2b4', mult: 1 },
  fine: { name: 'Fine', color: '#6fd36f', mult: 1.2 },
  rare: { name: 'Rare', color: '#5fb6ff', mult: 1.45 },
  epic: { name: 'Epic', color: '#c77dff', mult: 1.75 },
  legendary: { name: 'Legendary', color: '#ffb84d', mult: 2.1 },
};

export const SLOTS = {
  head: { name: 'Head', icon: '♜' },
  body: { name: 'Body', icon: '♞' },
  charm: { name: 'Charm', icon: '✦' },
};

export const DYE_PALETTE = [
  { name: 'Emberleaf Green', color: '#3f9b4a' },
  { name: 'Crimson', color: '#b83f45' },
  { name: 'Tide Blue', color: '#3c7fb8' },
  { name: 'Gilded Gold', color: '#d4a437' },
  { name: 'Violet Dusk', color: '#7c58b8' },
  { name: 'Snow White', color: '#ddd9cf' },
  { name: 'Moss Brown', color: '#7d6240' },
  { name: 'Ashen Black', color: '#3d3f4a' },
  { name: 'Rose Quartz', color: '#d7729d' },
  { name: 'Sunset Orange', color: '#d97532' },
];

export const SKIN_TONES = [
  { name: 'Porcelain', color: '#f2d0b3' },
  { name: 'Peach', color: '#e8b58f' },
  { name: 'Honey', color: '#d39a6a' },
  { name: 'Bronze', color: '#b07648' },
  { name: 'Umber', color: '#845231' },
  { name: 'Deep Cocoa', color: '#59351f' },
];

export const HAIR_COLORS = [
  { name: 'Chestnut', color: '#6b3e26' },
  { name: 'Golden Blonde', color: '#e2bf6a' },
  { name: 'Raven Black', color: '#2a2630' },
  { name: 'Copper', color: '#b8532d' },
  { name: 'Silver', color: '#c9cbd3' },
  { name: 'Midnight Blue', color: '#304878' },
  { name: 'Rose', color: '#c25d7d' },
  { name: 'Mint', color: '#57b8a0' },
];

export const HAIR_STYLES = ['Short Crop', 'Side Swept', 'Long Flow', 'Battle Braid', 'Wild Spikes', 'Top Bun'];

export const GENDERS = {
  hero: { name: 'Hero', label: 'Masculine' },
  heroine: { name: 'Heroine', label: 'Feminine' },
  neutral: { name: 'Wayfarer', label: 'Androgynous' },
};

export const DEFAULT_APPEARANCE = {
  gender: 'hero',
  hairStyle: 0,
  skin: 1,
  hairColor: 0,
  tunicColor: '#3f9b4a',
};

export const WEAPONS = {
  sword: {
    id: 'sword',
    name: 'Emberleaf Blade',
    icon: '⚔',
    desc: 'A balanced blade that grows keener with every forge.',
    baseDamage: 6,
    perLevel: 3,
    maxLevel: 10,
  },
  bow: {
    id: 'bow',
    name: 'Whisperwood Bow',
    icon: '🏹',
    desc: 'Looses swift arrows. Higher levels strike harder and nock faster.',
    baseDamage: 5,
    perLevel: 2,
    maxLevel: 10,
  },
  boomerang: {
    id: 'boomerang',
    name: 'Gale Boomerang',
    icon: '🌀',
    desc: 'Stuns foes on the way out and back. Higher levels hit harder and fly farther.',
    baseDamage: 3,
    perLevel: 2,
    maxLevel: 10,
  },
};

// Weapon upgrades always cost coins. From level 3 upward they also need Ember Ore.
export function nextUpgradeCost(level) {
  if (level >= 10) return null;
  const coins = Math.round(25 * level * (1 + level * 0.65));
  const ore = level >= 3 ? Math.min(3, Math.floor((level - 1) / 2)) : 0;
  return { coins, ore };
}

export function weaponDamage(profile, kind, gearBonus = 0) {
  const w = WEAPONS[kind];
  if (!w || !profile.ownedWeapons?.[kind]) return 0;
  const lvl = Math.max(1, profile.weapons?.[kind] || 1);
  const bonus = kind === 'bow' ? Math.floor(gearBonus / 2) : gearBonus;
  return w.baseDamage + (lvl - 1) * w.perLevel + bonus;
}

/**
 * Gear definition.
 * def = flat damage reduction; atk = bonus weapon damage; spd = +2% move speed per point;
 * luck = bonus coins and critical chance.
 */
export const GEAR = {
  // ---- Head ----
  scout_hood: { id: 'scout_hood', name: 'Scout Hood', slot: 'head', rarity: 'common', price: 55, def: 1, atk: 0, spd: 2, luck: 0, color: '#6b9d4a', desc: 'A soft hood for long trails.' },
  moss_cap: { id: 'moss_cap', name: 'Moss Cap', slot: 'head', rarity: 'common', price: 70, def: 1, atk: 0, spd: 1, luck: 1, color: '#7aa35a', desc: 'Smells faintly of rain.' },
  iron_helm: { id: 'iron_helm', name: 'Iron Helm', slot: 'head', rarity: 'fine', price: 120, def: 3, atk: 0, spd: 0, luck: 0, color: '#9aa4b2', desc: 'Dented, dependable, and loud.' },
  ranger_cap: { id: 'ranger_cap', name: 'Ranger Cap', slot: 'head', rarity: 'fine', price: 150, def: 2, atk: 0, spd: 3, luck: 2, color: '#3f7f5f', desc: 'Worn by those who know the wild paths.' },
  tide_hood: { id: 'tide_hood', name: 'Tidecaller Hood', slot: 'head', rarity: 'rare', price: 0, def: 3, atk: 0, spd: 2, luck: 3, color: '#4fb3bf', desc: 'Sea mist slides right off it.' },
  frostweave_hood: { id: 'frostweave_hood', name: 'Frostweave Hood', slot: 'head', rarity: 'rare', price: 320, def: 4, atk: 0, spd: 0, luck: 2, color: '#8fd3e8', desc: 'Warm despite its icy sheen.' },
  dune_wrap: { id: 'dune_wrap', name: 'Dune Wrap', slot: 'head', rarity: 'rare', price: 360, def: 3, atk: 0, spd: 4, luck: 0, color: '#d8a24a', desc: 'Keeps sand out and courage in.' },
  sun_visor: { id: 'sun_visor', name: 'Sun Visor', slot: 'head', rarity: 'rare', price: 0, def: 4, atk: 1, spd: 0, luck: 2, color: '#f2c14e', desc: 'Forged under a desert noon.' },
  gale_helm: { id: 'gale_helm', name: 'Galecrest Helm', slot: 'head', rarity: 'rare', price: 460, def: 5, atk: 0, spd: 2, luck: 0, color: '#6f86b8', desc: 'Light as a cloud, hard as a cliff.' },
  shadow_hood: { id: 'shadow_hood', name: 'Shadow Hood', slot: 'head', rarity: 'epic', price: 0, def: 4, atk: 2, spd: 5, luck: 3, color: '#5b4b8a', desc: 'Stolen from a smuggler king.' },
  ember_crown: { id: 'ember_crown', name: 'Emberforged Crown', slot: 'head', rarity: 'legendary', price: 0, def: 7, atk: 3, spd: 0, luck: 3, color: '#ff8a3d', desc: 'The foundry’s finest work.' },
  hollow_circlet: { id: 'hollow_circlet', name: 'Hollow Circlet', slot: 'head', rarity: 'epic', price: 0, def: 5, atk: 2, spd: 1, luck: 4, color: '#c77dff', desc: 'Quiet as a crown without a king.' },

  // ---- Body ----
  traveler_tunic: { id: 'traveler_tunic', name: 'Traveler’s Tunic', slot: 'body', rarity: 'common', price: 20, def: 1, atk: 0, spd: 0, luck: 0, color: '#3f9b4a', desc: 'Your first adventure begins in green.' },
  mossweave_cloak: { id: 'mossweave_cloak', name: 'Mossweave Cloak', slot: 'body', rarity: 'common', price: 90, def: 2, atk: 0, spd: 1, luck: 0, color: '#5c8a3c', desc: 'Woven from Mistwood fibers.' },
  leather_jerkin: { id: 'leather_jerkin', name: 'Leather Jerkin', slot: 'body', rarity: 'fine', price: 150, def: 3, atk: 0, spd: 0, luck: 0, color: '#9c6b3f', desc: 'Sturdy travel leather.' },
  chain_hauberk: { id: 'chain_hauberk', name: 'Chain Hauberk', slot: 'body', rarity: 'fine', price: 240, def: 4, atk: 0, spd: 0, luck: 0, color: '#8b95a3', desc: 'Heavy rings, honest protection.' },
  tidewoven_coat: { id: 'tidewoven_coat', name: 'Tidewoven Coat', slot: 'body', rarity: 'rare', price: 0, def: 4, atk: 0, spd: 2, luck: 2, color: '#3e9fb3', desc: 'The pearl’s glow clings to every thread.' },
  bogshroud: { id: 'bogshroud', name: 'Bogshroud', slot: 'body', rarity: 'rare', price: 0, def: 5, atk: 0, spd: 0, luck: 2, color: '#6b7f3f', desc: 'Marsh-light cannot fool its wearer.' },
  frosthide_armor: { id: 'frosthide_armor', name: 'Frosthide Armor', slot: 'body', rarity: 'rare', price: 400, def: 6, atk: 0, spd: 0, luck: 0, color: '#a9d6e5', desc: 'Thick hide from the high peaks.' },
  dune_raiment: { id: 'dune_raiment', name: 'Dune Raiment', slot: 'body', rarity: 'rare', price: 440, def: 5, atk: 0, spd: 3, luck: 1, color: '#e0b05c', desc: 'Cool silk under a hot sun.' },
  mirage_mail: { id: 'mirage_mail', name: 'Mirage Mail', slot: 'body', rarity: 'rare', price: 0, def: 6, atk: 0, spd: 2, luck: 0, color: '#d59a4a', desc: 'Hard to look at, harder to hit.' },
  gale_cuirass: { id: 'gale_cuirass', name: 'Gale Cuirass', slot: 'body', rarity: 'epic', price: 0, def: 7, atk: 1, spd: 4, luck: 0, color: '#7f95c9', desc: 'The storm’s blessing in steel.' },
  glacial_plate: { id: 'glacial_plate', name: 'Glacial Plate', slot: 'body', rarity: 'epic', price: 0, def: 8, atk: 0, spd: 0, luck: 2, color: '#7bb8d6', desc: 'Frozen for an age, light as morning frost.' },
  emberplate: { id: 'emberplate', name: 'Obsidian Emberplate', slot: 'body', rarity: 'legendary', price: 0, def: 9, atk: 2, spd: 0, luck: 0, color: '#b84a2f', desc: 'Still warm from the foundry fires.' },
  verdant_vestment: { id: 'verdant_vestment', name: 'Verdant Vestment', slot: 'body', rarity: 'epic', price: 0, def: 6, atk: 2, spd: 0, luck: 2, color: '#4fae66', desc: 'A reward for a wood well tended.' },
  crown_regalia: { id: 'crown_regalia', name: 'Crownfire Regalia', slot: 'body', rarity: 'legendary', price: 0, def: 10, atk: 3, spd: 0, luck: 5, color: '#ffd166', desc: 'Worn by the one who ended the Hollow.' },

  // ---- Charm ----
  wayfarer_charm: { id: 'wayfarer_charm', name: 'Wayfarer Charm', slot: 'charm', rarity: 'common', price: 45, def: 1, atk: 0, spd: 0, luck: 1, color: '#c9a66b', desc: 'A little luck for the road.' },
  moss_charm: { id: 'moss_charm', name: 'Moss Charm', slot: 'charm', rarity: 'common', price: 95, def: 1, atk: 0, spd: 1, luck: 2, color: '#7ab55c', desc: 'Forest-folk swear by them.' },
  tide_pendant: { id: 'tide_pendant', name: 'Tide Pendant', slot: 'charm', rarity: 'fine', price: 170, def: 0, atk: 0, spd: 2, luck: 3, color: '#59c3c3', desc: 'Hums when the tide turns.' },
  frost_talisman: { id: 'frost_talisman', name: 'Frost Talisman', slot: 'charm', rarity: 'rare', price: 300, def: 3, atk: 0, spd: 0, luck: 2, color: '#a5e3f2', desc: 'Cold to the touch, warm to the wearer.' },
  sun_anklet: { id: 'sun_anklet', name: 'Sunstone Anklet', slot: 'charm', rarity: 'rare', price: 380, def: 0, atk: 2, spd: 0, luck: 2, color: '#e9b44c', desc: 'Each step rings like a tiny bell.' },
  storm_feather: { id: 'storm_feather', name: 'Storm Feather', slot: 'charm', rarity: 'rare', price: 450, def: 0, atk: 1, spd: 5, luck: 1, color: '#8a9bd6', desc: 'Fell from the tallest peak.' },
  mirebloom_brooch: { id: 'mirebloom_brooch', name: 'Mirebloom Brooch', slot: 'charm', rarity: 'rare', price: 0, def: 2, atk: 0, spd: 0, luck: 4, color: '#c06c84', desc: 'Blooms only in moonlight.' },
  ember_heart: { id: 'ember_heart', name: 'Ember Heart', slot: 'charm', rarity: 'legendary', price: 0, def: 2, atk: 4, spd: 0, luck: 0, color: '#ff6b47', desc: 'A coal that never cools.' },
  echo_shell: { id: 'echo_shell', name: 'Echo Shell', slot: 'charm', rarity: 'epic', price: 0, def: 4, atk: 2, spd: 0, luck: 4, color: '#d9c8ff', desc: 'Whispers of distant waves.' },
  phantom_lantern: { id: 'phantom_lantern', name: 'Phantom Lantern', slot: 'charm', rarity: 'epic', price: 0, def: 0, atk: 3, spd: 0, luck: 3, color: '#8be9c1', desc: 'Its green flame never flickers.' },
  crown_ember: { id: 'crown_ember', name: 'Crown Ember', slot: 'charm', rarity: 'legendary', price: 0, def: 3, atk: 5, spd: 3, luck: 5, color: '#ffb347', desc: 'The last spark of the Hollow Crown.' },
};

export const GEAR_LIST = Object.values(GEAR);

export const CONSUMABLES = {
  potion: { id: 'potion', name: 'Red Potion', icon: '♥', price: 20, heal: 12, desc: 'Restores 3 hearts.' },
  tonic: { id: 'tonic', name: 'Gold Tonic', icon: '✚', price: 42, heal: 20, desc: 'Restores 5 hearts.' },
  elixir: { id: 'elixir', name: 'Ember Elixir', icon: '✹', price: 85, heal: 40, desc: 'Restores 10 hearts.' },
};

export const MATERIALS = {
  // Monster trophies
  slime_gel: { id: 'slime_gel', name: 'Slime Gel', price: 4, desc: 'Wobbly, useful, faintly minty.' },
  wolf_fang: { id: 'wolf_fang', name: 'Wolf Fang', price: 7, desc: 'Sharp enough to carve a notch in a belt.' },
  bat_wing: { id: 'bat_wing', name: 'Bat Wing', price: 6, desc: 'Prized by alchemists and tailors.' },
  spore_cap: { id: 'spore_cap', name: 'Spore Cap', price: 7, desc: 'Do not sniff.' },
  crab_claw: { id: 'crab_claw', name: 'Crab Claw', price: 9, desc: 'Still snapping, somehow.' },
  tide_scale: { id: 'tide_scale', name: 'Tide Scale', price: 12, desc: 'Iridescent coastal treasure.' },
  frost_core: { id: 'frost_core', name: 'Frost Core', price: 16, desc: 'Cold even inside a pack.' },
  bone_charm: { id: 'bone_charm', name: 'Ancient Bone', price: 14, desc: 'Older than any town map.' },
  wisp_ember: { id: 'wisp_ember', name: 'Wisp Ember', price: 18, desc: 'A warm little ghost-light.' },
  mire_scale: { id: 'mire_scale', name: 'Mire Scale', price: 20, desc: 'Slick and faintly glowing.' },
  ghost_veil: { id: 'ghost_veil', name: 'Ghost Veil', price: 22, desc: 'Like holding a cool breath.' },
  sun_shard: { id: 'sun_shard', name: 'Sun Shard', price: 24, desc: 'Glitters with trapped noon light.' },
  storm_feather_mat: { id: 'storm_feather_mat', name: 'Gale Plume', price: 26, desc: 'A feather that points into the wind.' },
  golem_core: { id: 'golem_core', name: 'Golem Core', price: 30, desc: 'A stone heart that still hums.' },
  ember_ore: { id: 'ember_ore', name: 'Ember Ore', price: 180, desc: 'Rare forge ore. Weapons above level 3 demand it.' },
  // Fish
  fish_emberfin: { id: 'fish_emberfin', name: 'Emberfin Trout', price: 14, kind: 'fish', desc: 'A river fish with a copper stripe.' },
  fish_mistscale: { id: 'fish_mistscale', name: 'Mistscale Carp', price: 16, kind: 'fish', desc: 'Its scales look like fog on water.' },
  fish_tide: { id: 'fish_tide', name: 'Tide Mackerel', price: 18, kind: 'fish', desc: 'A quick silver fish of the coast.' },
  fish_glacier: { id: 'fish_glacier', name: 'Glacier Char', price: 26, kind: 'fish', desc: 'Thrives in water that should be ice.' },
  fish_bog: { id: 'fish_bog', name: 'Bog Eel', price: 28, kind: 'fish', desc: 'It stares back. Do not stare back.' },
  fish_dune: { id: 'fish_dune', name: 'Dune Puffer', price: 34, kind: 'fish', desc: 'How did it get in the desert spring?' },
  fish_storm: { id: 'fish_storm', name: 'Storm Ray', price: 38, kind: 'fish', desc: 'Leaps between waves like lightning.' },
  fish_moon: { id: 'fish_moon', name: 'Moon Koi', price: 90, kind: 'fish', desc: 'A rare golden koi said to grant calm.' },
  fish_boot: { id: 'fish_boot', name: 'Old Boot', price: 2, kind: 'fish', desc: 'Someone, somewhere, is missing this.' },
};

export const MATERIAL_LIST = Object.values(MATERIALS);

export const GEAR_BY_ID = GEAR;
