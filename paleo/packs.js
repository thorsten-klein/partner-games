// Paleo: more card packs, each with its own special rule. All cards are our own.
// setup: what the pack brings at the start. New words on a card:
//   give: tools that you lay down. join: this person comes to you. river: the card lies in the river deck.
//   mood: the jungle tribe must be friendly. turn: their mood changes. hit, saved: goals besides the pictures.

const card = (back, name, ...options) => ({ back, name, options });
const danger = (name, ...options) => ({ back: 'danger', name, danger: true, options });
const out = (made) => ({ ...made, out: true });
const river = (made) => ({ ...made, river: true });
const times = (n, made) => Array.from({ length: n }, () => made);
const hurt = (wound) => ({ lose: { wound } });

export const PACKS = {
  valley: {
    name: 'The green valley', picture: 'Field', text: 'Stay in one place and grow grain. Grain feeds the fields of tomorrow.',
    setup: { camp: { grain: 2 } }, night: { text: 'Seeds', cost: { grain: 1 } },
    cards: [
      ...times(3, out(card('camp', 'Field', { need: { craft: 2 }, cost: { grain: 2, wood: 1 }, gain: { paint: 1 } }, { stay: true, gain: { grain: 2 } }))),
      ...times(2, card('forest', 'Wild grain', { gain: { grain: 2 } }, { need: { sense: 1 }, discard: 1, gain: { grain: 3, food: 1 } })),
      card('camp', 'Bread oven', { cost: { grain: 1 }, gain: { food: 4 } }, { gain: { heal: 1 } }),
      danger('Boar in the field', { need: { might: 2 }, gain: { food: 3 } }, { cost: { grain: 2 } }, hurt(1)),
      danger('Hail', { need: { craft: 2 } }, { cost: { wood: 1 } }, hurt(1)),
    ],
  },
  nextstep: {
    name: 'The next step', picture: 'Masterpiece', text: 'Make better tools. Give good tools away for a picture.',
    setup: { ideas: 2 }, night: { text: 'New handles', cost: { wood: 1 } },
    cards: [
      out(card('camp', 'Masterpiece', { give: { axe: 1, spear: 1 }, gain: { paint: 1 } }, { stay: true, gain: { craft: 2 } })),
      out(card('camp', 'Masterpiece', { give: { torch: 1, axe: 1 }, gain: { paint: 1 } }, { stay: true, gain: { craft: 2 } })),
      out(card('camp', 'Masterpiece', { give: { spear: 1, torch: 1 }, gain: { paint: 1 } }, { stay: true, gain: { craft: 2 } })),
      card('mountain', 'Flint', { gain: { stone: 2 } }, { need: { craft: 1 }, gain: { stone: 1, craft: 1 } }),
      card('forest', 'Good wood', { gain: { wood: 2 } }, { need: { craft: 1 }, gain: { wood: 1, craft: 1 } }),
      danger('Burning workshop', { need: { craft: 3 }, gain: { idea: 1, craft: 1 } }, { cost: { wood: 2 } }, hurt(1)),
    ],
  },
  heroes: {
    name: 'The four heroes', picture: 'The wish of Bru', text: 'Four heroes sit at your fire. Fulfil their wishes, and they join you.',
    night: { text: 'Heroes are hungry', cost: { food: 2 } },
    cards: [
      out(card('camp', 'The wish of Bru', { cost: { food: 5 }, join: 16, gain: { paint: 1 } }, { stay: true, gain: { heal: 1 } })),
      out(card('camp', 'The wish of Ima', { need: { sense: 2 }, give: { torch: 1 }, join: 17, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      out(card('camp', 'The wish of Oto', { cost: { fur: 2 }, join: 18, gain: { paint: 1 } }, { stay: true, gain: { dream: 1 } })),
      out(card('camp', 'The wish of Sena', { cost: { wood: 2, stone: 2 }, join: 19, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      card('forest', 'Hunt with the heroes', { need: { might: 1 }, gain: { food: 2, fur: 1 } }, { gain: { food: 2 } }),
      danger('Cave bear', { need: { might: 4 }, gain: { food: 4, fur: 2 } }, { need: { sense: 2 } }, hurt(1)),
    ],
  },
  wideriver: {
    name: 'The wide river', picture: 'The far bank', text: 'Make a raft. With it you can pick from the river deck too.',
    setup: { recipes: ['raft'] }, night: { text: 'New ropes', cost: { wood: 1 } },
    cards: [
      ...times(3, river(out(card('river', 'The far bank', { need: { sense: 2 }, gain: { paint: 1 } }, { stay: true, gain: { food: 2 } })))),
      river(card('river', 'Sandbank', { gain: { stone: 2 } }, { need: { sense: 1 }, gain: { food: 3, fur: 1 } })),
      river(card('river', 'Giant catfish', { need: { might: 2 }, gain: { food: 6 } }, { gain: { food: 1 } })),
      river(danger('Rapids', { need: { craft: 2 }, gain: { wood: 2 } }, { give: { raft: 1 } }, hurt(1))),
      ...times(2, card('river', 'Reeds', { gain: { wood: 1, craft: 1 } }, { need: { craft: 1 }, gain: { wood: 3 } })),
    ],
  },
  whitehands: {
    name: 'The white hands', picture: 'Camp of the white hands', text: 'A wild tribe attacks. Your warriors can take six wounds for you.',
    setup: { guards: 6 }, night: { text: 'Food for the warriors', cost: { food: 2 } },
    cards: [
      ...times(3, out(card('mountain', 'Camp of the white hands', { need: { might: 4 }, discard: 1, gain: { paint: 1, fur: 1 } }, { stay: true, lose: { wound: 1 }, gain: { stone: 2 } }))),
      card('camp', 'Training', { gain: { guard: 1, heal: 1 } }, { cost: { food: 2 }, gain: { guard: 3 } }),
      ...times(2, danger('Ambush', { need: { might: 3 }, gain: { fur: 1 } }, hurt(2))),
      danger('Spears in the dark', { need: { sense: 2 } }, hurt(2)),
    ],
  },
  beast: {
    name: 'The beast', picture: 'The beast', text: 'Something follows you. To win, you must also hit the beast four times.',
    setup: { quest: { beast: 4 } }, night: { text: 'Keep a fire', cost: { wood: 1 } },
    cards: [
      ...times(2, out(card('mountain', 'Den of the beast', { need: { sense: 2, might: 1 }, discard: 1, gain: { paint: 1 } }, { stay: true, gain: { stone: 1 } }))),
      ...times(2, card('forest', 'Trail of the beast', { need: { sense: 2 }, gain: { hit: 1 } }, { gain: { food: 1 } })),
      card('forest', 'Pitfall', { need: { craft: 2 }, cost: { wood: 1 }, gain: { hit: 2 } }, { gain: { wood: 1 } }),
      ...times(2, danger('The beast', { need: { might: 4 }, gain: { hit: 2, fur: 1 } }, { need: { sense: 2 } }, hurt(2))),
    ],
  },
  birds: {
    name: 'The terror birds', picture: 'Giant nest', text: 'Collect the giant eggs. At night one egg hatches.',
    setup: { camp: { egg: 1 } }, night: { text: 'An egg hatches', cost: { egg: 1 } },
    cards: [
      ...times(3, card('forest', 'Giant nest', { gain: { egg: 1 } }, { need: { sense: 2 }, discard: 1, gain: { egg: 3 } })),
      ...times(3, out(card('camp', 'Egg shells', { need: { craft: 1 }, cost: { egg: 3 }, gain: { paint: 1 } }, { stay: true, gain: { heal: 1 } }))),
      danger('Terror bird', { need: { might: 3 }, gain: { food: 5 } }, { cost: { egg: 1 } }, hurt(1)),
      danger('Angry mother', { need: { sense: 3 }, gain: { egg: 2 } }, { cost: { egg: 2 } }, hurt(1)),
    ],
  },
  initiation: {
    name: 'The initiation', picture: 'Trial of strength', text: 'Four young people must pass a trial. Bring them the right tools, and they join you.',
    night: { text: 'Food for the young ones', cost: { food: 1 } },
    cards: [
      out(card('mountain', 'Trial of strength', { give: { spear: 2 }, join: 20, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      out(card('mountain', 'Trial of eyes', { give: { torch: 2 }, join: 21, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      out(card('mountain', 'Trial of hands', { give: { axe: 2 }, join: 22, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      out(card('mountain', 'The great trial', { give: { spear: 1, torch: 1, axe: 1 }, join: 23, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } })),
      ...times(2, card('camp', 'Practice', { gain: { craft: 2 } }, { gain: { wood: 1, stone: 1 } })),
      danger('Too eager', { need: { sense: 2 }, gain: { dream: 1 } }, { discard: 2 }, hurt(1)),
    ],
  },
  nightfall: {
    name: 'Animals of the night', picture: 'Night hunt', text: 'At night the animals come to your camp. Only a trap stops them.',
    setup: { camp: { trap: 1 } }, night: { text: 'Animals in the camp', cost: { trap: 1 } },
    cards: [
      ...times(3, out(card('forest', 'Night hunt', { need: { might: 1 }, cost: { trap: 2 }, gain: { paint: 1, food: 2 } }, { stay: true, gain: { fur: 1 } }))),
      ...times(3, card('forest', 'Set traps', { cost: { wood: 1 }, gain: { trap: 2 } }, { need: { craft: 2 }, gain: { trap: 2 } })),
      danger('Glowing eyes', { cost: { trap: 1 }, gain: { food: 3 } }, { need: { might: 3 }, gain: { fur: 2 } }, hurt(1)),
      danger('Swarm of bats', { need: { sense: 2 } }, { discard: 2 }, hurt(1)),
    ],
  },
  jungle: {
    name: 'The jungle tribe', picture: 'Temple in the jungle', text: 'This tribe is friendly or angry. They show you the temple only while they are friendly.',
    setup: { mood: 'friendly' }, night: { text: 'Gift for the jungle tribe', cost: { food: 1 } },
    cards: [
      ...times(3, out(card('forest', 'Temple in the jungle', { mood: 'friendly', need: { sense: 2 }, cost: { food: 1 }, gain: { paint: 1 } }, { stay: true, turn: 'angry', gain: { food: 3 } }))),
      ...times(2, card('river', 'Exchange of gifts', { cost: { food: 1 }, turn: 'friendly', gain: { stone: 1, fur: 1 } }, { mood: 'friendly', gain: { food: 2, heal: 1 } })),
      danger('Jungle warriors', { mood: 'friendly', gain: { food: 1 } }, { need: { might: 3 }, turn: 'angry' }, hurt(1)),
      danger('Broken rule', { need: { sense: 2 } }, { turn: 'angry' }),
    ],
  },
  blackrock: {
    name: 'The black rock', picture: 'Black blade', text: 'Find black glass in the cliffs. It makes the best blades.',
    setup: { recipes: ['hatchet'], camp: { glass: 0 } }, night: { text: 'Grindstones', cost: { stone: 1 } },
    cards: [
      ...times(3, out(card('camp', 'Black blade', { need: { craft: 1 }, cost: { glass: 2 }, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } }))),
      ...times(3, card('mountain', 'Glass cliff', { need: { craft: 1 }, discard: 1, gain: { glass: 2 } }, { lose: { wound: 1 }, gain: { glass: 2 } }, { gain: { stone: 1 } })),
      danger('Sharp edges', { need: { craft: 2 }, gain: { glass: 1 } }, hurt(1)),
      danger('Hot steam', { need: { sense: 2 }, gain: { stone: 1 } }, { discard: 2 }, hurt(1)),
    ],
  },
  dreamland: {
    name: 'Journey into dreams', picture: 'Angry spirit', text: 'The spirits are angry. Find them in your dreams and calm them.',
    night: { text: 'Gift for the spirits', cost: { stone: 1 } },
    cards: [
      out(card('dream', 'Angry spirit', { need: { sense: 2 }, gain: { paint: 1 } }, { cost: { food: 3 }, gain: { paint: 1 } }, hurt(1))),
      out(card('dream', 'Sad spirit', { need: { craft: 2 }, gain: { paint: 1 } }, { cost: { fur: 1 }, gain: { paint: 1 } }, hurt(1))),
      out(card('dream', 'Wild spirit', { need: { might: 3 }, gain: { paint: 1 } }, { cost: { stone: 2 }, gain: { paint: 1 } }, hurt(1))),
      ...times(3, card('camp', 'Sleeping place', { gain: { dream: 1 } }, { discard: 1, gain: { dream: 1, heal: 2 } })),
      danger('Sleepwalker', { need: { sense: 2 }, gain: { dream: 1 } }, { discard: 2 }, hurt(1)),
    ],
  },
  firegod: {
    name: 'Wrath of the fire god', picture: 'Village in the ash', text: 'The mountain breaks out. To win, you must also save six people.',
    setup: { quest: { rescue: 6 } }, night: { text: 'Gift for the fire god', cost: { food: 1 } },
    cards: [
      ...times(3, card('camp', 'Village in the ash', { need: { craft: 1 }, discard: 1, gain: { saved: 2 } }, { lose: { wound: 1 }, gain: { saved: 1, food: 1 } }, { gain: { wood: 1 } })),
      ...times(2, out(card('mountain', 'Altar of fire', { need: { sense: 2 }, cost: { stone: 1 }, gain: { paint: 1 } }, { stay: true, gain: { stone: 1 } }))),
      danger('Glowing rocks', { need: { might: 2 }, gain: { saved: 1 } }, { discard: 2 }, hurt(1)),
      danger('Wave of fire', { need: { sense: 3 }, gain: { saved: 2 } }, hurt(1)),
    ],
  },
  whale: {
    name: 'The white whale', picture: 'The white whale', text: 'A giant swims near the coast. Follow it far out.',
    night: { text: 'Salt and smoke', cost: { wood: 1 } },
    cards: [
      ...times(2, out(card('river', 'The white whale', { need: { might: 4 }, discard: 1, gain: { paint: 1, food: 5 } }, { stay: true, gain: { food: 1 } }))),
      out(card('river', 'Song of the whale', { need: { sense: 3 }, gain: { paint: 1, dream: 1 } }, { stay: true, gain: { heal: 1 } })),
      card('river', 'Driftwood', { gain: { wood: 2 } }, { need: { craft: 1 }, gain: { wood: 2, food: 1 } }),
      danger('Blow of the tail', { need: { might: 3 }, gain: { food: 3 } }, { cost: { wood: 1 } }, hurt(1)),
    ],
  },
  caves: {
    name: 'The caves', picture: 'Painted cave', text: 'Old caves lie in the dark. Without a torch you see nothing.',
    night: { text: 'Wood for torches', cost: { wood: 1 } },
    cards: [
      ...times(3, out(card('mountain', 'Painted cave', { give: { torch: 1 }, need: { sense: 1 }, gain: { paint: 1 } }, { stay: true, gain: { craft: 1 } }))),
      card('mountain', 'Crystal hall', { gain: { stone: 2 } }, { give: { torch: 1 }, gain: { stone: 3, dream: 1 } }),
      danger('Deep gap', { need: { might: 2 } }, { give: { torch: 1 } }, hurt(1)),
      danger('Dark passage', { need: { sense: 2 }, gain: { stone: 1 } }, { discard: 2 }, hurt(1)),
    ],
  },
  spark: {
    name: 'A bright idea', picture: 'Sudden idea', text: 'Somebody has a great idea. Try it out before the night comes.',
    setup: { ideas: 1 }, night: { text: 'Broken trials', cost: { stone: 1 } },
    cards: [
      ...times(3, out(card('camp', 'Sudden idea', { need: { craft: 2, sense: 1 }, gain: { paint: 1, craft: 1 } }, { stay: true, gain: { craft: 1 } }))),
      card('forest', 'Strange find', { gain: { stone: 1, wood: 1 } }, { need: { sense: 1 }, gain: { idea: 1 } }),
      danger('Bad plan', { need: { craft: 2 }, gain: { dream: 1 } }, { cost: { stone: 1 } }, hurt(1)),
    ],
  },
};
