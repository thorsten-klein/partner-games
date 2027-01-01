// Just One: all write a clue for one guesser. Equal clues are removed.
import { shuffle } from '../shared/random.js';

export const CARDS = 13;

export function newGame({ players, words, cards = CARDS, random = Math.random }) {
  const state = {
    players: [...players],
    guesser: players[0],
    deck: shuffle(words, random).slice(0, cards * 5),
    cards,
    left: cards, // cards in the pile
    score: 0,
    round: 0,
    phase: 'pick', // pick -> write -> compare -> guess -> result -> pick ... -> over
    card: [], // five words
    banned: [], // numbers that nobody knew
    word: null,
    clues: [], // { by, text, out }
    guess: null,
    outcome: null, // right, wrong or pass
  };
  nextRound(state);
  return state;
}

function nextRound(state) {
  if (state.left === 0) {
    state.phase = 'over';
    return;
  }
  state.left -= 1;
  state.round += 1;
  Object.assign(state, {
    phase: 'pick', card: state.deck.splice(0, 5), banned: [], word: null, clues: [], guess: null, outcome: null,
  });
}

// With three players each writer gives two clues.
export const cluesEach = (state) => (state.players.length === 3 ? 2 : 1);

export const plain = (text) =>
  text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

function compareClues(state) {
  const target = plain(state.word);
  const texts = state.clues.map((clue) => plain(clue.text));
  state.clues.forEach((clue, i) => {
    clue.out = texts.indexOf(texts[i]) !== texts.lastIndexOf(texts[i])
      || texts[i].includes(target) || target.includes(texts[i]);
  });
  state.phase = 'compare';
}

const checkDone = (state) => {
  if (state.clues.length >= (state.players.length - 1) * cluesEach(state)) compareClues(state);
};

const NOT_NOW = 'Not now.';

// What a player can do. Each one returns an error text, or null.
const ACTIONS = {
  pick(state, { n }, { guesser }) {
    if (state.phase !== 'pick' || !guesser) return NOT_NOW;
    if (!state.card[n] || state.banned.includes(n)) return 'Pick another number.';
    state.word = state.card[n];
    state.phase = 'write';
    return null;
  },
  // A writer does not know the word.
  unknown(state, action, { guesser }) {
    if (state.phase !== 'write' || guesser) return NOT_NOW;
    if (state.banned.length === 4) return 'This is the last word of the card.';
    state.banned.push(state.card.indexOf(state.word));
    Object.assign(state, { word: null, clues: [], phase: 'pick' });
    return null;
  },
  write(state, action, { guesser, player }) {
    const text = String(action.text ?? '').trim();
    if (state.phase !== 'write' || guesser) return NOT_NOW;
    if (!text) return 'Enter a word.';
    if (text.length > 24 || /\s/.test(text) || !plain(text)) return 'Use one single word.';
    const mine = state.clues.filter((clue) => clue.by === player);
    if (mine.length >= cluesEach(state)) return 'You are done. Wait for the others.';
    if (mine.some((clue) => plain(clue.text) === plain(text))) return 'Write two different words.';
    state.clues.push({ by: player, text, out: false });
    checkDone(state);
    return null;
  },
  toggle(state, { i }, { guesser }) {
    if (state.phase !== 'compare' || guesser || !state.clues[i]) return NOT_NOW;
    state.clues[i].out = !state.clues[i].out;
    return null;
  },
  show(state, action, { guesser }) {
    if (state.phase !== 'compare' || guesser) return NOT_NOW;
    state.phase = 'guess';
    return null;
  },
  guess(state, action, { guesser }) {
    const text = String(action.text ?? '').trim();
    if (state.phase !== 'guess' || !guesser) return NOT_NOW;
    if (!plain(text)) return 'Enter a word.';
    state.guess = text.slice(0, 40);
    state.outcome = plain(text) === plain(state.word) ? 'right' : 'wrong';
    state.phase = 'result';
    return null;
  },
  pass(state, action, { guesser }) {
    if (state.phase !== 'guess' || !guesser) return NOT_NOW;
    Object.assign(state, { outcome: 'pass', phase: 'result' });
    return null;
  },
  // For typing errors.
  accept(state, action, { guesser }) {
    if (state.phase !== 'result' || guesser || state.outcome !== 'wrong') return NOT_NOW;
    state.outcome = 'right';
    return null;
  },
  next(state) {
    if (state.phase !== 'result') return NOT_NOW;
    if (state.outcome === 'right') state.score += 1;
    if (state.outcome === 'wrong') {
      // A wrong guess also costs the next card, or a point at the end.
      if (state.left) state.left -= 1;
      else state.score = Math.max(0, state.score - 1);
    }
    state.guesser = state.players[(state.players.indexOf(state.guesser) + 1) % state.players.length];
    nextRound(state);
    return null;
  },
};

export function act(state, player, action) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, guesser: player === state.guesser });
}

export function viewFor(state, player) {
  const { deck, card, word, clues, ...open } = state;
  const writer = state.players.includes(player) && player !== state.guesser;
  const { phase } = state;
  const sees = writer || phase === 'result';
  let shown = [];
  if (phase === 'write') shown = clues.filter((clue) => clue.by === player);
  else if (sees) shown = clues;
  else if (phase === 'guess') shown = clues.filter((clue) => !clue.out);
  return {
    ...open,
    card: writer ? card : card.map(() => null),
    word: sees ? word : null,
    clues: shown,
    removed: clues.filter((clue) => clue.out).length,
    done: state.players.filter((id) =>
      clues.filter((clue) => clue.by === id).length >= cluesEach(state)),
  };
}

function leave(state, player) {
  const i = state.players.indexOf(player);
  const wasGuesser = state.guesser === player;
  state.players.splice(i, 1);
  state.clues = state.clues.filter((clue) => clue.by !== player);
  if (wasGuesser && state.phase !== 'over') {
    state.guesser = state.players[i % state.players.length];
    state.left += 1; // this card does not count
    nextRound(state);
  } else if (state.phase === 'write') checkDone(state);
}
// The game can go on without this player.
export function removePlayer(state, player) {
  if (state.players.includes(player)) leave(state, player);
  return true;
}
