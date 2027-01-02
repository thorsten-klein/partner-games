// Roll for Adventure: place dice in four lands, win power stones, and hold off the enemies.
// The host runs this code. All is open, only the order of the enemy cards is secret.
import { shuffle } from '../shared/random.js';

export const LANDS = ['desert', 'fortress', 'forest', 'cave'];
export const GOALS = [[5, 'The Book of Magic'], [6, 'The Holy Sword'], [7, 'The Crown of Kings'], [8, 'The Jewel of Light']];
export const TRACK = 7; // this much damage and a land is lost
const KILL = 6;
const FREE = 10; // the counter vortex needs this sum
const BONUS = 4;

// [name, land, rank]. Two cards of each.
export const FOES = {
  sandghost: ['Sand ghost', 'desert', 1], scorpion: ['Giant scorpion', 'desert', 2], sandworm: ['Sand worm', 'desert', 3],
  bats: ['Vampire bats', 'fortress', 1], ghost: ['Crypt ghost', 'fortress', 2], knight: ['Black knight', 'fortress', 3],
  treeclaw: ['Tree claw', 'forest', 1], mossgoblin: ['Moss goblin', 'forest', 2], swampogre: ['Swamp ogre', 'forest', 3],
  icewolf: ['Ice wolf', 'cave', 1], troll: ['Cave troll', 'cave', 2], icegiant: ['Ice giant', 'cave', 3],
  phantom: ['Phantom', null, 1], giant: ['Stone giant', null, 3], dragon: ['Dragon', null, 0], master: ['Lord of Shadows', null, 0],
};
// Special enemies can join: none, one kind, two kinds or all.
export const SPECIALS = [['', 'None'], ['dragon', 'Dragons'], ['phantom', 'Phantoms'], ['giant', 'Giants'],
  ['dragon,phantom', 'Dragons and phantoms'], ['dragon,giant', 'Dragons and giants'], ['phantom,giant', 'Phantoms and giants'], ['dragon,phantom,giant', 'All three']];

export const HEROES = {
  adventurer: ['Adventurer', 'Roll all your dice of this roll again.'],
  fighter: ['Fighter', 'A sum of 4 is enough to beat an enemy.'],
  healer: ['Healer', 'Put a die aside until your next turn. One land loses 1 damage.'],
  warrior: ['Warrior', 'Place dice of two different numbers at once.'],
  avenger: ['Avenger', 'After you beat an enemy, you can move the dice from it to the lands.'],
  thief: ['Thief', 'After a finished task or part of it, take up to two of your dice from it and roll them again.'],
  protector: ['Protector', 'Free one die of another player from the vortex.'],
  summoner: ['Summoner', 'Turn one of your bonus dice to any number.'],
  sorcerer: ['Sorcerer', 'Put one die into the vortex. Turn another one to any number.'],
  frostrunner: ['Frost runner', 'Move a die from the ice cave to the land where you place your own dice.'],
};
export const FIRST_HEROES = ['adventurer', 'fighter', 'healer', 'warrior'];

// Desert, side B: nine fields and five chains over them.
// The fields stand in columns: 0 1 | 2 3 | 4 5 | 6 7 | 8
export const CHAINS = [[0, 2, 5, 7], [1, 3], [4, 6, 8], [4, 2, 1], [6, 5, 3]];
// Ice cave, side B: seven fields, and what a full line brings.
export const LINES = [[[0, 2], 'heal1'], [[1, 3, 5], 'heal2'], [[2, 5], 'bonus'], [[4, 6], 'bonus'], [[0, 3, 6], 'kill'], [[1, 4], 'free']];
const NEXT_TO = LINES.flatMap(([line]) => line.slice(1).map((b, i) => [line[i], b]));
export const ARCH = 7; // fields of the forest, side B
export const THORNS = [6, 7, 8, 9]; // dice for the stones of the forest, side A
const SECTION = [3, 4, 5]; // dice for the three parts of a tower, side B

const sum = (dice) => dice.reduce((n, d) => n + d.value, 0);
const roll = (random) => 1 + Math.floor(random() * 6);
const turnOf = (state) => state.order[state.turn];
const limitOf = (state, land) => TRACK - state.lost[land];

const freshLand = {
  desert: (side) => (side === 'A' ? { one: [], two: [], eaten: [] } : { cells: new Array(9).fill(null), done: [] }),
  fortress: (side) => (side === 'A' ? { parts: { 2: [], 3: [], 4: [] }, open: [] } : { parts: { 2: [], 3: [], 4: [] }, level: { 2: 0, 3: 0, 4: 0 } }),
  forest: (side) => (side === 'A' ? { path: [], stones: 0 } : { left: [], right: [] }),
  cave: (side) => (side === 'A' ? { row: [] } : { cells: new Array(7).fill(null) }),
};

