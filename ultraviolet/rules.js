// Ultraviolet: draw a silly sentence without seeing your lines.
import { shuffle } from '../shared/random.js';
import { SENTENCES, sentence } from './sentences.js';

export const ROW = 6; // open cards per part of the sentence
export const PARTS = 4; // who, does, how, what
export const TIMER = 45; // seconds for the others after the first is done
const MAX_POINTS = 6000; // size limit of one drawing

export function newGame({ players, lang = 'en', team = true, rounds = 3, timer = TIMER, moving = false, random = Math.random }) {
  const decks = SENTENCES[lang].map((part) => shuffle(part.map((_, i) => i), random));
  const state = {
    players: [...players], lang, team, rounds, timer, moving, round: 0, decks,
    points: Object.fromEntries(players.map((id) => [id, 0])), parts: 0, asked: 0,
  };
  newRound(state, random);
  return state;
}

function newRound(state, random) {
  state.round += 1;
  state.rows = state.decks.map((deck, part) => {
    if (deck.length < ROW) deck.push(...shuffle(SENTENCES[state.lang][part].map((_, i) => i), random));
    return deck.splice(0, ROW);
  });
  Object.assign(state, {
    phase: 'draw', // draw -> guess -> show -> guess ... -> draw ... -> over
    dice: Object.fromEntries(state.players.map((id) =>
      [id, Array.from({ length: PARTS }, () => Math.floor(random() * ROW))])),
    drawings: {}, // player -> { lines, one }
    first: null, // who was done first
    deadline: null,
    queue: [], // artists still to show
    artist: null,
    guesses: {},
    gained: {},
  });
}

export function cleanDrawing(lines) {
  if (!Array.isArray(lines)) return null;
  let left = MAX_POINTS;
  const clean = [];
  for (const line of lines) {
    if (!Array.isArray(line) || left <= 0) break;
    const numbers = line.slice(0, Math.min(line.length, left)).map((n) => Math.round(Number(n)));
    if (numbers.some((n) => !Number.isFinite(n) || n < -100 || n > 1100)) return null;
    left -= numbers.length;
    clean.push(numbers.slice(0, numbers.length - (numbers.length % 2)));
  }
  return clean;
}

function startShow(state) {
  const from = Math.max(0, state.players.indexOf(state.first));
  state.queue = [...state.players.slice(from), ...state.players.slice(0, from)];
  nextArtist(state);
}

function nextArtist(state) {
  state.artist = state.queue.shift();
  state.guesses = {};
  state.gained = {};
  state.phase = 'guess';
}

function score(state) {
  const { artist } = state;
  const answer = state.dice[artist];
  const add = (id, n) => { state.gained[id] = (state.gained[id] ?? 0) + n; };
  let right = 0;
  for (const [id, guess] of Object.entries(state.guesses)) {
    const hits = guess.filter((n, i) => n === answer[i]).length;
    state.parts += hits;
    state.asked += PARTS;
    if (hits < PARTS) continue;
    right += 1;
    add(id, 1);
    add(artist, state.drawings[artist]?.one ? 2 : 1);
  }
  if (!right && artist === state.first) add(artist, -1);
  if (!state.team) for (const [id, n] of Object.entries(state.gained)) state.points[id] += n;
  state.phase = 'show';
}

const checkGuesses = (state) => {
  if (state.players.every((id) => id === state.artist || state.guesses[id])) score(state);
};
const checkDrawings = (state) => {
  if (state.players.every((id) => state.drawings[id])) startShow(state);
};

const isGuess = (guess) => Array.isArray(guess) && guess.length === PARTS && guess.every((n) => Number.isInteger(n) && n >= 0 && n < ROW);

// All moves. They return what is wrong, or null.
const ACTIONS = {
  done(state, action, { player, now }) {
    if (state.phase !== 'draw' || state.drawings[player]) return null; // too late is fine
    const lines = cleanDrawing(action.lines);
    if (!lines) return 'This drawing is broken.';
    state.drawings[player] = { lines, one: Boolean(action.one) };
    if (!state.first) {
      state.first = player;
      state.deadline = now + state.timer * 1000;
    }
    checkDrawings(state);
    return null;
  },
  skip(state, action, { now }) { // someone did not send a drawing in time
    if (state.phase !== 'draw') return null;
    if (!state.deadline || now < state.deadline + 3000) return 'Wait for the timer.';
    for (const id of state.players) state.drawings[id] ??= { lines: [], one: false };
    startShow(state);
    return null;
  },
  guess(state, { guess }, { player }) {
    if (state.phase !== 'guess' || player === state.artist) return 'Not now.';
    if (state.guesses[player]) return 'You have already guessed.';
    if (!isGuess(guess)) return 'Pick one card in each row.';
    state.guesses[player] = guess;
    checkGuesses(state);
    return null;
  },
  next(state, action, { random }) {
    if (state.phase !== 'show') return 'Not now.';
    if (state.queue.length) nextArtist(state);
    else if (state.round >= state.rounds) state.phase = 'over';
    else newRound(state, random);
    return null;
  },
};

export function act(state, player, action, random = Math.random, now = Date.now()) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, random, now });
}

export function viewFor(state, player, now = Date.now()) {
  const { decks, dice, drawings, guesses, rows, ...open } = state;
  const drawing = state.phase === 'draw';
  const shown = state.phase === 'show';
  const words = SENTENCES[state.lang];
  const say = (picks) => sentence(state.lang, picks.map((n, part) => words[part][rows[part][n]]));
  return {
    ...open,
    rows: rows.map((row, part) => row.map((i) => words[part][i].text)),
    mine: dice[player] ? { picks: dice[player], text: say(dice[player]) } : null,
    done: drawing ? Object.keys(drawings) : Object.keys(guesses),
    myGuess: guesses[player] ?? null,
    drawing: !drawing && state.artist ? drawings[state.artist] : null,
    answer: shown ? { picks: dice[state.artist], text: say(dice[state.artist]) } : null,
    guesses: shown ? Object.fromEntries(Object.entries(guesses).map(([id, g]) => [id, { picks: g, text: say(g) }])) : null,
    msLeft: drawing && state.deadline ? Math.max(0, state.deadline - now) : null,
  };
}

function leave(state, player) {
  state.players = state.players.filter((id) => id !== player);
  state.queue = state.queue.filter((id) => id !== player);
  delete state.drawings[player];
  delete state.guesses[player];
  if (state.first === player) state.first = null;
  if (state.phase === 'draw') {
    if (Object.keys(state.drawings).length) checkDrawings(state);
    else state.deadline = null;
  } else if (state.phase === 'guess') {
    if (state.artist === player) state.phase = 'show';
    else checkGuesses(state);
  }
}
// The game can go on without this player.
export function removePlayer(state, player) {
  if (state.players.includes(player)) leave(state, player);
  return true;
}
