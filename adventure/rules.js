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
  const list = heroes === 'first' ? FIRST_HEROES : Object.keys(HEROES);
  const drawn = shuffle(list, random);
  return {
    order,
    turn: 0,
    round: 1,
    phase: heroes === 'choose' ? 'heroes' : 'start', // heroes, start, place, enemy, over
    heroes: heroes === 'choose' ? {} : Object.fromEntries(order.map((id, i) => [id, drawn[i]])),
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

// Returns why these dice do not fit, or null. `spots` are fields, for side B of desert and cave.
export function whyNot(state, land, dice, spots = []) {
  const at = state.lands[land];
  const side = state.sides[land];
  const values = [...new Set(dice.map((d) => d.value))];
  if (!dice.length) return 'Pick a die first.';
  if (land === 'desert') {
    if (values.some((v) => v !== 1)) return 'The desert needs ones.';
    if (side === 'A') return at.one.length + dice.length > 3 ? 'There is not so much space.' : null;
    if (spots.length !== dice.length || new Set(spots).size !== spots.length || spots.some((s) => at.cells[s] !== null)) return 'Pick a free field for each die.';
    return null;
  }
  if (land === 'fortress') {
    for (const v of values) {
      if (!at.parts[v]) return 'The fortress needs a 2, 3 or 4.';
      if (side === 'A' && at.open.includes(v)) return 'This gate is open already.';
      if (at.parts[v].length + dice.filter((d) => d.value === v).length > (side === 'A' ? 4 : SECTION[at.level[v]])) return 'There is not so much space.';
    }
    return null;
  }
  if (land === 'forest') {
    if (side === 'A') {
      if (at.stones >= THORNS.length) return 'The path ends here.';
      if (values.some((v) => v < 5)) return 'The forest needs a 5 or 6.';
      return at.path.length + dice.length > THORNS[at.stones] ? 'There is not so much space.' : null;
    }
    const gate = gateOf(at);
    if (gate) return dice.length === 1 && values[0] === gate ? null : 'The arch is full. It needs one die with the number of the gate.';
    if (values.some((v) => v < 5)) return 'The forest needs a 5 or 6.';
    const count = (v) => dice.filter((d) => d.value === v).length;
    const [left, right] = [at.left.length + count(6), at.right.length + count(5)];
    if (left + right > ARCH) return 'There is not so much space.';
    return left === ARCH || right === ARCH ? 'The arch needs fives and sixes.' : null;
  }
  if (dice.length > 1) return 'The ice cave takes one die of a roll.';
  if (side === 'A') return at.row.some((d) => d.value === dice[0].value) ? 'This number is there already.' : null;
  if (spots.length !== 1 || !(spots[0] in at.cells) || at.cells[spots[0]] !== null) return 'Pick a free field.';
  const same = NEXT_TO.some(([a, b]) => (a === spots[0] && at.cells[b]?.value === dice[0].value) || (b === spots[0] && at.cells[a]?.value === dice[0].value));
  return same ? 'The same number must not lie next to it.' : null;
}
// Forest, side B: the number that closes the arch, or 0.
export const gateOf = ({ left, right }) => (left.length + right.length === ARCH ? left.length : 0);
export const sizeOf = (side, at, v) => (side === 'A' ? 4 : SECTION[at.level[v]]);

function put(state, land, dice, spots = []) {
  const at = state.lands[land];
  const side = state.sides[land];
  if (land === 'desert' && side === 'A') {
    at.one.push(...dice);
    if (at.one.length === 3) passOn(state, 'one');
  } else if (land === 'desert') {
    dice.forEach((d, i) => { at.cells[spots[i]] = d; });
    checkChains(state);
  } else if (land === 'fortress') {
    for (const die of dice) at.parts[die.value].push(die);
    for (const v of [2, 3, 4]) {
      if (at.parts[v].length < sizeOf(side, at, v)) continue;
      const back = at.parts[v];
      at.parts[v] = [];
      if (side === 'A') at.open.push(v); else at.level[v] += 1;
      state.news.push(['gate', v]);
      returned(state, back, land);
      if (side === 'A' && at.open.length === 3) { at.open = []; stone(state, land); }
      if (side === 'B' && at.level[v] === 3) { at.level[v] = 0; stone(state, land); }
    }
  } else if (land === 'forest' && side === 'A') {
    at.path.push(...dice);
    if (at.path.length === THORNS[at.stones]) {
      const back = at.path;
      at.path = [];
      at.stones += 1;
      returned(state, back, land);
      stone(state, land);
    }
  } else if (land === 'forest') {
    if (gateOf(at)) {
      state.vortex.push(...dice);
      const back = [...at.left, ...at.right];
      Object.assign(at, { left: [], right: [] });
      returned(state, back, land);
      stone(state, land);
    } else for (const die of dice) (die.value === 6 ? at.left : at.right).push(die);
  } else if (side === 'A') {
    at.row.push(dice[0]);
    if (at.row.length === 6) claimRow(state);
    else if (at.row.length >= 4) state.ask.push({ t: 'cave' });
  } else {
    at.cells[spots[0]] = dice[0];
    const full = fullLines(at);
    if (full.some(([line]) => line.includes(spots[0]))) state.ask.push({ t: 'cave' });
  }
}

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
  const at = state.lands[land];
  const side = state.sides[land];
  const drop = (list) => {
    const die = list.length && cheapest(state, list);
    if (!die) return [];
    list.splice(list.indexOf(die), 1);
    return [die];
  };
  if (land === 'desert' && side === 'A') return drop(at.one);
  if (land === 'fortress') return [2, 3, 4].flatMap((v) => drop(at.parts[v]));
  if (land === 'forest' && side === 'B') return [...drop(at.left), ...drop(at.right)];
  if (land === 'forest') {
    return [5, 6].flatMap((v) => {
      const die = cheapest(state, at.path.filter((d) => d.value === v));
      if (die) at.path.splice(at.path.indexOf(die), 1);
      return die ? [die] : [];
    });
  }
  if (land === 'cave' && side === 'A') {
    const top = [...at.row].sort((a, b) => b.value - a.value)[0];
    if (top) at.row.splice(at.row.indexOf(top), 1);
    return top ? [top] : [];
  }
  const clear = (die) => { at.cells[at.cells.indexOf(die)] = null; return die; };
  const dice = at.cells.filter(Boolean);
  if (land === 'cave') {
    const best = Math.max(...dice.map((d) => d.value));
    return dice.length ? [clear(cheapest(state, dice.filter((d) => d.value === best)))] : [];
  }
  // Two dice of the desert: first those that help the fewest open chains.
  const help = (die) => CHAINS.filter((chain, i) => !at.done.includes(i) && chain.includes(at.cells.indexOf(die))).length;
  return [...dice].sort((a, b) => help(a) - help(b)).slice(0, 2).map(clear);
}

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
  const sift = (list) => { const keep = list.filter((d) => d.value !== number); gone.push(...list.filter((d) => d.value === number)); return keep; };
  for (const land of LANDS) {
    const at = state.lands[land];
    for (const key of ['one', 'path', 'left', 'right', 'row']) if (at[key]) at[key] = sift(at[key]);
    if (at.parts) for (const v of [2, 3, 4]) at.parts[v] = sift(at.parts[v]);
    if (at.cells) at.cells = at.cells.map((d) => (d?.value === number ? (gone.push(d), null) : d));
  }
  state.counter = sift(state.counter);
  state.vortex.push(...gone);
  state.news.push(['fire', number, gone.length]);
}