export function newGame({ players, goal = 5, heroes = 'first', sides = {}, specials = [], random = Math.random }) {
  const order = shuffle(players, random);
  const dice = [];
  const pool = {};
  order.forEach((id) => { pool[id] = []; });
  const give = (owner, holder) => { const die = { id: dice.length, owner, value: 1 }; dice.push(die); pool[holder].push(die); };
  for (const id of order) {
    for (let i = 0; i < 5; i++) give(id, id);
    for (let i = 0; i < 4 - order.length; i++) give('ally', id);
  }
  const names = Object.keys(FOES);
  const cards = [...names.slice(0, 12).flatMap((kind) => [{ kind }, { kind }]),
    ...specials.flatMap((kind) => Array.from({ length: 6 }, (_, i) => (kind === 'dragon' ? { kind, number: i + 1 } : { kind })))]
    .map((card, id) => ({ id, ...card }));
  const mixed = shuffle(cards, random);
  const third = mixed.length / 3;
  const middle = shuffle([...mixed.slice(third, 2 * third), { id: cards.length, kind: 'master' }], random);
  const drawn = shuffle(heroes === 'first' ? FIRST_HEROES : Object.keys(HEROES), random);
  return {
    order,
    turn: 0,
    round: 1,
    phase: 'start', // start, place, enemy, over
    heroes: Object.fromEntries(order.map((id, i) => [id, heroes[id] ?? drawn[i]])), // player -> hero
    goal,
    stones: [], // the land of each stone
    sides: Object.fromEntries(LANDS.map((land) => [land, sides[land] === 'B' ? 'B' : 'A'])),
    lands: Object.fromEntries(LANDS.map((land) => [land, freshLand[land](sides[land] === 'B' ? 'B' : 'A')])),
    damage: Object.fromEntries(LANDS.map((land) => [land, 0])),
    lost: Object.fromEntries(LANDS.map((land) => [land, 0])), // holes that a giant took away
    pool, // dice on the hero boards
    rolled: [], // the roll of the active player
    bonus: BONUS, // dice in the store
    nextDie: dice.length,
    vortex: [],
    counter: [],
    foes: [], // { id, kind, dice }
    deck: [...mixed.slice(2 * third), ...middle, ...mixed.slice(0, third)],
    used: false, // the power of the active hero
    ask: [], // decisions of the active player
    news: [], // what happened last: [kind, ...details]
    last: null, // the newest enemy card
    lastNews: [], // and what it did
    won: null,
    reason: null,
  };
}

// ---- Dice ----

function giveBack(state, dice) {
  for (const die of dice) {
    if (!die) continue;
    if (die.owner === 'bonus') state.bonus += 1;
    else state.pool[die.owner === 'ally' ? turnOf(state) : die.owner].push(die);
  }
}

function bonusFor(state, id, count = 1) {
  for (let i = 0; i < count && state.bonus > 0; i++) {
    state.bonus -= 1;
    state.pool[id].push({ id: state.nextDie++, owner: 'bonus', value: 1 });
  }
}

function freeRank(d, state) {
  if (d.owner === 'bonus') return 1000;
  if (d.owner === 'ally') return 500;
  return state.pool[d.owner].length;
}

// Which die goes first if the enemies take one: a bonus die, then an ally die, then one of the player with the most dice.
const cheapest = (state, dice) => {
  const free = (d) => freeRank(d, state);
  return [...dice].sort((a, b) => free(b) - free(a))[0];
};

function stone(state, land) {
  state.stones.push(land);
  state.news.push(['stone', land]);
  if (state.stones.length >= state.goal) end(state, true, 'stones');
}

function end(state, won, reason) { state.phase = 'over'; state.won = won; state.reason = reason; state.ask = []; }

function hurt(state, land, n) {
  if (state.phase === 'over') return;
  state.damage[land] = Math.min(limitOf(state, land), state.damage[land] + n);
  state.news.push(['damage', land, n]);
  if (state.damage[land] >= limitOf(state, land)) end(state, false, land);
}

// The thief takes own dice out of what comes back.
function returned(state, dice, land) {
  const me = turnOf(state);
  const own = dice.filter((d) => d && d.owner === me);
  giveBack(state, dice);
  if (state.heroes[me] === 'thief' && !state.used && own.length && land) state.ask.push({ t: 'steal', dice: own.map((d) => d.id) });
}

