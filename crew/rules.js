// The Crew: a trick game. Each task says who must win which card.
import { shuffle } from '../shared/random.js';

export const SUITS = ['pink', 'blue', 'green', 'yellow'];
export const ROBOT = 'robot'; // third seat in a game for two
const CAPTAIN_CARD = 'rocket-4';

export const suitOf = (card) => card.split('-')[0];
export const rankOf = (card) => Number(card.split('-')[1]);

// Our own missions. Tokens: a number is the place in the order, 'last' is last.
export const MISSIONS = [
  { tasks: 1, tokens: [] },
  { tasks: 2, tokens: [] },
  { tasks: 2, tokens: [1, 2] },
  { tasks: 3, tokens: [] },
  { tasks: 3, tokens: ['last'] },
  { tasks: 3, tokens: [1, 2, 3] },
  { tasks: 4, tokens: [] },
  { tasks: 4, tokens: [1, 'last'] },
  { tasks: 5, tokens: [] },
  { tasks: 5, tokens: [1, 2] },
  { tasks: 6, tokens: ['last'] },
  { tasks: 7, tokens: [1, 2, 3] },
];

const DECK = [
  ...SUITS.flatMap((suit) => Array.from({ length: 9 }, (_, i) => `${suit}-${i + 1}`)),
  ...[1, 2, 3, 4].map((n) => `rocket-${n}`),
];

const ORDER = [...SUITS, 'rocket'];
const sortHand = (cards) => cards.sort((a, b) =>
  ORDER.indexOf(suitOf(a)) - ORDER.indexOf(suitOf(b)) || rankOf(a) - rankOf(b));

export function newGame({ players, mission = 1, random = Math.random }) {
  const seats = [...players];
  const hands = {};
  let columns = null; // the robot's cards: { up, down }
  let deck = shuffle(DECK, random);
  if (players.length === 2) {
    // The captain card always goes to a person.
    const cards = deck.filter((c) => c !== CAPTAIN_CARD).slice(0, 14);
    deck = deck.filter((c) => !cards.includes(c));
    columns = Array.from({ length: 7 }, (_, i) => ({ up: cards[2 * i], down: cards[2 * i + 1] }));
    seats.push(ROBOT);
  }
  players.forEach((id) => { hands[id] = []; });
  deck.forEach((card, i) => hands[players[i % players.length]].push(card));
  players.forEach((id) => sortHand(hands[id]));
  const captain = players.find((id) => hands[id].includes(CAPTAIN_CARD));
  const { tasks, tokens } = MISSIONS[mission - 1];
  const targets = shuffle(DECK.filter((c) => suitOf(c) !== 'rocket'), random).slice(0, tasks);
  return {
    mission,
    seats,
    hands,
    columns,
    captain,
    tasks: targets.map((card, i) => ({ card, token: tokens[i] ?? null, owner: null, done: false })),
    turn: captain,
    phase: 'tasks', // tasks -> play -> over
    trick: [], // { seat, card }
    lastTrick: null, // { cards, winner }
    tricks: Math.min(...Object.values(hands).map((h) => h.length), 14), // tricks left
    radio: {}, // seat -> { card, kind }, one per mission
    won: false,
    reason: null,
  };
}

const after = (state, seat) => state.seats[(state.seats.indexOf(seat) + 1) % state.seats.length];

// The captain also plays for the robot.
export const actorOf = (state) => (state.turn === ROBOT ? state.captain : state.turn);

const cardsOf = (state, seat) =>
  (seat === ROBOT ? state.columns.map((c) => c.up).filter(Boolean) : state.hands[seat]);

// Follow the first suit if you can.
export function playable(cards, trick) {
  if (!trick.length) return cards;
  const same = cards.filter((c) => suitOf(c) === suitOf(trick[0].card));
  return same.length ? same : cards;
}

export function winnerOf(trick) {
  const lead = suitOf(trick[0].card);
  const power = ({ card }) => rankOf(card) + (suitOf(card) === 'rocket' ? 100 : suitOf(card) === lead ? 10 : 0);
  return trick.reduce((best, play) => (power(play) > power(best) ? play : best)).seat;
}

