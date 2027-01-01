import { PACKS } from './packs.js';

// Paleo: our own cards, made for the rules of the board game.
// need: skills that must be there. discard: cards from the own deck.
// cost: from the camp. gain and lose: what happens. out: the card leaves the game.

export const SKILLS = { might: ['Strength', ':pamight:'], sense: ['Awareness', ':pasense:'], craft: ['Skill', ':pacraft:'] };
export const STUFF = { food: ['Food', ':pafood:'], wood: ['Wood', ':pawood:'], stone: ['Stone', ':pastone:'], fur: ['Fur', ':pafur:'],
  // Only some packs bring these.
  grain: ['Grain', ':pagrain:'], trap: ['Trap', ':patrap:'], glass: ['Black glass', ':paglass:'], egg: ['Giant egg', ':paegg:'] };

// A tool works once. `adds` counts for one card.
export const TOOLS = {
  torch: { name: 'Torch', icon: ':patorch:', cost: { wood: 1 }, adds: { sense: 2 } },
  axe: { name: 'Stone axe', icon: ':paaxe:', cost: { wood: 1, stone: 1 }, adds: { craft: 2 } },
  spear: { name: 'Spear', icon: ':paspear:', cost: { wood: 1, stone: 1 }, adds: { might: 2 } },
  charm: { name: 'Talisman', icon: ':pacharm:', cost: { fur: 1 }, adds: {}, text: 'Ignore one danger.' },
  bow: { name: 'Bow', icon: ':pabow:', cost: { wood: 2 }, adds: { might: 3 } },
  lamp: { name: 'Oil lamp', icon: ':palamp:', cost: { stone: 1, food: 1 }, adds: { sense: 3 } },
  raft: { name: 'Raft', icon: ':paraft:', cost: { wood: 2 }, adds: {}, text: 'You can pick from the river deck.' },
  hatchet: { name: 'Black hatchet', icon: ':pahatchet:', cost: { wood: 1, glass: 1 }, adds: { might: 2, craft: 2 } },
  needle: { name: 'Needle', icon: ':paneedle:', cost: { stone: 1 }, adds: { craft: 2 } },
};
export const BASIC = ['torch', 'axe', 'spear'];
export const IDEAS = ['charm', 'bow', 'lamp', 'needle'];

export const BACKS = {
  forest: ['Forest', ':pine:'], river: ['River', ':river:'], mountain: ['Mountain', ':mountain:'],
  camp: ['Camp', ':hut:'], danger: ['Danger', ':hazard:'], dream: ['Dream', ':thought:'],
};

const person = (name, icon, skills, hearts, tool = null) => ({ name, icon, skills, hearts, tool });
export const PEOPLE = [
  person('Hunter', ':beardman:', { might: 1 }, 2, 'spear'), person('Runner', ':runner:', { might: 1 }, 2), person('Fighter', ':wrestler:', { might: 2 }, 1),
  person('Climber', ':climber:', { might: 1, craft: 1 }, 1), person('Fisher', ':fishing:', { might: 1, sense: 1 }, 1),
  person('Scout', ':curlywoman:', { sense: 1 }, 2, 'torch'), person('Elder', ':elder:', { sense: 2 }, 1), person('Shaman', ':wizard:', { sense: 1 }, 2, 'charm'),
  person('Watcher', ':blondman:', { sense: 1 }, 3), person('Tracker', ':redhead:', { sense: 1, might: 1 }, 1),
  person('Crafter', ':smith:', { craft: 1 }, 2, 'axe'), person('Healer', ':doctor:', { craft: 1, sense: 1 }, 1), person('Painter', ':painter:', { craft: 2 }, 1),
  person('Weaver', ':yarn:', { craft: 1 }, 3), person('Cook', ':cook:', { craft: 1 }, 2), person('Digger', ':pickaxe:', { might: 1 }, 3),
];
export const FOLK = PEOPLE.length;
// These come only with a card: four heroes, four young people.
PEOPLE.push(
  person('Bru the strong', '', { might: 3 }, 2), person('Ima the fast', '', { sense: 2, might: 1 }, 2), person('Oto the wise', '', { sense: 2, craft: 1 }, 2), person('Sena the clever', '', { craft: 3 }, 2),
  person('Young warrior', '', { might: 2 }, 2), person('Young scout', '', { sense: 2 }, 2), person('Young crafter', '', { craft: 2 }, 2), person('Young talent', '', { might: 1, sense: 1, craft: 1 }, 2),
);