// ---- The lands ----

const FULL = 'There is not so much space.';
const withValue = (dice, v) => dice.filter((d) => d.value === v).length;

function whyNotFortress(at, dice, side) {
  for (const v of new Set(dice.map((d) => d.value))) {
    if (!at.parts[v]) return 'The fortress needs a 2, 3 or 4.';
    if (side === 'A' && at.open.includes(v)) return 'This gate is open already.';
    if (at.parts[v].length + withValue(dice, v) > sizeOf(side, at, v)) return FULL;
  }
  return null;
}

// Why dice do not fit, for each side of each land.
const WHY_NOT = {
  desertA(at, dice) {
    if (dice.some((d) => d.value !== 1)) return 'The desert needs ones.';
    return at.one.length + dice.length > 3 ? FULL : null;
  },
  desertB(at, dice, spots) {
    if (dice.some((d) => d.value !== 1)) return 'The desert needs ones.';
    const fine = spots.length === dice.length && new Set(spots).size === spots.length && spots.every((s) => at.cells[s] === null);
    return fine ? null : 'Pick a free field for each die.';
  },
  fortressA: (at, dice) => whyNotFortress(at, dice, 'A'),
  fortressB: (at, dice) => whyNotFortress(at, dice, 'B'),
  forestA(at, dice) {
    if (at.stones >= THORNS.length) return 'The path ends here.';
    if (dice.some((d) => d.value < 5)) return 'The forest needs a 5 or 6.';
    return at.path.length + dice.length > THORNS[at.stones] ? FULL : null;
  },
  forestB(at, dice) {
    const gate = gateOf(at);
    if (gate) return dice.length === 1 && dice[0].value === gate ? null : 'The arch is full. It needs one die with the number of the gate.';
    if (dice.some((d) => d.value < 5)) return 'The forest needs a 5 or 6.';
    const [left, right] = [at.left.length + withValue(dice, 6), at.right.length + withValue(dice, 5)];
    if (left + right > ARCH) return FULL;
    return left === ARCH || right === ARCH ? 'The arch needs fives and sixes.' : null;
  },
  caveA(at, dice) {
    if (dice.length > 1) return 'The ice cave takes one die of a roll.';
    return at.row.some((d) => d.value === dice[0].value) ? 'This number is there already.' : null;
  },
  caveB(at, dice, [spot, ...more]) {
    if (dice.length > 1) return 'The ice cave takes one die of a roll.';
    if (more.length || !(spot in at.cells) || at.cells[spot] !== null) return 'Pick a free field.';
    const beside = NEXT_TO.filter((pair) => pair.includes(spot)).flat().filter((c) => c !== spot);
    return beside.some((c) => at.cells[c]?.value === dice[0].value) ? 'The same number must not lie next to it.' : null;
  },
};

// Returns why these dice do not fit, or null. `spots` are fields, for side B of desert and cave.
export function whyNot(state, land, dice, spots = []) {
  if (!dice.length) return 'Pick a die first.';
  return WHY_NOT[land + state.sides[land]](state.lands[land], dice, spots);
}
// Forest, side B: the number that closes the arch, or 0.
export const gateOf = ({ left, right }) => (left.length + right.length === ARCH ? left.length : 0);
export const sizeOf = (side, at, v) => (side === 'A' ? 4 : SECTION[at.level[v]]);

function put(state, land, dice, spots = []) {
  PUT[land + state.sides[land]](state, state.lands[land], dice, spots);
}

function putFortress(state, at, dice, side) {
  for (const die of dice) at.parts[die.value].push(die);
  for (const v of [2, 3, 4]) {
    if (at.parts[v].length < sizeOf(side, at, v)) continue;
    const back = at.parts[v];
    at.parts[v] = [];
    if (side === 'A') at.open.push(v); else at.level[v] += 1;
    state.news.push(['gate', v]);
    returned(state, back, 'fortress');
    if (side === 'A' && at.open.length === 3) { at.open = []; stone(state, 'fortress'); }
    if (side === 'B' && at.level[v] === 3) { at.level[v] = 0; stone(state, 'fortress'); }
  }
}

