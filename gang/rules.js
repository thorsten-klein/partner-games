// The Gang: poker together. Take chips to show who has the best hand.
// Two players also have a secret hand. One of its cards is open, and both can move its chip.
import { shuffle } from '../shared/random.js';

export const SUITS = ['spade', 'heart', 'club', 'diamond'];
export const ROUNDS = 4; // cards on the table: 0, 3, 4, 5
const GOAL = 3;
export const SECRET = 'secret'; // the id of the secret hand
// After the first open vault each round has one of these.
export const CHALLENGES = ['late', 'secret', 'hold', 'short'];

const DECK = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 2 })));

export function newGame({ players, maxAlarms = GOAL, challenges = false, random = Math.random }) {
  const state = { players, vaults: 0, alarms: 0, maxAlarms, challenges, challenge: null, heist: 0, phase: 'chips' }; // chips -> reveal -> chips ... -> over
  newHeist(state, random);
  return state;
}

// All hands: of the players, and the secret one.
export const seatsOf = ({ players }) => (players.length === 2 ? [...players, SECRET] : players);

function newHeist(state, random) {
  const deck = shuffle(DECK, random);
  const next = CHALLENGES.filter((c) => c !== state.challenge);
  state.challenge = state.challenges && state.vaults ? next[Math.floor(random() * next.length)] : null;
  Object.assign(state, {
    heist: state.heist + 1,
    phase: 'chips',
    round: state.challenge === 'late' ? 1 : 0,
    hands: Object.fromEntries(seatsOf(state).map((id) => [id, deck.splice(0, 2)])),
    river: deck.splice(0, 5),
    chips: {}, // player -> number, 1 is the weakest hand
    history: state.challenge === 'late' ? [{}] : [], // chips of the earlier rounds
    ready: [],
    result: null, // { success, order: [{ player, chip, name, ok }] }
  });
}

export const tableCards = (state) => state.river.slice(0, [0, 3, 4, 5][state.round]);

// ---- Poker hands ----

const NAMES = ['High card', 'Pair', 'Two pairs', 'Three of a kind', 'Straight', 'Flush',
  'Full house', 'Four of a kind', 'Straight flush'];

function rankFive(cards) {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const count = {};
  for (const r of ranks) count[r] = (count[r] ?? 0) + 1;
  const groups = Object.entries(count).map(([r, n]) => [n, Number(r)]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const low = ranks.join() === '14,5,4,3,2'; // ace, 2, 3, 4, 5
  const straight = groups.length === 5 && (ranks[0] - ranks[4] === 4 || low);
  const shape = groups.map(([n]) => n).join('');
  let type = { 41: 7, 32: 6, 311: 3, 221: 2, 2111: 1 }[shape] ?? 0;
  if (flush) type = Math.max(type, 5);
  if (straight) type = flush ? 8 : 4;
  return [type, ...(low ? [5] : groups.map(([, r]) => r))];
}

export function compareHands(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  }
  return 0;
}

// The best five of all cards.
export function bestHand(cards) {
  if (cards.length < 5) {
    const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
    return ranks[0] === ranks[1] ? [1, ...ranks] : [0, ...ranks];
  }
  let best = null;
  const pick = (from, chosen) => {
    if (chosen.length === 5) {
      const rank = rankFive(chosen);
      if (!best || compareHands(rank, best) > 0) best = rank;
      return;
    }
    for (let i = from; i <= cards.length - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return best;
}

export const handName = (hand) => NAMES[hand[0]];

// ---- Actions ----

function reveal(state) {
  const order = seatsOf(state)
    .map((player) => ({ player, chip: state.chips[player], hand: bestHand([...state.hands[player], ...state.river]) }))
    .sort((a, b) => a.chip - b.chip)
    .map((entry, i, all) => ({
      player: entry.player,
      chip: entry.chip,
      name: handName(entry.hand),
      // Equal hands may stand in any order.
      ok: i === 0 || compareHands(entry.hand, all[i - 1].hand) >= 0,
    }));
  const success = order.every((entry) => entry.ok);
  state.result = { success, order };
  state.phase = 'reveal';
  if (success) state.vaults += 1;
  else state.alarms += 1;
}

function nextRound(state) {
  state.ready = [];
  if (state.round === ROUNDS - (state.challenge === 'short' ? 2 : 1)) reveal(state);
  else {
    state.history.push(state.chips);
    state.chips = {};
    state.round += 1;
  }
}

// All moves. They return what is wrong, or null.
const ACTIONS = {
  // With `secret`, the chip is for the secret hand.
  take(state, player, { chip, secret }) {
    const seats = seatsOf(state);
    const seat = secret && seats.includes(SECRET) ? SECRET : player;
    if (state.phase !== 'chips') return 'Not now.';
    if (!Number.isInteger(chip) || chip < 1 || chip > seats.length) return 'Pick a chip.';
    const owner = seats.find((id) => state.chips[id] === chip);
    if (owner && ![player, SECRET].includes(owner) && state.challenge === 'hold') return 'This time you cannot take chips from others.';
    if (owner) delete state.chips[owner];
    if (owner !== seat) state.chips[seat] = chip; // a tap on your own chip gives it back
    state.ready = [];
    return null;
  },
  ready(state, player) {
    if (state.phase !== 'chips') return 'Not now.';
    if (seatsOf(state).some((id) => !state.chips[id])) return 'First all players need a chip.';
    if (!state.ready.includes(player)) state.ready.push(player);
    if (state.ready.length === state.players.length) nextRound(state);
    return null;
  },
  next(state, player, action, random) {
    if (state.phase !== 'reveal') return 'Not now.';
    if (state.vaults === GOAL || state.alarms === state.maxAlarms) state.phase = 'over';
    else newHeist(state, random);
    return null;
  },
};

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  return Object.hasOwn(ACTIONS, action.t) ? ACTIONS[action.t](state, player, action, random) : 'Unknown action.';
}

export function viewFor(state, player) {
  const { hands, river, ...open } = state;
  const all = state.phase !== 'chips';
  const table = tableCards(state);
  const seen = (id) => {
    if (all || id === player) return hands[id];
    return id === SECRET ? [hands[id][0], null] : null;
  };
  return {
    ...open,
    seats: seatsOf(state),
    history: state.challenge === 'secret' && !all ? [] : state.history,
    table: state.phase === 'chips' ? table : river,
    hands: Object.fromEntries(seatsOf(state).map((id) => [id, seen(id)])),
    mine: hands[player] ? handName(bestHand([...hands[player], ...table])) : null,
  };
}
