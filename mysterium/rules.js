// Mysterium: a silent ghost sends dream pictures. The others find out what happened.
import { shuffle } from '../shared/random.js';

export const KINDS = ['person', 'place', 'item'];
export const HAND = 7;
export const HOURS = 7;
export const CARDS = [
  [[':cook:', 'Cook'], [':farmer:', 'Gardener'], [':guard:', 'Guard'], [':doctor:', 'Doctor'], [':painter:', 'Painter'], [':juggler:', 'Juggler'], [':princess:', 'Countess'], [':pilot:', 'Captain'],
    [':detective:', 'Detective'], [':granny:', 'Grandmother'], [':teacher:', 'Teacher'], [':fireman:', 'Fireman'], [':dancer:', 'Dancer'], [':scientist:', 'Chemist'], [':groom:', 'Butler'], [':santa:', 'Santa']],
  [[':castle:', 'Tower'], [':church:', 'Chapel'], [':pine:', 'Forest'], [':circus:', 'Circus'], [':books:', 'Library'], [':bathtub:', 'Bathroom'], [':sailboat:', 'Harbor'], [':masks:', 'Theater'],
    [':grave:', 'Graveyard'], [':train:', 'Station'], [':wineglass:', 'Wine cellar'], [':field:', 'Farm'], [':island:', 'Island'], [':mountain:', 'Mountain'], [':wheel:', 'Fair'], [':bed:', 'Bedroom']],
  [[':dagger:', 'Dagger'], [':flask:', 'Poison'], [':candle:', 'Candle'], [':rope:', 'Rope'], [':hammer:', 'Hammer'], [':yarn:', 'Wool'], [':violin:', 'Violin'], [':vase:', 'Vase'],
    [':scissors:', 'Scissors'], [':apple:', 'Apple'], [':fire:', 'Torch'], [':anchor:', 'Anchor'], [':mirror:', 'Mirror'], [':umbrella:', 'Umbrella'], [':clock:', 'Clock'], [':snake:', 'Snake']],
];

// More cards on the table make it harder.
export const LEVELS = [['1', 'Easy'], ['2', 'Normal'], ['4', 'Hard']];

export function newGame({ ghost, players, pictures, own = false, theme = null, sizes = CARDS.map((list) => list.length), extra = 2, random = Math.random }) {
  const seers = players.filter((id) => id !== ghost);
  // A single seer plays two cases.
  const owners = seers.length === 1 ? [seers[0], seers[0]] : seers;
  const size = owners.length + extra;
  const rows = sizes.map((count) => shuffle(Array.from({ length: count }, (_, i) => i), random).slice(0, size));
  const answers = rows.map((row) => shuffle(row, random));
  const deck = shuffle(Array.from({ length: pictures }, (_, i) => i), random);
  return {
    ghost, own, theme, rows, deck, trash: [],
    hand: deck.splice(0, HAND),
    swaps: 3, // times the ghost can change the whole hand
    // `step` counts what is found: person, place, item.
    cases: owners.map((by, i) => ({ by, answer: answers.map((row) => row[i]), step: 0, visions: [], guess: null, wrong: [], given: false })),
    hour: 1,
    phase: 'night', // night -> morning -> night ... -> final -> vote -> over
    right: [], // cases that were right this hour
    culprit: null, // { case, visions }
    votes: {},
    won: false,
    reason: null,
  };
}

const active = (state) => state.cases.filter((c) => c.step < 3);
const seersOf = (state) => [...new Set(state.cases.map((c) => c.by))];

function refill(state, random) {
  while (state.hand.length < HAND) {
    if (!state.deck.length) state.deck = shuffle(state.trash.splice(0), random);
    if (!state.deck.length) return;
    state.hand.push(state.deck.pop());
  }
}

function takeCards(state, cards) {
  if (!Array.isArray(cards) || !cards.length || new Set(cards).size !== cards.length || cards.some((c) => !state.hand.includes(c))) return false;
  state.hand = state.hand.filter((c) => !cards.includes(c));
  return true;
}

// Wrong cards of the part that this seer looks for now. Older saved games do not have them.
export const wrongOf = (c) => c.wrong ?? [];