// What happens when dice come, for each side of each land.
const PUT = {
  desertA(state, at, dice) {
    at.one.push(...dice);
    if (at.one.length === 3) passOn(state, 'one');
  },
  desertB(state, at, dice, spots) {
    dice.forEach((d, i) => { at.cells[spots[i]] = d; });
    checkChains(state);
  },
  fortressA: (state, at, dice) => putFortress(state, at, dice, 'A'),
  fortressB: (state, at, dice) => putFortress(state, at, dice, 'B'),
  forestA(state, at, dice) {
    at.path.push(...dice);
    if (at.path.length !== THORNS[at.stones]) return;
    const back = at.path;
    at.path = [];
    at.stones += 1;
    returned(state, back, 'forest');
    stone(state, 'forest');
  },
  forestB(state, at, dice) {
    if (!gateOf(at)) {
      for (const die of dice) (die.value === 6 ? at.left : at.right).push(die);
      return;
    }
    state.vortex.push(...dice);
    const back = [...at.left, ...at.right];
    Object.assign(at, { left: [], right: [] });
    returned(state, back, 'forest');
    stone(state, 'forest');
  },
  caveA(state, at, dice) {
    at.row.push(dice[0]);
    if (at.row.length === 6) claimRow(state);
    else if (at.row.length >= 4) state.ask.push({ t: 'cave' });
  },
  caveB(state, at, dice, [spot]) {
    at.cells[spot] = dice[0];
    if (fullLines(at).some(([line]) => line.includes(spot))) state.ask.push({ t: 'cave' });
  },
};

// Desert, side A: one die goes on to the next part, the others come back.
function passOn(state, from) {
  const at = state.lands.desert;
  const owners = new Set(at[from].map((d) => d.owner));
  if (owners.size > 1) return state.ask.push({ t: 'pass', from });
  return moveOn(state, from, at[from][0].id);
}

function moveOn(state, from, id) {
  const at = state.lands.desert;
  const die = at[from].find((d) => d.id === id);
  const back = at[from].filter((d) => d !== die);
  at[from] = [];
  if (from === 'one') {
    at.two.push(die);
    state.news.push(['part', 'desert']);
    returned(state, back, 'desert');
    if (at.two.length === 3) passOn(state, 'two');
  } else {
    at.eaten.push(die);
    returned(state, back, 'desert');
    stone(state, 'desert');
  }
}
// Desert, side B
function checkChains(state) {
  const at = state.lands.desert;
  const ready = CHAINS.findIndex((chain, i) => !at.done.includes(i) && chain.every((c) => at.cells[c]));
  if (ready < 0) return;
  at.done.push(ready);
  state.news.push(['part', 'desert']);
  if (at.done.length === CHAINS.length) {
    const back = at.cells.filter(Boolean);
    Object.assign(at, freshLand.desert('B'));
    returned(state, back, 'desert');
    stone(state, 'desert');
    return;
  }
  checkChains(state);
  if (state.phase !== 'over' && at.done.includes(ready) && CHAINS[ready].some((c) => at.cells[c])) state.ask.push({ t: 'chain', cells: [...CHAINS[ready]] });
}

// Ice cave, side A
function claimRow(state) {
  const at = state.lands.cave;
  const back = at.row;
  at.row = [];
  const owners = [...new Set(back.map((d) => d.owner))].filter((id) => id !== 'bonus' && id !== 'ally');
  if (back.some((d) => d.owner === 'ally') && !owners.includes(turnOf(state))) owners.push(turnOf(state));
  giveBack(state, back.filter((d) => d.owner === 'bonus'));
  returned(state, back.filter((d) => d.owner !== 'bonus'), 'cave');
  state.news.push(['cave', back.length]);
  if (owners.length > state.bonus) state.ask.push({ t: 'without', players: owners });
  else owners.forEach((id) => bonusFor(state, id));
  if (back.length >= 5) askKill(state);
  if (back.length === 6) askHeal(state, TRACK);
}
// Ice cave, side B
export const fullLines = (at) => LINES.filter(([line]) => line.every((c) => at.cells[c]));

function claimLines(state) {
  const at = state.lands.cave;
  const full = fullLines(at);
  const cells = new Set(full.flatMap(([line]) => line));
  const back = [...cells].map((c) => at.cells[c]);
  for (const c of cells) at.cells[c] = null;
  returned(state, back, 'cave');
  state.news.push(['cave', back.length]);
  const gifts = full.map(([, gift]) => gift);
  for (const gift of gifts) if (gift === 'bonus') bonusFor(state, turnOf(state), 2);
  const heal = (gifts.includes('heal1') ? 1 : 0) + (gifts.includes('heal2') ? 2 : 0);
  if (gifts.includes('kill')) askKill(state);
  if (gifts.includes('free') && state.vortex.length) state.ask.push({ t: 'free' });
  if (heal) askHeal(state, heal);
}

function askKill(state) { if (state.foes.length) state.ask.push({ t: 'kill' }); }

function askHeal(state, n) { if (LANDS.some((land) => state.damage[land])) state.ask.push({ t: 'heal', n }); }