const card = (back, name, icon, ...options) => ({ back, name, icon, options });
const danger = (name, icon, ...options) => ({ back: 'danger', name, icon, danger: true, options });
const out = (made) => ({ ...made, out: true });
const times = (n, made) => Array.from({ length: n }, () => made);
const FORCED = (lose) => ({ lose });

const BASE = [
  ...times(3, card('forest', 'Berries', ':berries:', { gain: { food: 2 } }, { discard: 1, gain: { food: 3 } })),
  ...times(3, card('forest', 'Old trees', ':tree:', { gain: { wood: 1 } }, { need: { craft: 1 }, discard: 1, gain: { wood: 3 } })),
  card('forest', 'Deer', ':deer:', { need: { might: 2 }, discard: 1, gain: { food: 4, fur: 1 } }, { need: { sense: 1 }, gain: { food: 1 } }),
  card('forest', 'Beehive', ':bee:', { need: { sense: 2 }, gain: { food: 3, heal: 1 } }, { gain: { food: 2 }, lose: { wound: 1 } }),
  card('forest', 'Stranger', ':person:', { cost: { food: 2 }, gain: { person: 1 } }, { need: { sense: 2 }, gain: { person: 1 } }),
  ...times(3, card('river', 'Fishing spot', ':fish:', { gain: { food: 2 } }, { need: { sense: 1 }, discard: 1, gain: { food: 4 } })),
  card('river', 'Beavers', ':beaver:', { need: { might: 1 }, discard: 1, gain: { fur: 1, food: 1 } }, { need: { sense: 1 }, gain: { wood: 2 } }),
  card('river', 'Healing spring', ':steam:', { gain: { heal: 2 } }, { discard: 1, gain: { dream: 1 } }),
  ...times(3, card('mountain', 'Loose rocks', ':rocks:', { gain: { stone: 1 } }, { need: { might: 1 }, discard: 1, gain: { stone: 3 } })),
  card('mountain', 'Goats', ':goat:', { need: { might: 2 }, discard: 1, gain: { food: 3, fur: 1 } }, { need: { sense: 1 }, gain: { food: 1 } }),
  card('mountain', 'Lookout', ':mountain:', { need: { sense: 1 }, gain: { dream: 1 } }, { discard: 2, gain: { person: 1 } }),
  ...times(3, card('camp', 'Workshop', ':tools:', { gain: { craft: 2 } }, { need: { craft: 2 }, gain: { idea: 1, craft: 1 } })),
  card('camp', 'Fireplace', ':campfire:', { gain: { heal: 2 } }, { cost: { food: 2 }, gain: { person: 1 } }),
  card('camp', 'Story night', ':music:', { gain: { dream: 1 } }, { need: { craft: 1 }, gain: { idea: 1 } }),
  card('camp', 'Cave wall', ':hand:', { need: { craft: 3 }, cost: { stone: 2, wood: 1 }, discard: 1, gain: { paint: 1 } }),
  danger('Wolf', ':wolf:', { need: { might: 2 }, gain: { fur: 1 } }, FORCED({ wound: 1 })),
  danger('Snake', ':snake:', { need: { sense: 2 } }, FORCED({ wound: 1 })),
  danger('Lost in the fog', ':fog:', { need: { sense: 1 }, discard: 1, gain: { dream: 1 } }, { discard: 3 }, FORCED({ wound: 1 })),
  danger('Rockfall', ':rocks:', { need: { craft: 2 }, gain: { stone: 2 } }, FORCED({ wound: 1 })),
];

