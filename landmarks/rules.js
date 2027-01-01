// Game rules. No page code here, so this runs in tests too.

import { notYet, setDecider } from '../shared/agree.js';
import { shuffle } from '../shared/random.js';

export const START_TILES = 7;
export const MAX_WORD = 20;

export const MODES = {
  standard: { trap: 4, water: 3, treasure: 3, curse: 2, amulet: 1, exit: 1 },
  hard: { trap: 6, water: 4, treasure: 4, curse: 2, amulet: 1, exit: 1 },
};

const RADIUS = 3;
const DIRECTIONS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

// ---- Hex grid: 37 cells, keys look like "q,r" ----

export const CELLS = [];
for (let q = -RADIUS; q <= RADIUS; q++) {
  for (let r = -RADIUS; r <= RADIUS; r++) {
    if (Math.abs(q + r) <= RADIUS) CELLS.push(`${q},${r}`);
  }
}
const CELL_SET = new Set(CELLS);

export function neighbors(key) {
  const [q, r] = key.split(',').map(Number);
  return DIRECTIONS.map(([dq, dr]) => `${q + dq},${r + dr}`).filter((k) => CELL_SET.has(k));
}

export const isOpenCell = (words, key) =>
  CELL_SET.has(key) && !words[key] && neighbors(key).some((k) => words[k]);

// ---- Map cards ----

// Shortest safe way from the explored cells to a target.
// Goes back from the target to the first cell that is not explored.
function wayTo(target, from, explored) {
  const path = [];
  for (let k = target; !explored.has(k); k = from.get(k)) path.unshift(k);
  return path;
}

function safePath(map, explored, target) {
  const from = new Map([...explored].map((k) => [k, null]));
  const queue = [...explored];
  for (const key of queue) {
    for (const next of neighbors(key)) {
      if (from.has(next)) continue;
      if (next !== target && ['trap', 'curse', 'exit'].includes(map[next])) continue;
      from.set(next, key);
      if (next === target) return wayTo(target, from, explored);
      queue.push(next);
    }
  }
  return null;
}

// True if a perfect team can get every treasure and leave.
export function isSolvable(map, starts) {
  const goals = Object.keys(map).filter((k) => ['treasure', 'water'].includes(map[k]));
  const exit = Object.keys(map).find((k) => map[k] === 'exit');

  const walk = (explored, tiles, path) => {
    const seen = new Set(explored);
    for (const key of path) {
      seen.add(key);
      tiles = map[key] === 'water' ? START_TILES : tiles - 1;
      if (tiles <= 0 && map[key] !== 'exit') return null;
    }
    return { seen, tiles };
  };
  const search = (explored, tiles) => {
    const left = goals.filter((k) => !explored.has(k));
    const wanted = left.some((k) => map[k] === 'treasure') ? left : [...left, exit];
    return wanted
      .map((k) => [k, safePath(map, explored, k)])
      .filter(([, path]) => path)
      .sort((a, b) => a[1].length - b[1].length)
      .some(([k, path]) => {
        const next = walk(explored, tiles, path);
        return next && (k === exit || search(next.seen, next.tiles));
      });
  };
  return search(new Set(starts), START_TILES);
}

export function makeMap(mode, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  for (;;) {
    // Three start cells that all touch each other.
    const a = pick(CELLS);
    const b = pick(neighbors(a));
    const c = pick(neighbors(a).filter((k) => neighbors(b).includes(k)));
    const starts = [a, b, c];
    const free = shuffle(CELLS.filter((k) => !starts.includes(k)), random);
    const map = {};
    for (const [type, count] of Object.entries(MODES[mode])) {
      for (let i = 0; i < count; i++) map[free.pop()] = type;
    }
    const exitIsClose = starts.some((k) => neighbors(k).some((n) => map[n] === 'exit'));
    if (!exitIsClose && isSolvable(map, starts)) return { map, starts };
  }
}

// ---- One game ----