// ---- Enemies ----

// The dice that an attack takes from a land.
function taken(state, land) {
  return TAKEN[land + state.sides[land]](state, state.lands[land]);
}

// Takes the cheapest die out of a list.
function drop(state, list) {
  const die = list.length && cheapest(state, list);
  if (!die) return [];
  list.splice(list.indexOf(die), 1);
  return [die];
}

function clearCell(at, die) {
  at.cells[at.cells.indexOf(die)] = null;
  return die;
}

const dropParts = (state, at) => [2, 3, 4].flatMap((v) => drop(state, at.parts[v]));

const TAKEN = {
  desertA: (state, at) => drop(state, at.one),
  // Two dice: first those that help the fewest open chains.
  desertB(state, at) {
    const help = (die) => CHAINS.filter((chain, i) => !at.done.includes(i) && chain.includes(at.cells.indexOf(die))).length;
    return at.cells.filter(Boolean).sort((a, b) => help(a) - help(b)).slice(0, 2).map((die) => clearCell(at, die));
  },
  fortressA: dropParts,
  fortressB: dropParts,
  forestA: (state, at) => [5, 6].flatMap((v) => {
    const die = cheapest(state, at.path.filter((d) => d.value === v));
    if (die) at.path.splice(at.path.indexOf(die), 1);
    return die ? [die] : [];
  }),
  forestB: (state, at) => [...drop(state, at.left), ...drop(state, at.right)],
  // The cave loses its highest number.
  caveA(state, at) {
    const [top] = [...at.row].sort((a, b) => b.value - a.value);
    if (top) at.row.splice(at.row.indexOf(top), 1);
    return top ? [top] : [];
  },
  caveB(state, at) {
    const dice = at.cells.filter(Boolean);
    const best = Math.max(...dice.map((d) => d.value));
    return dice.length ? [clearCell(at, cheapest(state, dice.filter((d) => d.value === best)))] : [];
  },
};

function strike(state, land) {
  if (state.phase === 'over') return;
  const dice = taken(state, land);
  if (!dice.length) return hurt(state, land, 1);
  state.vortex.push(...dice);
  state.news.push(['lost', land, dice.length]);
}

function landsOf(face) {
  if (face === 'all') return LANDS;
  if (face === 'none') return [];
  return [face];
}

function rollLand(state, random) {
  const face = [...LANDS, 'all', 'none'][Math.floor(random() * 6)];
  state.news.push(['face', face]);
  return landsOf(face);
}

function attack(state, foe, random) {
  if (state.phase === 'over') return;
  state.news.push(['attack', foe.kind]);
  if (foe.kind === 'phantom') for (const land of rollLand(state, random)) strike(state, land);
  else if (foe.kind === 'giant') {
    for (const land of rollLand(state, random)) {
      if (state.phase === 'over') return;
      state.lost[land] += 1;
      state.news.push(['broken', land]);
      if (state.damage[land] >= limitOf(state, land)) end(state, false, land);
    }
  } else strike(state, FOES[foe.kind][1]);
}

function dragon(state, number) {
  const gone = [];
  const burns = (d) => d?.value === number;
  const sift = (list) => { gone.push(...list.filter(burns)); return list.filter((d) => !burns(d)); };
  for (const at of LANDS.map((land) => state.lands[land])) {
    for (const key of ['one', 'path', 'left', 'right', 'row']) if (at[key]) at[key] = sift(at[key]);
    for (const v of Object.keys(at.parts ?? {})) at.parts[v] = sift(at.parts[v]);
    if (at.cells) {
      gone.push(...at.cells.filter(burns));
      at.cells = at.cells.map((d) => (burns(d) ? null : d));
    }
  }
  state.counter = sift(state.counter);
  state.vortex.push(...gone);
  state.news.push(['fire', number, gone.length]);
}

// The Lord of Shadows: all enemies attack, and then he does. His card goes back into the deck.
function master(state, card, random) {
  for (const foe of state.foes) attack(state, foe, random);
  if (state.phase !== 'over') {
    state.news.push(['attack', 'master']);
    const lands = rollLand(state, random);
    for (const land of lands) hurt(state, land, lands.length > 1 ? 1 : 2);
  }
  state.deck = shuffle([...state.deck, card], random);
}

// A new enemy: the weaker ones attack first.
function newFoe(state, { id, kind }, random) {
  const rank = FOES[kind][2];
  for (const foe of state.foes) if (FOES[foe.kind][2] < rank) attack(state, foe, random);
  const foe = { id, kind, dice: [] };
  state.foes.push(foe);
  attack(state, foe, random);
}

