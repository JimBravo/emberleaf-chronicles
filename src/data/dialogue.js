// Ambient and special dialogue. Residents pick lines based on role, town, time and progress.

import { REGIONS, TOWNS, TOWN_BY_ID, RESIDENT_BY_ID } from './worlddata.js';
import { SIDE_QUEST_LIST } from './quests.js';
import { timePhase } from '../game/time.js';

const ROLE_LINES = {
  villager: (c) => [
    `Have you walked the road through ${c.regionName}? Mind the tall grass; the slimes have been bold lately.`,
    `I heard the ${c.townName} Quest Board is looking for helping hands. Coin for honest work, they say.`,
    `If you find gear you don’t need, Curio & Trade will buy it. And they’ll sell it right back if you change your mind.`,
    `A traveler told me the islands south of here have chests nobody has opened. You’d need a boat, of course.`,
    `They say the beacons can be lit by anyone brave enough to reach them. The more light, the safer the roads feel.`,
  ],
  fisher: (c) => [
    `The ${c.fishName} are biting in ${c.regionName}. Cast at a ripple, wait for the bobber to hit the glowing strip, then reel.`,
    `You can fish from a boat too, you know. Press F while you’re afloat. The big ones like deep water.`,
    `I once hooked something that pulled my whole boat sideways. Turned out to be an old boot. A very strong old boot.`,
  ],
  child: (c) => [
    `Mister, did you know there’s a secret on every island? I’m going to be a sailor when I’m big. Or a baker.`,
    `I saw a bat the size of my head! I wasn’t scared. I was only shouting.`,
    `When I grow up I’m going to forge a sword that glows in the dark. The smith says that’s just a lantern, but what does he know?`,
    `Tag! You’re it! …Wait, don’t tag me. You look fast.`,
  ],
  guard: (c) => [
    `Move along, traveler. And keep your blade handy after dark; ${c.townName} is peaceful, not sleepy.`,
    `The roads are marked, but the paths between them are where the stories live. Check your map now and then.`,
    `We lost two patrols near the old dungeon. If you go in, clear every room before moving on. The seals open only when the guardians fall.`,
    c.hour >= 19 || c.hour < 6 ? `Curfew? No curfew. But I’d not wander the wilds at this hour without a few extra hearts.` : `Long day. I’d trade my spear for a warm bowl of stew and a soft bed.`,
  ],
  trader: (c) => [
    `Buy low, sell high, and never sell your only tunic. I’ve made that mistake. It was a cold week.`,
    `Ember Ore? Duneveil sells it, when the caravan gets through. Bosses and golems carry it too. Save yours for the high forge levels.`,
    `The best gear isn’t in any shop. It’s in the bottom of a dungeon, or on an island nobody bothered to visit.`,
  ],
  sailor: (c) => [
    `Dock’s just down the road. Step onto the boards, press E, and you’re a captain. A very small captain.`,
    `Tide’s kind today. That won’t last. If you sail far, watch your hull; there’s no shame in turning back to shore.`,
    c.hour < 5 || c.hour >= 20 ? `Night sea is pretty, but the fish don’t care for lantern light. Come back at dawn.` : `Sun’s high. Good day to find an island with your name on it.`,
  ],
  scholar: (c) => [
    `The Hollow King was not always a king, you know. Once he was a lamplighter who thought the dark owed him something.`,
    `Each region keeps bits of the old story. I’ve marked what I can on your map; the rest is for you to walk.`,
    `Dungeons are strange places. Clear one and it stays quiet for three days. Then the dark forgets its manners and lets the old tenants back in.`,
  ],
  herbalist: (c) => [
    `Red Potion for scrapes, Gold Tonic for bad days, Ember Elixir for the days you’d rather forget. Press Q in a pinch.`,
    `Fairy springs are worth the detour. Step close and press E: they mend every heart, free of charge.`,
    `Campfires aren’t as cozy as an inn bed, but they’ll pass eight hours and put some color back in your cheeks.`,
  ],
  elder: (c) => [
    `Sit a while, wanderer. ${c.townName} has seen worse days and will see better ones.`,
    `Every hero needs a tailor as much as a sword. Don’t forget to make yourself look the part.`,
    `The dark is not empty, child. It is full of things that would rather you stayed home. Pack a potion or three.`,
  ],
  harbor: (c) => [
    `Saltwind’s docks are open. Launch from the gold-ring post, sail where the map goes pale, and come back with a story.`,
    `If a lantern asks your name out on the water, it’s probably a reflection. Probably.`,
  ],
};