export function newGame({ players = [], mode, lang, guide, words, random = Math.random }) {
  const { map, starts } = makeMap(mode, random);
  const deck = shuffle(words, random);
  return {
    phase: 'clue', // clue -> place -> clue ... -> over
    mode,
    lang,
    guide,
    players: [...players],
    map,
    words: Object.fromEntries(starts.map((key, i) => [key, deck[i]])),
    starts,
    tiles: START_TILES,
    limit: START_TILES,
    found: { treasure: 0, water: 0, trap: 0, curse: 0, amulet: 0, exit: 0 },
    clue: null,
    marks: {}, // player id -> cell
    last: null, // { key, type }
    result: null, // { won, reason }
  };
}

const plain = (word) => word.toLocaleLowerCase();

// Returns an error text, or null if the clue is fine.
export function checkClue(state, word) {
  if (typeof word !== 'string' || !word) return 'Enter a word.';
  if (word.length > MAX_WORD) return `Use at most ${MAX_WORD} letters.`;
  if (!/^\p{L}[\p{L}\p{M}\p{N}'’-]*$/u.test(word)) return 'Use one single word.';
  const clash = Object.values(state.words).find((other) =>
    plain(other).includes(plain(word)) || plain(word).includes(plain(other)));
  return clash ? `“${clash}” is on the board. Do not reuse parts of it.` : null;
}

function explore(state, key) {
  const type = state.map[key] ?? 'empty';
  state.words[key] = state.clue;
  state.clue = null;
  state.marks = {};
  state.decider = null;
  state.last = { key, type };
  state.tiles -= 1;
  if (type in state.found) state.found[type] += 1;

  const end = (won, reason) => {
    state.phase = 'over';
    state.result = { won, reason };
  };
  if (type === 'trap') {
    state.tiles = Math.max(0, state.tiles - 1);
    state.limit -= 1;
  }
  if (type === 'water') state.tiles = state.limit;

  state.phase = 'clue';
  if (state.found.curse >= 2) return end(false, 'curses');
  if (type === 'exit') {
    if (state.found.curse > state.found.amulet) return end(false, 'cursed');
    if (!state.found.treasure) return end(false, 'empty-handed');
    return end(true, 'escaped');
  }
  if (state.tiles <= 0) end(false, 'thirst');
}

// Guessers who have not marked this space. Late guests count once they mark one.
export const guessers = (state) =>
  [...new Set([...(state.players ?? []), ...Object.keys(state.marks)])].filter((id) => id !== state.guide);
export const missing = (state, key) => notYet(guessers(state), state.marks, key, state.decider);

// Runs one player action. Returns an error text or null.
// All moves. They return what is wrong, or null.
const ACTIONS = {
  clue(state, action, { isGuide }) {
    if (!isGuide || state.phase !== 'clue') return 'Not now.';
    const word = typeof action.word === 'string' ? action.word.trim() : '';
    const error = checkClue(state, word);
    if (error) return error;
    state.clue = word;
    state.phase = 'place';
    return null;
  },
  undo(state, action, { isGuide }) {
    if (!isGuide || state.phase !== 'place') return 'Not now.';
    Object.assign(state, { clue: null, marks: {}, decider: null, phase: 'clue' });
    return null;
  },
  decider(state, { id }, { player }) {
    if (state.phase !== 'place') return 'Not now.';
    return setDecider(state, player, id, guessers(state));
  },
  mark(state, { key }, { player, isGuide }) {
    if (isGuide || state.phase !== 'place') return 'Not now.';
    if (!isOpenCell(state.words, key)) return 'Pick a space next to a word.';
    state.marks[player] = key;
    return null;
  },
  explore(state, { key }, { player, isGuide }) {
    if (isGuide || state.phase !== 'place') return 'Not now.';
    if (state.marks[player] !== key || !key) return 'Pick a space first.';
    if (missing(state, key).length) return state.decider ? 'Another player decides now.' : 'First all must pick the same space.';
    explore(state, key);
    return null;
  },
};

export function act(state, player, action) {
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, isGuide: player === state.guide });
}

// What one player may see. Only the guide gets the full map.
export function viewFor(state, player) {
  const { map, ...open } = state;
  const shown = {};
  const seesAll = player === state.guide || state.phase === 'over';
  for (const key of CELLS) {
    if (seesAll || state.words[key]) shown[key] = map[key] ?? 'empty';
  }
  return { ...open, map: shown };
}