function reveal(state, random) {
  const card = state.deck.shift();
  state.news = [];
  state.last = card;
  if (card.kind === 'master') master(state, card, random);
  else if (card.kind === 'dragon') dragon(state, card.number);
  else newFoe(state, card, random);
  state.lastNews = state.news;
  if (state.phase === 'over') return;
  state.turn = (state.turn + 1) % state.order.length;
  if (state.turn === 0) state.round += 1;
  startTurn(state);
}

function startTurn(state) {
  Object.assign(state, { phase: 'start', used: false, rolled: [], ask: [] });
  if (state.order.every((id) => !state.pool[id].length)) end(state, false, 'dice');
}

function beat(state, foe) {
  state.foes.splice(state.foes.indexOf(foe), 1);
  state.news.push(['beaten', foe.kind]);
}

function checkFoe(state, foe) {
  const me = turnOf(state);
  const total = sum(foe.dice);
  const trick = state.heroes[me] === 'fighter' && !state.used && total >= 4;
  if (total < KILL && !trick) return;
  if (total < KILL) state.used = true;
  beat(state, foe);
  const fits = foe.dice.filter((d) => LANDS.some((land) => places(state, land, d).length));
  if (state.heroes[me] === 'avenger' && !state.used && fits.length) {
    state.used = true;
    state.ask.push({ t: 'avenge', dice: foe.dice });
  } else giveBack(state, foe.dice);
}
// All ways to put one die into a land. Without fields it is [[]].
export function places(state, land, die) {
  const cells = (land === 'desert' || land === 'cave') && state.sides[land] === 'B' ? state.lands[land].cells.map((_, i) => [i]) : [[]];
  return cells.filter((spots) => !whyNot(state, land, [die], spots));
}

// After each step: roll the rest, or end the turn.
function goOn(state, random, again = true) {
  if (state.phase !== 'place' || state.ask.length) return;
  if (!state.rolled.length) state.phase = 'enemy';
  else if (again) for (const die of state.rolled) die.value = roll(random);
}

// ---- Actions ----

const pick = (list, ids) => ids.map((id) => list.find((d) => d.id === id));

const isNumber = (n) => Number.isInteger(n) && n >= 1 && n <= 6;
const remove = (list, item) => { list.splice(list.indexOf(item), 1); };

// The powers that a player starts. Each returns what is wrong, or null.
const POWERS = {
  adventurer(state, me, a, random) {
    for (const d of state.rolled) d.value = roll(random);
    return null;
  },
  healer(state, me, { die: id, land }) {
    const [die] = pick(state.rolled, [id]);
    if (!die) return 'Pick a die first.';
    if (!LANDS.includes(land) || !state.damage[land]) return 'This land has no damage.';
    remove(state.rolled, die);
    state.pool[me].push(die);
    state.damage[land] -= 1;
    state.news = [['healed', land, 1]];
    return null;
  },
  protector(state, me, { die }) {
    const lost = state.vortex.find((d) => d.id === die);
    if (!lost || lost.owner === me || !(lost.owner in state.pool)) return 'Pick a die of another player in the vortex.';
    remove(state.vortex, lost);
    giveBack(state, [lost]);
    return null;
  },
  summoner(state, me, { die: id, value }) {
    const [die] = pick(state.rolled, [id]);
    if (die?.owner !== 'bonus' || !isNumber(value)) return 'Pick one of your bonus dice.';
    die.value = value;
    return null;
  },
  sorcerer(state, me, { die: id, other: second, value }) {
    const [die, other] = pick(state.rolled, [id, second]);
    if (!die || !other || die === other || !isNumber(value)) return 'Pick two dice.';
    remove(state.rolled, die);
    state.vortex.push(die);
    other.value = value;
    return null;
  },
};

function power(state, a, random) {
  const me = turnOf(state);
  const hero = state.heroes[me];
  if (state.used) return 'You used your power in this turn.';
  if (!POWERS[hero]) return 'This power works by itself.';
  const error = POWERS[hero](state, me, a, random);
  if (error) return error;
  state.used = true;
  if (hero === 'healer') goOn(state, random); // this was maybe the last die
  return null;
}

const spotsOf = ({ spots }) => (Array.isArray(spots) ? spots.map(Number) : []);
const idsOf = ({ dice }) => (Array.isArray(dice) ? dice : []);

