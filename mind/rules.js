// The Mind: play all cards in rising order, without talking.
import { shuffle } from '../shared/random.js';

const LEVELS = { 2: 12, 3: 10, 4: 8 };
export const REWARDS = { 2: 'star', 3: 'life', 5: 'star', 6: 'life', 8: 'star', 9: 'life' };
const MAX = { star: 3, life: 5 };

export function newGame({ players, extraLives = 0, blind = false, count = 0, random = Math.random }) {
  const state = {
    players,
    count, // ms to count down when all are ready
    startAt: 0,
    blind, // cards lie face down until the level is over
    level: 0,
    levels: LEVELS[players.length],
    lives: players.length + extraLives,
    stars: 1,
    hands: {},
    pile: [],
    phase: 'ready', // ready -> count -> play -> ready ... -> over
    ready: [],
    votes: [], // players who want to use a star
    news: null, // { type, by, card, cards: [{ player, card }] }
    won: false,
    log: [], // this level and the one before: { level, moves: [{ type, by, card, cards }] }
  };
  deal(state, random);
  return state;
}

function deal(state, random) {
  state.level += 1;
  state.pile = [];
  state.phase = 'ready';
  state.log = [...(state.log ?? []).slice(-1), { level: state.level, moves: [] }];
  const deck = shuffle(Array.from({ length: 100 }, (_, i) => i + 1), random);
  for (const id of state.players) {
    state.hands[id] = deck.splice(0, state.level).sort((a, b) => a - b);
  }
}

function checkLevel(state, random) {
  if (state.players.some((id) => state.hands[id].length)) return;
  const reward = REWARDS[state.level];
  if (reward === 'star') state.stars = Math.min(MAX.star, state.stars + 1);
  if (reward === 'life') state.lives = Math.min(MAX.life, state.lives + 1);
  state.news = { ...state.news, done: state.level, reward: reward ?? null };
  if (state.level === state.levels) {
    state.phase = 'over';
    state.won = true;
  } else deal(state, random);
}

const note = (state, move) => state.log?.at(-1)?.moves.push(move);

// Puts away all cards that `test` picks. Returns them with their owners.
function putAway(state, test) {
  const cards = [];
  for (const player of state.players) {
    for (const card of state.hands[player].filter((c) => test(c, player))) cards.push({ player, card });
    state.hands[player] = state.hands[player].filter((c) => !test(c, player));
  }
  return cards.sort((a, b) => a.card - b.card);
}

function beReady(state, player, now) {
  if (state.phase !== 'ready') return 'Not now.';
  if (!state.ready.includes(player)) state.ready.push(player);
  if (state.ready.length === state.players.length) {
    Object.assign(state, { phase: state.count ? 'count' : 'play', startAt: now + (state.count ?? 0), ready: [], votes: [], news: null });
  }
  return null;
}

// Face down: nobody knows if the card fits. All cards are turned over at the end of the level.
function playDown(state, player, card, random) {
  note(state, { type: 'play', by: player, card, cards: [] });
  state.news = { type: 'down', by: player };
  if (state.players.some((id) => state.hands[id].length)) return;
  // Each card after a higher one costs a life.
  const wrong = state.pile.filter((c, i) => state.pile.slice(0, i).some((before) => before > c));
  state.news = { type: 'open', order: state.pile, wrong };
  state.lives = Math.max(0, state.lives - wrong.length);
  if (!state.lives) state.phase = 'over';
  else checkLevel(state, random);
}

function playOpen(state, player, card, random) {
  const cards = putAway(state, (c) => c < card);
  state.news = { type: cards.length ? 'miss' : 'play', by: player, card, cards };
  note(state, { ...state.news });
  if (cards.length) {
    state.lives -= 1;
    if (state.lives === 0) {
      state.phase = 'over';
      return;
    }
    state.phase = 'ready'; // take a breath
  }
  checkLevel(state, random);
}

function playLowest(state, player, random) {
  if (state.phase !== 'play') return 'Not now.';
  const hand = state.hands[player];
  if (!hand.length) return 'You have no cards.';
  const card = hand.shift();
  state.pile.push(card);
  state.votes = [];
  if (state.blind) playDown(state, player, card, random);
  else playOpen(state, player, card, random);
  return null;
}

function voteForStar(state, player, random) {
  if (state.phase !== 'play') return 'Not now.';
  if (!state.stars) return 'There is no star left.';
  const i = state.votes.indexOf(player);
  if (i >= 0) state.votes.splice(i, 1);
  else state.votes.push(player);
  if (state.votes.length < state.players.length) return null;
  const lowest = Object.fromEntries(state.players.map((id) => [id, state.hands[id][0]]));
  const cards = putAway(state, (c, id) => c === lowest[id]);
  state.stars -= 1;
  state.votes = [];
  state.phase = 'ready';
  state.news = { type: 'star', cards };
  note(state, { ...state.news });
  checkLevel(state, random);
  return null;
}

export function act(state, player, action, random = Math.random, now = Date.now()) {
  // The devices tell when their clock is at zero. Only the clock of the host counts.
  if (state.phase === 'count' && now >= state.startAt) state.phase = 'play';
  if (action.t === 'time') return null;
  if (!state.players.includes(player)) return 'You can join the next game.';
  switch (action.t) {
    case 'ready': return beReady(state, player, now);
    case 'play': return playLowest(state, player, random);
    case 'star': return voteForStar(state, player, random);
    default: return 'Unknown action.';
  }
}

export function viewFor(state, player, now = Date.now()) {
  const { hands, count, startAt, ...open } = state;
  const down = state.blind && state.phase !== 'over'; // the cards of this level are still face down
  const log = state.log ?? [];
  return {
    ...open,
    pile: down ? state.pile.map(() => null) : state.pile,
    log: log.map((round, i) => (down && i === log.length - 1
      ? { ...round, moves: round.moves.map((m) => (m.type === 'play' ? { ...m, card: null } : m)) } : round)),
    left: state.phase === 'count' ? Math.max(0, startAt - now) : null,
    hand: hands[player] ?? [],
    counts: Object.fromEntries(state.players.map((id) => [id, hands[id].length])),
  };
}
