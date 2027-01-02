// One player judges, the others hand in cards, the best one wins a point.
// Dark Cards uses this.
// Two players have a third one: Mr. Random. His answers come from the deck.
import { shuffle } from './random.js';

export const HAND = 7;
export const RANDOM = 'random'; // the id of Mr. Random
const RANDOM_ANSWERS = 3;
// He plays in each round, and the players only in every second one. So he needs twice as many points.
export const goalOf = (game, id) => (id === RANDOM ? 2 : 1) * game.goal;

export function newGame({ players, prompts, answers, goal = 5, size = HAND, random = Math.random }) {
  const state = {
    players: [...players], goal, size, judge: players[0], round: 0,
    prompts: shuffle(prompts, random), deck: shuffle(answers, random), trash: [],
    hands: Object.fromEntries(players.map((id) => [id, []])),
    points: Object.fromEntries([...players, ...(players.length === 2 ? [RANDOM] : [])].map((id) => [id, 0])),
    swapped: [],
  };
  newRound(state, random);
  return state;
}

// Takes up to `n` cards from the deck. An empty deck gets the old cards again.
function draw(state, n, random) {
  const cards = [];
  while (cards.length < n) {
    if (!state.deck.length) state.deck = shuffle(state.trash.splice(0), random);
    if (!state.deck.length) break;
    cards.push(state.deck.pop());
  }
  return cards;
}

function deal(state, id, random) {
  state.hands[id].push(...draw(state, state.size - state.hands[id].length, random));
}

function newRound(state, random) {
  state.round += 1;
  const prompt = state.prompts.shift();
  state.prompts.push(prompt);
  for (const id of state.players) deal(state, id, random);
  Object.assign(state, {
    prompt, phase: 'play', // play -> judge -> show -> play ... -> over
    entries: [], // { by, cards }
    winner: null,
  });
}

const checkEntries = (state, random) => {
  if (state.entries.length < state.players.length - 1) return;
  if (RANDOM in state.points) {
    for (let i = 0; i < RANDOM_ANSWERS; i++) state.entries.push({ by: RANDOM, cards: draw(state, state.prompt.pick, random) });
  }
  state.entries = shuffle(state.entries, random); // so nobody knows who it was
  state.phase = 'judge';
};

function cardsText(state) {
  return `${state.prompt.pick} cards`;
}

const handText = (state) => `Pick ${state.prompt.pick === 1 ? 'one card' : cardsText(state)}.`;

// Is this a list of different cards from the hand, as many as the prompt needs?
function isHand(state, player, cards) {
  return Array.isArray(cards) && cards.length === state.prompt.pick && new Set(cards).size === cards.length
    && cards.every((c) => state.hands[player].includes(c));
}

// All moves. They return what is wrong, or null.
const ACTIONS = {
  hand(state, { cards }, { player, judge, random }) {
    if (state.phase !== 'play' || judge) return 'Not now.';
    if (state.entries.some((e) => e.by === player)) return 'You already played.';
    if (!isHand(state, player, cards)) return handText(state);
    state.hands[player] = state.hands[player].filter((c) => !cards.includes(c));
    state.entries.push({ by: player, cards });
    checkEntries(state, random);
    return null;
  },
  swap(state, action, { player, judge, random }) { // once per game: a new hand
    if (state.phase !== 'play' || judge || state.entries.some((e) => e.by === player)) return 'Not now.';
    if (state.swapped.includes(player)) return 'You can do this only once per game.';
    state.swapped.push(player);
    state.trash.push(...state.hands[player].splice(0));
    deal(state, player, random);
    return null;
  },
  win(state, { i }, { judge }) {
    if (state.phase !== 'judge' || !judge) return 'Not now.';
    const entry = state.entries[i];
    if (!entry) return 'Pick a card.';
    state.winner = i;
    if (entry.by in state.points) state.points[entry.by] += 1; // they may have left
    state.phase = 'show';
    return null;
  },
  next(state, action, { random }) {
    if (state.phase !== 'show') return 'Not now.';
    state.trash.push(...state.entries.flatMap((e) => e.cards));
    if (Object.entries(state.points).some(([id, n]) => n >= goalOf(state, id))) {
      state.phase = 'over';
      return null;
    }
    state.judge = state.players[(state.players.indexOf(state.judge) + 1) % state.players.length];
    newRound(state, random);
    return null;
  },
};

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, judge: player === state.judge, random });
}

export function viewFor(state, player) {
  const { hands, deck, trash, prompts, entries, ...open } = state;
  const shown = state.phase === 'judge' || state.phase === 'show' || state.phase === 'over';
  return {
    ...open,
    hand: hands[player] ?? null,
    done: state.phase === 'play' ? entries.map((e) => e.by) : [],
    entries: shown ? entries.map(({ by, cards }) => (state.phase === 'judge' ? { cards } : { by, cards })) : [],
    mine: entries.find((e) => e.by === player)?.cards ?? null,
  };
}

function leave(state, player, random) {
  const i = state.players.indexOf(player);
  state.players.splice(i, 1);
  if (state.phase === 'play' || state.phase === 'judge') {
    if (state.judge === player) {
      // Cards go back and the next player judges.
      for (const { by, cards } of state.entries) if (by !== player) state.hands[by].push(...cards);
      state.judge = state.players[i % state.players.length];
      newRound(state, random);
    } else if (state.phase === 'play') {
      state.entries = state.entries.filter((e) => e.by !== player);
      checkEntries(state, random);
    }
  } else if (state.judge === player) state.judge = state.players[(i || state.players.length) - 1];
  delete state.points[player];
}
// Can the game go on without this player? It needs three, as two play with Mr. Random.
export function removePlayer(state, player, players, random = Math.random) {
  if (!state.players.includes(player)) return true;
  if (state.players.length <= 3) return false;
  leave(state, player, random);
  return true;
}