// Are these dice of the roll fine together? Returns what is wrong, or null.
function whyNotDice(state, ids, dice) {
  if (!dice.length || dice.some((d) => !d) || new Set(ids).size !== ids.length) return 'Pick a die first.';
  const count = new Set(dice.map((d) => d.value)).size;
  const warrior = state.heroes[turnOf(state)] === 'warrior' && !state.used;
  const most = warrior ? 2 : 1;
  return count > most ? 'Pick dice of one number only.' : null;
}

// The frost runner takes a die from the ice cave along.
function whyNotFrost(state, { frost, to }) {
  const { cave } = state.lands;
  const found = (cave.row ?? cave.cells).some((d) => d?.id === frost);
  const can = state.heroes[turnOf(state)] === 'frostrunner' && !state.used;
  return found && can && LANDS.includes(to) && to !== 'cave' ? null : 'This die cannot move there.';
}

function takeFrost({ lands: { cave } }, id) {
  const die = (cave.row ?? cave.cells).find((d) => d?.id === id);
  if (cave.row) remove(cave.row, die);
  else clearCell(cave, die);
  return die;
}

// This ends the turn. The other dice stay with their player.
function toCounter(state, dice) {
  state.counter.push(...dice);
  if (sum(state.counter) >= FREE) {
    const back = [...state.counter, ...state.vortex];
    state.counter = [];
    state.vortex = [];
    state.news.push(['free', back.length]);
    giveBack(state, back);
  }
  state.pool[turnOf(state)].push(...state.rolled);
  state.rolled = [];
}

function place(state, a, random) {
  const ids = idsOf(a);
  const dice = pick(state.rolled, ids);
  const wrong = whyNotDice(state, ids, dice);
  if (wrong) return wrong;
  const toLand = LANDS.includes(a.to);
  const foe = a.to === 'foe' && state.foes.find((f) => f.id === a.foe);
  if (!toLand && a.to !== 'counter' && !foe) return 'Pick a land, an enemy or the counter vortex.';
  const withFrost = a.frost !== undefined && a.frost !== null;
  const noFrost = withFrost ? whyNotFrost(state, a) : null;
  if (noFrost) return noFrost;
  const { cave } = state.lands;
  const all = withFrost ? [...dice, (cave.row ?? cave.cells).find((d) => d?.id === a.frost)] : dice;
  const why = toLand ? whyNot(state, a.to, all, spotsOf(a)) : null;
  if (why) return why;

  state.news = [];
  state.rolled = state.rolled.filter((d) => !dice.includes(d));
  if (withFrost) takeFrost(state, a.frost);
  if (withFrost || new Set(dice.map((d) => d.value)).size > 1) state.used = true;
  if (foe) {
    foe.dice.push(...dice);
    checkFoe(state, foe);
  } else if (toLand) put(state, a.to, all, spotsOf(a));
  else toCounter(state, dice);
  goOn(state, random);
  return null;
}

// The decision is done.
function decided(state, random) {
  state.ask.shift();
  goOn(state, random);
  return null;
}

// Does the work of an answer. Its new decisions come before the older ones.
function first(state, random, work) {
  const later = state.ask.splice(0);
  work();
  if (state.phase !== 'over') state.ask.push(...later.slice(1));
  goOn(state, random);
  return null;
}