const SPECIAL_LINES = {
  elder_emberfall: [
    `Come in, come in. The hearth is warm and the kettle is louder than the storm.`,
    `The Hollow Crown is more than a tale. Light the beacons and you’ll see.`,
  ],
  harbor_saltwind: [
    `Tidecaller Morvane has been singing under the cliffs again. Three ships heard it, and two came back empty.`,
  ],
  carto_duneveil: [
    `Sunscar Sanctum only shows its door when the light is right. I’ve drawn the only honest map of it.`,
  ],
  elder_snowhollow: [
    `Frostfang Barrow was sealed with ice and oath. One of those is cracking. I’ll let you guess which.`,
  ],
};

const RUMORS = [
  'Rumor says a ghost in Mirelight Crypt counts every coin that ever crossed its bridge.',
  'They say the Galecrest winds can carry a boomerang further than any arm.',
  'An old song claims the Hollow King’s crown was forged from a single dying ember.',
  'A fisher swears there is a golden koi in every region’s water, if you’re patient and lucky.',
  'The blacksmith in Cliffside says Ember Ore sings when it’s struck. Then he charges you more.',
  'Nobody has counted all the chests in Emberleaf. People have tried. People have gotten distracted by slimes.',
  'A camp south of the dunes marks the halfway point to the Sunken Steps. Bring water.',
  'The beacons were built by six sisters, one for each region. Only four of their names survived.',
];

export function dialogueForNpc(npc, ctx) {
  const hour = ctx?.hour ?? 12;
  const phase = timePhase(hour);
  const town = TOWN_BY_ID[npc.town] || { name: 'Emberleaf', region: 'vale', id: 'emberfall' };
  const region = REGIONS[town.region] || REGIONS.vale;
  const regionName = region.name;
  const info = { townName: town.name, regionName, fishName: region.fishName, hour };

  // Special story characters get a first line about their role, then a random rumor.
  if (SPECIAL_LINES[npc.id]) {
    const specific = SPECIAL_LINES[npc.id];
    const line = specific[Math.floor(Math.random() * specific.length)];
    const extra = RUMORS[Math.floor(Math.random() * RUMORS.length)];
    return `${line}<br><br><span class="dialogue-whisper">${extra}</span>`;
  }
  if (npc.special) {
    return RUMORS[Math.floor(Math.random() * RUMORS.length)];
  }
  const lines = (ROLE_LINES[npc.role] || ROLE_LINES.villager)(info);
  let text = lines[Math.floor(Math.random() * lines.length)];
  // Time-of-day flavor.
  if (phase === 'night' && Math.random() < 0.45) {
    text += '<br><br><span class="dialogue-whisper">“Late for a stroll. The lanterns are lit, at least.”</span>';
  } else if (phase === 'dawn' && Math.random() < 0.35) {
    text += '<br><br><span class="dialogue-whisper">“Morning air does half the healing before breakfast does the rest.”</span>';
  }
  // Point toward a nearby open side quest in this town now and then.
  if (Math.random() < 0.3) {
    const open = SIDE_QUEST_LIST.filter((q) => q.town === town.id && !ctx?.profile?.side?.completed?.[q.id] && !ctx?.profile?.side?.active?.[q.id]);
    if (open.length) {
      const q = open[Math.floor(Math.random() * open.length)];
      const giver = RESIDENT_BY_ID[q.giver];
      text += `<br><br><span class="dialogue-whisper">“If you’re looking for work, ${giver?.name || 'someone here'} pinned a notice about “${q.title}” on the board.”</span>`;
    }
  }
  return text;
}

export function elderHallLore(townId) {
  const lore = {
    mossmere: 'Keeper Orrin: “Mistwood gives freely to those who ask politely and carry a lantern. The Hollow took without asking. That is the whole difference.”',
    saltwind: 'Harbor Master Brine: “The sea remembers every ship. Tidecaller Grotto is where it keeps the ones it liked least.”',
    cliffside: 'Foreman Haldor: “Galecrest Spire was a lighthouse once. Then the wind got ideas.”',
    snowhollow: 'Matron Ysolde: “We bury our kings deep and our soup hot. One of those traditions is about to be tested.”',
    bogwater: 'Warden Fenwick: “The marsh lanterns are not lost souls. They are old promises. Some of them would like a word.”',
    duneveil: 'Archivist Sahira: “The dunes keep excellent records. Unfortunately, they keep them under forty feet of sand.”',
    emberfall: 'Elder Maren: “Every road in Emberleaf starts at this hearth. Some of them even come back.”',
  };
  return lore[townId] || lore.emberfall;
}