function reveal(state, random) {
  const card = state.deck.shift();
  state.news = [];
  state.last = card;
  if (card.kind === 'master') {
    for (const foe of state.foes) attack(state, foe, random);
    if (state.phase !== 'over') {
      state.news.push(['attack', 'master']);
      const lands = rollLand(state, random);
      for (const land of lands) hurt(state, land, lands.length > 1 ? 1 : 2);
    }
    state.deck = shuffle([...state.deck, card], random);
  } else if (card.kind === 'dragon') dragon(state, card.number);
  else {
    const rank = FOES[card.kind][2];
    for (const foe of state.foes) if (FOES[foe.kind][2] < rank) attack(state, foe, random);
    const foe = { id: card.id, kind: card.kind, dice: [] };
    state.foes.push(foe);
    attack(state, foe, random);
  }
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

function power(state, a, random) {
  const me = turnOf(state);
  const hero = state.heroes[me];
  if (state.used) return 'You used your power in this turn.';
  const [die, other] = pick(state.rolled, [a.die, a.other]);
  const isNumber = Number.isInteger(a.value) && a.value >= 1 && a.value <= 6;
  if (hero === 'adventurer') for (const d of state.rolled) d.value = roll(random);
  else if (hero === 'healer') {
    if (!die) return 'Pick a die first.';
    if (!LANDS.includes(a.land) || !state.damage[a.land]) return 'This land has no damage.';
    state.rolled.splice(state.rolled.indexOf(die), 1);
    state.pool[me].push(die);
    state.damage[a.land] -= 1;
    state.used = true;
    state.news = [['healed', a.land, 1]];
    goOn(state, random);
    return null;
  } else if (hero === 'protector') {
    const lost = state.vortex.find((d) => d.id === a.die);
    if (!lost || lost.owner === me || !(lost.owner in state.pool)) return 'Pick a die of another player in the vortex.';
    state.vortex.splice(state.vortex.indexOf(lost), 1);
    giveBack(state, [lost]);
  } else if (hero === 'summoner') {
    if (die?.owner !== 'bonus' || !isNumber) return 'Pick one of your bonus dice.';
    die.value = a.value;
  } else if (hero === 'sorcerer') {
    if (!die || !other || die === other || !isNumber) return 'Pick two dice.';
    state.rolled.splice(state.rolled.indexOf(die), 1);
    state.vortex.push(die);
    other.value = a.value;
  } else return 'This power works by itself.';
  state.used = true;
  return null;
}

function place(state, a, random) {
  const me = turnOf(state);
  const ids = Array.isArray(a.dice) ? a.dice : [];
  const dice = pick(state.rolled, ids);
  if (!dice.length || dice.some((d) => !d) || new Set(ids).size !== ids.length) return 'Pick a die first.';
  const values = new Set(dice.map((d) => d.value));
  const two = values.size > 1;
  if (two && !(state.heroes[me] === 'warrior' && !state.used && values.size === 2)) return 'Pick dice of one number only.';
  const spots = Array.isArray(a.spots) ? a.spots.map(Number) : [];
  const foe = a.to === 'foe' && state.foes.find((f) => f.id === a.foe);
  if (!LANDS.includes(a.to) && a.to !== 'counter' && !foe) return 'Pick a land, an enemy or the counter vortex.';
  let frost = null;
  if (a.frost !== undefined && a.frost !== null) {
    const at = state.lands.cave;
    frost = (at.row ?? at.cells).find((d) => d?.id === a.frost);
    if (!frost || state.heroes[me] !== 'frostrunner' || state.used || !LANDS.includes(a.to) || a.to === 'cave') return 'This die cannot move there.';
  }
  const all = frost ? [...dice, frost] : dice;
  if (LANDS.includes(a.to)) {
    const why = whyNot(state, a.to, all, spots);
    if (why) return why;
  }
  state.news = [];
  state.rolled = state.rolled.filter((d) => !dice.includes(d));
  if (two || frost) state.used = true;
  if (frost) {
    const at = state.lands.cave;
    if (at.row) at.row.splice(at.row.indexOf(frost), 1); else at.cells[at.cells.indexOf(frost)] = null;
  }
  if (foe) {
    foe.dice.push(...dice);
    checkFoe(state, foe);
  } else if (a.to === 'counter') {
    state.counter.push(...dice);
    if (sum(state.counter) >= FREE) {
      const back = [...state.counter, ...state.vortex];
      state.counter = [];
      state.vortex = [];
      state.news.push(['free', back.length]);
      giveBack(state, back);
    }
    // This ends the turn. The other dice stay with their player.
    state.pool[me].push(...state.rolled);
    state.rolled = [];
  } else put(state, a.to, all, spots);
  goOn(state, random);
  return null;
}

function answer(state, a, random) {
  const me = turnOf(state);
  const ask = state.ask[0];
  const ids = Array.isArray(a.dice) ? a.dice : [];
  const done = () => { state.ask.shift(); goOn(state, random); return null; };
  // New decisions of one answer come before the older ones.
  const first = (work) => {
    const later = state.ask.splice(0);
    work();
    if (state.phase !== 'over') state.ask.push(...later.slice(1));
    goOn(state, random);
    return null;
  };
  if (ask.t === 'cave') return first(() => { if (a.take) { if (state.sides.cave === 'A') claimRow(state); else claimLines(state); } });
  if (ask.t === 'pass') {
    if (!state.lands.desert[ask.from].some((d) => d.id === a.die)) return 'Pick one of these dice.';
    return first(() => moveOn(state, ask.from, a.die));
  }
  if (ask.t === 'chain') {
    const at = state.lands.desert;
    const cells = ask.cells.filter((c) => ids.includes(at.cells[c]?.id));
    const back = cells.map((c) => at.cells[c]);
    for (const c of cells) at.cells[c] = null;
    return first(() => returned(state, back, 'desert'));
  }
  if (ask.t === 'without') {
    if (!ask.players.includes(a.player)) return 'Pick a player.';
    const left = ask.players.filter((id) => id !== a.player);
    if (left.length > state.bonus) ask.players = left;
    else { left.forEach((id) => bonusFor(state, id)); return done(); }
    return null;
  }
  if (ask.t === 'kill') {
    const foe = state.foes.find((f) => f.id === a.foe);
    if (!foe) return 'Pick an enemy.';
    beat(state, foe);
    giveBack(state, foe.dice);
    if (!state.foes.length) state.ask = state.ask.filter((x) => x.t !== 'kill' || x === ask);
    return done();
  }
  if (ask.t === 'heal') {
    if (!LANDS.includes(a.land) || !state.damage[a.land]) return 'This land has no damage.';
    const n = Math.min(ask.n, state.damage[a.land]);
    state.damage[a.land] -= n;
    state.news.push(['healed', a.land, n]);
    return done();
  }
  if (ask.t === 'free') {
    const die = state.vortex.find((d) => d.id === a.die);
    if (!die) return 'Pick a die in the vortex.';
    state.vortex.splice(state.vortex.indexOf(die), 1);
    giveBack(state, [die]);
    return done();
  }
  if (ask.t === 'steal') {
    const own = ids.filter((id) => ask.dice.includes(id));
    if (own.length !== ids.length || ids.length > 2) return 'Pick up to two of these dice.';
    const dice = pick(state.pool[me], own);
    state.pool[me] = state.pool[me].filter((d) => !dice.includes(d));
    state.rolled.push(...dice);
    if (dice.length) {
      state.used = true;
      state.ask = [ask, ...state.ask.filter((x) => x.t !== 'steal')];
    }
    return done();
  }
  // The avenger moves the dice one by one. Without a land, the rest comes back.
  const die = ask.dice.find((d) => d.id === a.die);
  if (!a.to) { giveBack(state, ask.dice); return done(); }
  if (!die || !LANDS.includes(a.to)) return 'Pick a die first.';
  const spots = Array.isArray(a.spots) ? a.spots.map(Number) : [];
  const why = whyNot(state, a.to, [die], spots);
  if (why) return why;
  ask.dice.splice(ask.dice.indexOf(die), 1);
  const more = ask.dice.some((d) => LANDS.some((land) => places(state, land, d).length));
  return first(() => {
    put(state, a.to, [die], spots);
    if (state.phase === 'over') return;
    if (more) state.ask.push(ask); else giveBack(state, ask.dice);
  });
}

export function act(state, player, a, random = Math.random) {
  if (state.phase === 'over') return 'The game is over.';
  if (!state.order.includes(player)) return 'You are not in this game.';
  if (state.phase === 'heroes') {
    if (a.t !== 'hero' || !HEROES[a.hero]) return 'Pick a hero.';
    if (Object.entries(state.heroes).some(([id, hero]) => hero === a.hero && id !== player)) return 'This hero is taken.';
    state.heroes[player] = a.hero;
    if (state.order.every((id) => state.heroes[id])) state.phase = 'start';
    return null;
  }
  const me = turnOf(state);
  if (player !== me) return 'It is not your turn.';
  if (state.ask.length) return a.t === 'answer' ? answer(state, a, random) : 'First decide.';
  if (state.phase === 'start') {
    if (!state.pool[me].length) {
      if (a.t !== 'enemy') return 'You have no dice. Show the next enemy.';
      reveal(state, random);
      return null;
    }
    if (a.t !== 'roll') return 'First roll your dice.';
    state.news = [];
    state.rolled = state.pool[me].sort((x, y) => x.id - y.id);
    state.pool[me] = [];
    state.phase = 'place';
    for (const die of state.rolled) die.value = roll(random);
    return null;
  }
  if (state.phase === 'enemy') {
    if (a.t !== 'enemy') return 'Now show the next enemy.';
    reveal(state, random);
    return null;
  }
  if (a.t === 'place') return place(state, a, random);
  if (a.t === 'power') return power(state, a, random);
  return 'This is not possible now.';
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
  if (state.phase === 'heroes') { if (state.order.every((p) => state.heroes[p])) state.phase = 'start'; }
  else if (mine) startTurn(state);
}

export function viewFor(state) {
  const { deck, ...open } = state;
  return { ...open, deck: deck.length };
}
