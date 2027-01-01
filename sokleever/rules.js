// So Kleever: clues for word pairs on a clover. Then the others rebuild it.
import { shuffle } from '../shared/random.js';

// Places with 4 or 6 cards: 0 1    With 8 cards, a ring: 0 1 2
//                           2 3                         7   3
//                           4 5                         6 5 4
// Each clue belongs to an outer edge and joins the outer words of two cards.
// Card words: 0 top, 1 right, 2 bottom, 3 left. The clues go around like a clock.
const RING = [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0], [1, 0]];
export const cellOf = (size, place) => (size === 8 ? RING[place] : [Math.floor(place / 2), place % 2]); // row and column

export function edgesOf(size) {
  if (size === 8) return RING.map((_, i) => ({ places: [i, (i + 1) % 8], side: Math.floor(i / 2) }));
  const middle = Array.from({ length: size / 2 - 1 }, (_, row) => row * 2);
  return [
    { places: [0, 1], side: 0 },
    ...middle.map((i) => ({ places: [i + 1, i + 3], side: 1 })),
    { places: [size - 1, size - 2], side: 2 },
    ...[...middle].reverse().map((i) => ({ places: [i + 2, i], side: 3 })),
  ];
}
const range = (n) => Array.from({ length: n }, (_, i) => i);

export function newGame({ players, words, size = 4, extra = 1, together = true, random = Math.random }) {
  const deck = shuffle(words, random);
  const card = () => deck.splice(0, 4);
  const order = shuffle(players, random);
  const clovers = Object.fromEntries(players.map((id) => {
    const cards = Array.from({ length: size + extra }, card); // the last ones are traps
    // The solution uses the cards as they are. The table starts mixed and turned.
    // `id` is a new name, because the real number tells the right place.
    const loose = shuffle(cards.map((_, i) => i), random)
      .map((card, id) => ({ id, card, turn: Math.floor(random() * 4) }));
    return [id, { cards, clues: null, loose }];
  }));
  return {
    players: [...players], size, clovers, order,
    // Together: all write first. Otherwise: one writes, the others build, then the next one.
    writers: together ? [...players] : [order[0]],
    together,
    phase: 'write', // write -> build -> show -> build or write ... -> over
    owner: null, places: new Array(size).fill(null), loose: [], tries: 0, locked: [], score: 0, gained: 0, scores: {},
  };
}

const plain = (text) => text.toLocaleLowerCase();
export const wordAt = (words, turn, side) => words[(side - turn + 4) % 4];
export const pairsOf = (cards) => edgesOf(cards.length).map(({ places, side }) => places.map((p) => cards[p][side]));

function nextClover(state) {
  const owner = state.order[0];
  if (!owner) {
    state.phase = 'over';
    return;
  }
  if (!state.clovers[owner].clues) {
    Object.assign(state, { phase: 'write', writers: [owner], owner: null });
    return;
  }
  state.order.shift();
  Object.assign(state, {
    phase: 'build', owner, places: new Array(state.size).fill(null), loose: state.clovers[owner].loose, tries: 0, locked: [], gained: 0,
  });
}

const checkWritten = (state) => {
  if (state.writers.every((id) => state.clovers[id].clues)) nextClover(state);
};

// Why a word is no good clue for these cards, or null.
export function checkWord(cards, text) {
  if (/\s/.test(text) || text.length > 24) return 'Use one single word per leaf.';
  const clue = plain(text);
  const word = cards.flat().find((w) => clue.includes(plain(w)) || (clue.length > 2 && plain(w).includes(clue)));
  return word ? `“${clue}” is too close to “${word}” on your cards.` : null;
}

const isFree = (state, place) => Number.isInteger(place) && place >= 0 && place < state.size && !state.locked.includes(place);

function endClover(state, right) {
  const all = right.length === state.size;
  state.gained = all && state.tries === 1 ? state.size + 2 : right.length;
  state.score += state.gained;
  state.scores[state.owner] = state.gained;
  state.phase = 'show';
}

// Wrong cards leave the clover. One more try.
function takeWrongOut(state) {
  for (const i of range(state.size)) {
    if (state.locked.includes(i)) continue;
    state.loose.push(state.places[i]);
    state.places[i] = null;
  }
}

