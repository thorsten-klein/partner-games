// Codenames Duet: two sides. Each side sees its own key and gives clues for it.
import { notYet, setDecider } from '../shared/agree.js';
import { shuffle } from '../shared/random.js';

// How the two keys fit together: a = agent, k = killer, n = nobody.
const PAIRS = [['aa', 3], ['an', 5], ['na', 5], ['ak', 1], ['ka', 1], ['kk', 1], ['kn', 1], ['nk', 1], ['nn', 7]];
export const AGENTS = 15;
export const TURNS = 9;

export function newGame({ players, sides, words, turns = TURNS, random = Math.random }) {
  const pairs = shuffle(PAIRS.flatMap(([pair, n]) => new Array(n).fill(pair)), random);
  return {
    sides: sides ?? Object.fromEntries(players.map((id, i) => [id, i % 2])),
    words: shuffle(words, random).slice(0, 25),
    keys: [0, 1].map((side) => pairs.map((pair) => pair[side])),
    found: new Array(25).fill(false),
    // Wrong guesses, per side that gave the clue.
    missed: [new Array(25).fill(false), new Array(25).fill(false)],
    turns,
    maxTurns: turns,
    giver: 0, // side that gives the clue
    phase: 'clue', // clue -> guess -> clue ... -> sudden -> over
    clue: null, // { word, number }
    guesses: 0,
    picks: {}, // player -> word index, shown to all
    news: null,
    won: false,
  };
}

export const leftFor = (state, side) =>
  state.keys[side].filter((type, i) => type === 'a' && !state.found[i]).length;

const plain = (word) => word.toLocaleLowerCase();

export function checkClue(state, word) {
  if (!word) return 'Enter a word.';
  if (word.length > 24 || !/^\p{L}[\p{L}\p{M}\p{N}'’-]*$/u.test(word)) return 'Use one single word.';
  const clash = state.words.find((other, i) => !state.found[i]
    && (plain(other).includes(plain(word)) || plain(word).includes(plain(other))));
  return clash ? `“${clash}” is on the table. Do not use it or parts of it.` : null;
}

function endTurn(state) {
  state.turns -= 1;
  state.decider = null;
  state.clue = null;
  state.guesses = 0;
  state.picks = {};
  if (state.turns === 0) {
    state.phase = 'sudden';
    return;
  }
  state.phase = 'clue';
  const other = 1 - state.giver;
  if (leftFor(state, other)) state.giver = other;
}

function guess(state, player, i) {
  // In the last round both sides may guess, each with the key of the other side.
  const giver = 1 - state.sides[player];
  const type = state.keys[giver][i];
  state.picks = {};
  state.news = { by: player, word: state.words[i], type };
  if (type === 'a') {
    state.found[i] = true;
    state.guesses += 1;
    if (state.found.filter(Boolean).length === AGENTS) {
      state.phase = 'over';
      state.won = true;
    } else if (state.phase === 'guess' && !leftFor(state, giver)) endTurn(state);
    return;
  }
  state.missed[giver][i] = true;
  if (type === 'k' || state.phase === 'sudden') {
    state.phase = 'over';
    state.news.end = type === 'k' ? 'killer' : 'time';
  } else endTurn(state);
}

const isGuessing = (state, side) => state.phase === 'sudden' || (state.phase === 'guess' && side !== state.giver);

// All moves. They return what is wrong, or null.
const ACTIONS = {
  clue(state, action, { side }) {
    if (state.phase !== 'clue' || side !== state.giver) return 'Not now.';
    const word = String(action.word ?? '').trim();
    const number = Number(action.number);
    const error = checkClue(state, word);
    if (error) return error;
    if (!Number.isInteger(number) || number < 0 || number > 9) return 'Pick a number from 0 to 9.';
    Object.assign(state, { clue: { word, number }, phase: 'guess', guesses: 0, picks: {}, news: null });
    return null;
  },
  decider: (state, { id }, { player }) => setDecider(state, player, id, guessers(state)),
  pick(state, { i }, { player, side }) {
    if (!isGuessing(state, side)) return 'Not now.';
    if (!canGuess(state, side, i)) return 'Pick another word.';
    if (state.picks[player] === i) delete state.picks[player];
    else state.picks[player] = i;
    return null;
  },
  guess(state, { i }, { player, side }) {
    if (!isGuessing(state, side)) return 'Not now.';
    if (state.picks[player] !== i || !canGuess(state, side, i)) return 'Pick a word first.';
    if (missing(state, player, i).length) return state.decider ? 'Another player decides now.' : 'First your whole side must pick the same word.';
    guess(state, player, i);
    return null;
  },
  stop(state, action, { side }) {
    if (state.phase !== 'guess' || side === state.giver) return 'Not now.';
    if (!state.guesses) return 'You must guess at least once.';
    state.news = null;
    endTurn(state);
    return null;
  },
};

export function act(state, player, action) {
  const side = state.sides[player];
  if (side === undefined) return 'You can join the next game.';
  return Object.hasOwn(ACTIONS, action.t) ? ACTIONS[action.t](state, action, { player, side }) : 'Unknown action.';
}

// Players of the same side who have not picked this word yet.
export const sideOf = (state, player) => Object.keys(state.sides).filter((id) => state.sides[id] === state.sides[player]);
export const missing = (state, player, i) => notYet(sideOf(state, player), state.picks, i, state.decider);

// Everyone who may guess now.
export const guessers = (state) => Object.keys(state.sides)
  .filter((id) => state.phase === 'sudden' || (state.phase === 'guess' && state.sides[id] !== state.giver));

export const canGuess = (state, side, i) =>
  Number.isInteger(i) && i >= 0 && i < 25 && !state.found[i] && !state.missed[1 - side][i];

export function viewFor(state, player) {
  const side = state.sides[player];
  const { keys, ...open } = state;
  const over = state.phase === 'over';
  return {
    ...open,
    side: side ?? null,
    keys: keys.map((key, i) => (over || i === side ? key : null)),
    left: [leftFor(state, 0), leftFor(state, 1)],
  };
}

export function removePlayer(state, player) {
  const side = state.sides[player];
  delete state.sides[player];
  delete state.picks[player];
  if (state.decider === player) state.decider = null;
  return side === undefined || Object.values(state.sides).includes(side);
}