// highest, lowest or only card of its color, or null
export function radioKind(hand, card) {
  const same = hand.filter((c) => suitOf(c) === suitOf(card)).map(rankOf);
  if (suitOf(card) === 'rocket' || !hand.includes(card)) return null;
  if (same.length === 1) return 'only';
  if (rankOf(card) === Math.max(...same)) return 'highest';
  if (rankOf(card) === Math.min(...same)) return 'lowest';
  return null;
}

function end(state, reason) {
  state.phase = 'over';
  state.won = reason === 'done';
  state.reason = reason;
}

function finishTrick(state) {
  const winner = winnerOf(state.trick);
  const cards = state.trick.map((play) => play.card);
  state.lastTrick = { cards: state.trick, winner };
  state.trick = [];
  state.turn = winner;
  state.tricks -= 1;
  // Turn the robot's next cards over.
  for (const column of state.columns ?? []) {
    if (!column.up && column.down) Object.assign(column, { up: column.down, down: null });
  }

  const before = state.tasks.filter((task) => task.done).length;
  const hit = state.tasks.filter((task) => !task.done && cards.includes(task.card));
  if (hit.some((task) => task.owner !== winner)) return end(state, 'wrong');
  hit.forEach((task) => { task.done = true; });
  const now = before + hit.length;
  const inOrder = state.tasks.every(({ token, done }) => {
    if (token === 'last') return !done || now === state.tasks.length;
    if (token === null) return true;
    return done ? !hit.some((t) => t.token === token) || token > before : token > now;
  });
  // A numbered task must not come too early either.
  const early = hit.some(({ token }) => typeof token === 'number' && token > now);
  if (!inOrder || early) return end(state, 'order');
  if (now === state.tasks.length) return end(state, 'done');
  if (state.tricks === 0) return end(state, 'cards');
}

export function act(state, player, action) {
  if (!state.hands[player]) return 'You can join the next game.';
  if (action.t === 'radio') {
    if (state.phase !== 'play' || state.trick.length) return 'Use the radio before a trick starts.';
    if (state.radio[player]) return 'You used your radio in this mission.';
    const kind = radioKind(state.hands[player], action.card);
    if (!kind) return 'Show your highest, lowest or only card of a color. Rockets are not allowed.';
    state.radio[player] = { card: action.card, kind };
    return null;
  }
  if (state.phase === 'over') return 'The mission is over.';
  if (actorOf(state) !== player) return 'It is not your turn.';
  const seat = state.turn;

  if (action.t === 'task') {
    const task = state.tasks[action.i];
    if (state.phase !== 'tasks' || !task || task.owner) return 'Pick an open task.';
    task.owner = seat;
    state.turn = after(state, seat);
    if (state.tasks.every((t) => t.owner)) {
      state.phase = 'play';
      state.turn = state.captain;
    }
    return null;
  }
  if (action.t === 'play') {
    if (state.phase !== 'play') return 'First take all tasks.';
    const cards = cardsOf(state, seat);
    if (!cards.includes(action.card)) return 'Pick one of the cards.';
    if (!playable(cards, state.trick).includes(action.card)) return `You must follow ${suitOf(state.trick[0].card)}.`;
    if (seat === ROBOT) state.columns.find((c) => c.up === action.card).up = null;
    else state.hands[seat] = state.hands[seat].filter((c) => c !== action.card);
    state.trick.push({ seat, card: action.card });
    if (state.trick.length === state.seats.length) finishTrick(state);
    else state.turn = after(state, seat);
    return null;
  }
  return 'Unknown action.';
}

export function viewFor(state, player) {
  const { hands, columns, ...open } = state;
  return {
    ...open,
    hand: hands[player] ?? [],
    counts: Object.fromEntries(Object.entries(hands).map(([id, hand]) => [id, hand.length])),
    robot: columns?.map(({ up, down }) => ({ up, hidden: Boolean(down) })) ?? null,
  };
}