// Moves of the players who build a clover. They return what is wrong, or null.
const BUILD = {
  put(state, { card: id, place }) { // a loose card goes to a place, the old one comes back
    const i = state.loose.findIndex((c) => c.id === id);
    if (i < 0 || !isFree(state, place)) return 'Pick a card and a free place.';
    const [card] = state.loose.splice(i, 1);
    if (state.places[place]) state.loose.push(state.places[place]);
    state.places[place] = card;
    return null;
  },
  swap(state, { place, with: other }) {
    if (!isFree(state, place) || !isFree(state, other)) return 'Pick two free places.';
    [state.places[place], state.places[other]] = [state.places[other], state.places[place]];
    return null;
  },
  back(state, { place }) {
    if (!isFree(state, place) || !state.places[place]) return 'Pick a card.';
    state.loose.push(state.places[place]);
    state.places[place] = null;
    return null;
  },
  turn(state, { place }) {
    if (!isFree(state, place) || !state.places[place]) return 'Pick a card.';
    state.places[place].turn = (state.places[place].turn + 1) % 4;
    return null;
  },
  check(state) {
    if (state.places.some((c) => !c)) return 'Fill all places first.';
    const right = range(state.size).filter((i) => state.places[i].card === i && state.places[i].turn === 0);
    state.tries += 1;
    state.locked = right;
    if (right.length === state.size || state.tries === 2) endClover(state, right);
    else takeWrongOut(state);
    return null;
  },
};

function writeClues(state, player, action) {
  const clover = state.clovers[player];
  if (state.phase !== 'write' || !state.writers.includes(player) || clover.clues) return 'Not now.';
  const clues = range(state.size).map((i) => String(action[`clue${i}`] ?? '').trim());
  if (clues.some((c) => !c)) return 'Write a clue on every leaf.';
  const wrong = clues.map((c) => checkWord(clover.cards.slice(0, state.size), c)).find(Boolean);
  if (wrong) return wrong;
  clover.clues = clues;
  checkWritten(state);
  return null;
}

export function act(state, player, action) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (action.t === 'clues') return writeClues(state, player, action);
  if (action.t === 'next') {
    if (state.phase !== 'show') return 'Not now.';
    nextClover(state);
    return null;
  }
  if (state.phase !== 'build') return 'Not now.';
  if (player === state.owner) return 'Stay quiet. The others build your clover.';
  return Object.hasOwn(BUILD, action.t) ? BUILD[action.t](state, action) : 'Unknown action.';
}

export function viewFor(state, player) {
  const { clovers, order, loose, places, ...open } = state;
  // The words come as they lie on the table. `turn` itself would tell the answer.
  const face = (item) => item && {
    id: item.id, words: [0, 1, 2, 3].map((side) => wordAt(clovers[state.owner].cards[item.card], item.turn, side)),
  };
  const mine = clovers[player];
  const shown = state.owner && state.phase !== 'write';
  return {
    ...open,
    left: order.length,
    mine: state.phase === 'write' && state.writers.includes(player) ? { cards: mine.cards.slice(0, state.size), clues: mine.clues } : null,
    done: state.players.filter((id) => clovers[id]?.clues),
    clues: shown ? clovers[state.owner].clues : null,
    loose: shown ? loose.map(face) : [],
    places: shown ? places.map(face) : [],
    solution: state.phase === 'show' || (state.phase === 'build' && player === state.owner)
      ? clovers[state.owner].cards.slice(0, state.size) : null,
  };
}

function leave(state, player) {
  state.players = state.players.filter((id) => id !== player);
  if (state.phase === 'write') {
    state.order = state.order.filter((id) => id !== player);
    state.writers = state.writers.filter((id) => id !== player);
    checkWritten(state);
  } else {
    // Clues that are written stay in the game.
    state.order = state.order.filter((id) => id !== player || state.clovers[id].clues);
  }
}
// The game can go on without this player.
export function removePlayer(state, player) {
  if (state.players.includes(player)) leave(state, player);
  return true;
}