// The packs. A game can mix them freely, two are normal. `night` must be paid every night.
// New packs go to the end: saved games keep the numbers of the cards.
export const MODULES = {
  herd: {
    name: 'The great herd', picture: 'Mammoth', text: 'Hunt the mammoths. The tribe needs a feast every night.',
    night: { text: 'Feast', cost: { food: 3 } },
    cards: [
      ...times(3, out(card('mountain', 'Mammoth', ':mammoth:', { need: { might: 5 }, discard: 1, gain: { food: 6, fur: 1, paint: 1 } }, { need: { sense: 1 }, stay: true, gain: { food: 1 } }))),
      card('forest', 'Fresh tracks', ':paw:', { need: { sense: 1 }, gain: { food: 2 } }, { discard: 2, gain: { dream: 1 } }),
      danger('Angry bull', ':bull:', { need: { might: 3 }, gain: { food: 4 } }, FORCED({ wound: 1 })),
      danger('Stampede', ':wind:', { need: { sense: 2 } }, { discard: 3 }, FORCED({ wound: 1 })),
    ],
  },
  winter: {
    name: 'The long winter', picture: 'Ice cave', text: 'Keep the fire burning and find the ice caves.',
    night: { text: 'Fire', cost: { wood: 2 } },
    cards: [
      ...times(3, out(card('mountain', 'Ice cave', ':ice:', { need: { sense: 4 }, discard: 2, gain: { paint: 1 } }, { stay: true, gain: { stone: 1 } }))),
      card('forest', 'Fallen trunk', ':logs:', { gain: { wood: 2 } }, { need: { might: 2 }, gain: { wood: 4 } }),
      danger('Snow storm', ':snowcloud:', { cost: { wood: 1 } }, { discard: 3 }, FORCED({ wound: 1 })),
      danger('Thin ice', ':snowflake:', { need: { craft: 2 }, gain: { food: 2 } }, FORCED({ wound: 1 })),
    ],
  },
  wolves: {
    name: 'The wolf pack', picture: 'Wolf den', text: 'The wolves come closer. Win them over, or drive them away.',
    night: { text: 'Scraps for the wolves', cost: { food: 1 } },
    cards: [
      ...times(2, out(card('forest', 'Wolf den', ':wolf:', { need: { might: 4 }, discard: 1, gain: { fur: 2, paint: 1 } }, { need: { sense: 1 }, stay: true, gain: { fur: 1 } }))),
      out(card('forest', 'Lonely pup', ':dog:', { cost: { food: 3 }, need: { sense: 2 }, gain: { paint: 1 } }, { stay: true, gain: { heal: 1 } })),
      card('river', 'Bones', ':bone:', { gain: { stone: 1, food: 1 } }, { need: { craft: 1 }, gain: { stone: 2 } }),
      danger('Howling night', ':fullmoon:', { need: { sense: 2 }, gain: { dream: 1 } }, FORCED({ wound: 1 })),
      danger('Hungry pack', ':wolf:', { need: { might: 3 }, gain: { fur: 2 } }, { cost: { food: 3 } }, FORCED({ wound: 1 })),
    ],
  },
  mammothbone: {
    name: 'The great hut', picture: 'Build the hut', text: 'Build a hut for the whole tribe. New people join you.',
    night: { text: 'Repairs', cost: { stone: 1 } },
    cards: [
      ...times(3, out(card('camp', 'Build the hut', ':crane:', { need: { craft: 3 }, cost: { wood: 3, stone: 1 }, gain: { paint: 1 } }, { stay: true, gain: { heal: 1 } }))),
      card('river', 'Travellers', ':twins:', { cost: { food: 3 }, gain: { person: 1, idea: 1 } }, { gain: { stone: 1 } }),
      card('forest', 'Clay pit', ':vase:', { gain: { stone: 1 } }, { need: { craft: 1 }, gain: { idea: 1 } }),
      danger('Collapse', ':boom:', { need: { craft: 3 }, gain: { wood: 2 } }, FORCED({ wound: 1 })),
    ],
  },
  coast: {
    name: 'The wild coast', picture: 'Boat trip', text: 'Build a boat and find the islands.',
    night: { text: 'Mend the boat', cost: { wood: 1 } },
    cards: [
      ...times(3, out(card('river', 'Boat trip', ':canoe:', { need: { craft: 2, sense: 1 }, cost: { wood: 2 }, discard: 1, gain: { paint: 1 } }, { stay: true, gain: { food: 1 } }))),
      card('river', 'Shells', ':crab:', { gain: { food: 1, stone: 1 } }, { need: { sense: 1 }, discard: 1, gain: { food: 4 } }),
      danger('High tide', ':wave:', { need: { sense: 2 }, gain: { wood: 1 } }, { discard: 2 }, FORCED({ wound: 1 })),
      danger('Shark', ':shark:', { need: { might: 3 }, gain: { food: 4 } }, FORCED({ wound: 1 })),
    ],
  },
  volcano: {
    name: 'The fire mountain', picture: 'Crater', text: 'The mountain smokes. Climb up to the crater before it breaks out.',
    night: { text: 'Gift for the mountain', cost: { stone: 1 } },
    cards: [
      ...times(3, out(card('mountain', 'Crater', ':volcano:', { need: { might: 2, sense: 2 }, discard: 2, gain: { paint: 1 } }, { stay: true, gain: { stone: 2 } }))),
      card('mountain', 'Black glass', ':gem:', { gain: { stone: 2 } }, { need: { craft: 2 }, gain: { idea: 1, stone: 1 } }),
      danger('Lava', ':fire:', { need: { sense: 3 }, gain: { stone: 2 } }, { discard: 3 }, FORCED({ wound: 1 })),
      danger('Ash rain', ':cloud:', { cost: { food: 1 } }, { need: { craft: 2 } }, FORCED({ wound: 1 })),
    ],
  },
  neighbors: {
    name: 'The other tribe', picture: 'Feast of friends', text: 'Strangers live behind the hills. Make friends with gifts.',
    night: { text: 'Food for the guests', cost: { food: 2 } },
    cards: [
      ...times(3, out(card('camp', 'Feast of friends', ':drum:', { need: { craft: 1, sense: 1 }, cost: { food: 3, fur: 1 }, gain: { paint: 1 } }, { stay: true, gain: { dream: 1 } }))),
      card('forest', 'Trade', ':gift:', { cost: { wood: 1 }, gain: { food: 2, fur: 1 } }, { cost: { stone: 1 }, gain: { fur: 2 } }),
      danger('Night raid', ':thief:', { need: { might: 2 }, gain: { fur: 1 } }, { cost: { food: 2 } }, FORCED({ wound: 1 })),
      danger('Quarrel', ':boom:', { need: { sense: 2 }, gain: { food: 1 } }, FORCED({ wound: 1 })),
    ],
  },
  fever: {
    name: 'The fever', picture: 'Rare herb', text: 'The tribe is ill. Find the rare herbs and keep the sick warm.',
    night: { text: 'Furs for the sick', cost: { fur: 1 } },
    cards: [
      ...times(3, out(card('forest', 'Rare herb', ':clover:', { need: { sense: 3 }, discard: 1, gain: { paint: 1, heal: 1 } }, { stay: true, gain: { heal: 1 } }))),
      card('river', 'Trap line', ':paw:', { gain: { fur: 1 } }, { need: { craft: 1 }, discard: 1, gain: { fur: 2, food: 1 } }),
      danger('Bad water', ':drop:', { need: { craft: 2 } }, { cost: { food: 1 } }, FORCED({ wound: 1 })),
      danger('Fever dreams', ':cloud:', { need: { sense: 2 }, gain: { dream: 1 } }, FORCED({ wound: 1 })),
    ],
  },
};
Object.assign(MODULES, PACKS);

const DREAMS = [
  out(card('dream', 'The spirit animal', ':owl:', { gain: { idea: 1 } }, { gain: { heal: 3 } })),
  out(card('dream', 'A secret valley', ':desert:', { gain: { food: 4 } }, { gain: { wood: 2, stone: 1 } })),
  out(card('dream', 'The lost child', ':child:', { cost: { food: 1 }, gain: { person: 1 } }, { gain: { food: 1 } })),
  out(card('dream', 'Hands on the wall', ':hand:', { need: { craft: 3 }, discard: 1, gain: { paint: 1 } }, { gain: { stone: 2 } })),
  out(card('dream', 'The white deer', ':deer:', { need: { sense: 3 }, discard: 1, gain: { paint: 1 } }, { gain: { food: 2 } })),
  out(card('dream', 'Courage', ':fire:', { gain: { craft: 2 } }, { gain: { heal: 2 } })),
];

// One list with all cards. The state only keeps their numbers.
export const CARDS = [];
const add = (list) => list.map((c) => CARDS.push(c) - 1);
export const SETS = { base: add(BASE), dreams: add(DREAMS) };
for (const [id, module] of Object.entries(MODULES)) SETS[id] = add(module.cards);