function checkNight(state) {
  if (!active(state).every((c) => c.guess !== null)) return;
  state.right = [];
  state.cases.forEach((c, i) => {
    if (c.step > 2) return;
    if (c.guess === c.answer[c.step]) state.right.push(i);
    else c.wrong = [...wrongOf(c), c.guess];
  });
  state.phase = 'morning';
}

function checkVotes(state) {
  const seers = seersOf(state);
  if (!seers.every((id) => state.votes[id] !== undefined)) return;
  const right = seers.filter((id) => state.votes[id] === state.culprit.case).length;
  state.won = right * 2 > seers.length;
  state.reason = state.won ? null : 'vote';
  state.phase = 'over';
}

// Solved cases go one step on. Then the next hour starts, or the last vision.
function endMorning(state) {
  for (const i of state.right) {
    const c = state.cases[i];
    c.step += 1;
    c.wrong = [];
    state.trash.push(...c.visions.splice(0));
  }
  for (const c of state.cases) Object.assign(c, { guess: null, given: false });
  state.right = [];
  if (!active(state).length) state.phase = 'final';
  else if (state.hour === HOURS) Object.assign(state, { phase: 'over', reason: 'time' });
  else Object.assign(state, { hour: state.hour + 1, phase: 'night' });
}

// All moves. They return what is wrong, or null. `one` is the case that the move is for.
const ACTIONS = {
  give(state, { cards }, { ghost, one, random }) {
    if (state.phase !== 'night' || !ghost || !one || one.step > 2 || one.given) return 'Not now.';
    if (!takeCards(state, cards)) return 'Pick one or more pictures.';
    one.visions.push(...cards);
    one.given = true;
    refill(state, random);
    return null;
  },
  swap(state, action, { ghost, random }) {
    if (state.phase !== 'night' && state.phase !== 'final') return 'Not now.';
    if (!ghost || !state.swaps) return 'No new hand left.';
    state.swaps -= 1;
    state.trash.push(...state.hand.splice(0));
    refill(state, random);
    return null;
  },
  guess(state, { card }, { player, one }) {
    if (state.phase !== 'night' || !one || one.by !== player || one.step > 2) return 'Not now.';
    if (!one.given) return 'Wait for a picture from the ghost.';
    if (!state.rows[one.step].includes(card)) return 'Pick a card.';
    if (wrongOf(one).includes(card)) return 'This card was wrong.';
    one.guess = card;
    checkNight(state);
    return null;
  },
  next(state) {
    if (state.phase !== 'morning') return 'Not now.';
    endMorning(state);
    return null;
  },
  final(state, { case: index, cards }, { ghost, one }) {
    if (state.phase !== 'final' || !ghost || !one) return 'Not now.';
    if (cards?.length !== 3 || !takeCards(state, cards)) return 'Pick three pictures.';
    state.culprit = { case: index, visions: cards };
    state.phase = 'vote';
    return null;
  },
  vote(state, { case: index }, { player, ghost, one }) {
    if (state.phase !== 'vote' || ghost) return 'Not now.';
    if (!one) return 'Pick a case.';
    state.votes[player] = index;
    checkVotes(state);
    return null;
  },
};

export function act(state, player, action, random = Math.random) {
  const ghost = player === state.ghost;
  if (!ghost && !seersOf(state).includes(player)) return 'You can join the next game.';
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, ghost, one: state.cases[action.case], random });
}

export function viewFor(state, player) {
  const { deck, trash, hand, cases, culprit, votes, ...open } = state;
  const ghost = player === state.ghost;
  const over = state.phase === 'over';
  return {
    ...open,
    hand: ghost ? hand : null,
    // Found cards are open. Only the ghost knows the rest.
    cases: cases.map(({ answer, ...c }) => ({ ...c, answer: ghost || over ? answer : answer.slice(0, c.step) })),
    culprit: culprit && (ghost || over ? culprit : { visions: culprit.visions }),
    votes: over ? votes : Object.fromEntries(Object.keys(votes).map((id) => [id, id === player ? votes[id] : null])),
  };
}