// The answers to each question.
const ANSWERS = {
  cave(state, ask, { take }, random) {
    const claim = state.sides.cave === 'A' ? claimRow : claimLines;
    return first(state, random, () => { if (take) claim(state); });
  },
  pass(state, { from }, { die }, random) {
    if (!state.lands.desert[from].some((d) => d.id === die)) return 'Pick one of these dice.';
    return first(state, random, () => moveOn(state, from, die));
  },
  chain(state, ask, a, random) {
    const { cells } = state.lands.desert;
    const ids = idsOf(a);
    const free = ask.cells.filter((c) => ids.includes(cells[c]?.id));
    const back = free.map((c) => cells[c]);
    for (const c of free) cells[c] = null;
    return first(state, random, () => returned(state, back, 'desert'));
  },
  without(state, ask, { player }, random) {
    if (!ask.players.includes(player)) return 'Pick a player.';
    const left = ask.players.filter((id) => id !== player);
    if (left.length > state.bonus) { ask.players = left; return null; }
    left.forEach((id) => bonusFor(state, id));
    return decided(state, random);
  },
  kill(state, ask, { foe: id }, random) {
    const foe = state.foes.find((f) => f.id === id);
    if (!foe) return 'Pick an enemy.';
    beat(state, foe);
    giveBack(state, foe.dice);
    if (!state.foes.length) state.ask = state.ask.filter((x) => x.t !== 'kill' || x === ask);
    return decided(state, random);
  },
  heal(state, ask, { land }, random) {
    if (!LANDS.includes(land) || !state.damage[land]) return 'This land has no damage.';
    const n = Math.min(ask.n, state.damage[land]);
    state.damage[land] -= n;
    state.news.push(['healed', land, n]);
    return decided(state, random);
  },
  free(state, ask, { die: id }, random) {
    const die = state.vortex.find((d) => d.id === id);
    if (!die) return 'Pick a die in the vortex.';
    remove(state.vortex, die);
    giveBack(state, [die]);
    return decided(state, random);
  },
  steal(state, ask, a, random) {
    const me = turnOf(state);
    const ids = idsOf(a);
    if (ids.length > 2 || !ids.every((id) => ask.dice.includes(id))) return 'Pick up to two of these dice.';
    const dice = pick(state.pool[me], ids);
    state.pool[me] = state.pool[me].filter((d) => !dice.includes(d));
    state.rolled.push(...dice);
    if (dice.length) {
      state.used = true;
      state.ask = [ask, ...state.ask.filter((x) => x.t !== 'steal')];
    }
    return decided(state, random);
  },
  // The avenger moves the dice one by one. Without a land, the rest comes back.
  avenge(state, ask, a, random) {
    if (!a.to) { giveBack(state, ask.dice); return decided(state, random); }
    const die = ask.dice.find((d) => d.id === a.die);
    if (!die || !LANDS.includes(a.to)) return 'Pick a die first.';
    const why = whyNot(state, a.to, [die], spotsOf(a));
    if (why) return why;
    remove(ask.dice, die);
    const more = ask.dice.some((d) => LANDS.some((land) => places(state, land, d).length));
    return first(state, random, () => {
      put(state, a.to, [die], spotsOf(a));
      if (state.phase === 'over') return;
      if (more) state.ask.push(ask); else giveBack(state, ask.dice);
    });
  },
};

function answer(state, a, random) {
  const [ask] = state.ask;
  return ANSWERS[ask.t](state, ask, a, random);
}

function rollDice(state, random) {
  const me = turnOf(state);
  state.news = [];
  state.rolled = state.pool[me].sort((x, y) => x.id - y.id);
  state.pool[me] = [];
  state.phase = 'place';
  for (const die of state.rolled) die.value = roll(random);
  return null;
}

function nextEnemy(state, a, random, error) {
  if (a.t !== 'enemy') return error;
  reveal(state, random);
  return null;
}

export function act(state, player, a, random = Math.random) {
  if (state.phase === 'over') return 'The game is over.';
  if (!state.order.includes(player)) return 'You are not in this game.';
  if (player !== turnOf(state)) return 'It is not your turn.';
  if (state.ask.length) return a.t === 'answer' ? answer(state, a, random) : 'First decide.';
  if (state.phase === 'enemy') return nextEnemy(state, a, random, 'Now show the next enemy.');
  if (state.phase === 'start') {
    if (!state.pool[player].length) return nextEnemy(state, a, random, 'You have no dice. Show the next enemy.');
    return a.t === 'roll' ? rollDice(state, random) : 'First roll your dice.';
  }
  if (a.t === 'place') return place(state, a, random);
  return a.t === 'power' ? power(state, a, random) : 'This is not possible now.';
}

// The dice of this player become ally dice.
export function removePlayer(state, id) {
  const at = state.order.indexOf(id);
  if (at < 0) return;
  const mine = at === state.turn;
  const next = state.order[(at + 1) % state.order.length];
  const all = [...state.pool[id], ...(mine ? state.rolled : [])];
  state.pool[next].push(...all);
  const { desert, fortress, forest, cave } = state.lands;
  const lists = [...Object.values(state.pool), state.vortex, state.counter, ...state.foes.map((f) => f.dice), ...Object.values(fortress.parts),
    desert.one, desert.two, desert.eaten, desert.cells, forest.path, forest.left, forest.right, cave.row, cave.cells, ...state.ask.map((a) => (a.t === 'avenge' ? a.dice : []))];
  for (const die of lists.filter(Boolean).flat()) if (die?.owner === id) die.owner = 'ally';
  if (mine) for (const ask of state.ask) if (ask.t === 'avenge') state.pool[next].push(...ask.dice);
  delete state.pool[id];
  delete state.heroes[id];
  state.order.splice(at, 1);
  if (at < state.turn) state.turn -= 1;
  state.turn %= state.order.length;
  if (state.phase === 'over') return;
  if (mine) startTurn(state);
}

export function viewFor(state) {
  const { deck, ...open } = state;
  return { ...open, deck: deck.length };
}
