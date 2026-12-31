// The Mind: play all cards in rising order, without talking.
import { shuffle } from '../shared/random.js';

const LEVELS = { 2: 12, 3: 10, 4: 8 };
const REWARDS = { 2: 'star', 3: 'life', 5: 'star', 6: 'life', 8: 'star', 9: 'life' };
const MAX = { star: 3, life: 5 };

export function newGame({ players, extraLives = 0, blind = false, random = Math.random }) {
  const state = {
    players,
    blind, // cards lie face down until the level is over
    level: 0,
    levels: LEVELS[players.length],
    lives: players.length + extraLives,
    stars: 1,
    hands: {},
    pile: [],
    phase: 'ready', // ready -> play -> ready ... -> over
    ready: [],
    votes: [], // players who want to use a star
    news: null, // { type, by, card, cards: [{ player, card }] }
    won: false,
  };
  deal(state, random);
  return state;
}

function deal(state, random) {
  state.level += 1;
  state.pile = [];
  state.phase = 'ready';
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

// Puts away all cards that `test` picks. Returns them with their owners.
function putAway(state, test) {
  const cards = [];
  for (const player of state.players) {
    for (const card of state.hands[player].filter((c) => test(c, player))) cards.push({ player, card });
    state.hands[player] = state.hands[player].filter((c) => !test(c, player));
  }
  return cards.sort((a, b) => a.card - b.card);
}

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  const hand = state.hands[player];
  switch (action.t) {
    case 'ready':
      if (state.phase !== 'ready') return 'Not now.';
      if (!state.ready.includes(player)) state.ready.push(player);
      if (state.ready.length === state.players.length) {
        Object.assign(state, { phase: 'play', ready: [], votes: [], news: null });
      }
      return null;
    case 'play': {
      if (state.phase !== 'play') return 'Not now.';
      if (!hand.length) return 'You have no cards.';
      const card = hand.shift();
      state.pile.push(card);
      state.votes = [];
      if (state.blind) {
        state.news = { type: 'down', by: player };
        if (state.players.some((id) => state.hands[id].length)) return null;
        // Now all cards are turned over. Each card after a higher one costs a life.
        const wrong = state.pile.filter((c, i) => state.pile.slice(0, i).some((before) => before > c));
        state.news = { type: 'open', order: state.pile, wrong };
        state.lives = Math.max(0, state.lives - wrong.length);
        if (!state.lives) state.phase = 'over';
        else checkLevel(state, random);
        return null;
      }
      const cards = putAway(state, (c) => c < card);
      state.news = { type: cards.length ? 'miss' : 'play', by: player, card, cards };
      if (cards.length) {
        state.lives -= 1;
        if (state.lives === 0) {
          state.phase = 'over';
          return null;
        }
        state.phase = 'ready'; // take a breath
      }
      checkLevel(state, random);
      return null;
    }
    case 'star': {
      if (state.phase !== 'play') return 'Not now.';
      if (!state.stars) return 'There is no star left.';
      const i = state.votes.indexOf(player);
      if (i >= 0) state.votes.splice(i, 1);
      else state.votes.push(player);
      if (state.votes.length === state.players.length) {
        const lowest = Object.fromEntries(state.players.map((id) => [id, state.hands[id][0]]));
        const cards = putAway(state, (c, id) => c === lowest[id]);
        state.stars -= 1;
        state.votes = [];
        state.phase = 'ready';
        state.news = { type: 'star', cards };
        checkLevel(state, random);
      }
      return null;
    }
    default:
      return 'Unknown action.';
  }
}

export function viewFor(state, player) {
  const { hands, ...open } = state;
  return {
    ...open,
    pile: state.blind && state.phase !== 'over' ? state.pile.map(() => null) : state.pile,
    hand: hands[player] ?? [],
    counts: Object.fromEntries(state.players.map((id) => [id, hands[id].length])),
    left: state.phase === 'over' ? hands : null,
  };
}
