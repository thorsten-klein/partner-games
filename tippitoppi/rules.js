// Tippi Toppi: play on four piles until all tasks are done.
import { shuffle } from '../shared/random.js';

export const COLORS = ['orange', 'purple', 'green', 'pink'];
export const LEVELS = [['14', 'Beginner'], ['16', 'Normal'], ['18', 'Advanced'], ['20', 'Expert'], ['22', 'Champion']];

const next = (piles, test) => piles.some((p, i) => i && test(p) && test(piles[i - 1]));
const count = (piles, test) => piles.filter(test).length;
const sum = (piles) => piles.reduce((n, p) => n + p.number, 0);
const all = (piles, test) => piles.every(test);
const differ = (list) => new Set(list).size === list.length;

// Each kind of task: its text and its test.
const KINDS = {
  sum: { text: (n) => `All piles add up to ${n}`, test: (p, n) => sum(p) === n },
  below: { text: (n) => `All piles add up to less than ${n}`, test: (p, n) => sum(p) < n },
  above: { text: (n) => `All piles add up to more than ${n}`, test: (p, n) => sum(p) > n },
  colorSum: { text: (c, n) => `All ${c} piles add up to ${n}`, test: (p, c, n) => sum(p.filter((x) => x.color === c)) === n },
  colorCount: { text: (n, c) => `Exactly ${n} ${c} piles`, test: (p, n, c) => count(p, (x) => x.color === c) === n },
  apart: {
    text: (c) => `Exactly 2 ${c} piles, not side by side`,
    test: (p, c) => count(p, (x) => x.color === c) === 2 && !next(p, (x) => x.color === c),
  },
  only: { text: (a, b) => `All piles are ${a} or ${b}`, test: (p, a, b) => all(p, (x) => x.color === a || x.color === b) },
  allColors: { text: () => 'Four different colors', test: (p) => differ(p.map((x) => x.color)) },
  allNumbers: { text: () => 'Four different numbers', test: (p) => differ(p.map((x) => x.number)) },
  even: { text: () => 'All numbers are even', test: (p) => all(p, (x) => x.number % 2 === 0) },
  odd: { text: () => 'All numbers are odd', test: (p) => all(p, (x) => x.number % 2 === 1) },
  low: { text: (n) => `All numbers are ${n} or lower`, test: (p, n) => all(p, (x) => x.number <= n) },
  high: { text: (n) => `All numbers are ${n} or higher`, test: (p, n) => all(p, (x) => x.number >= n) },
  same: { text: (n) => `Exactly ${n} piles with the same number`, test: (p, n) => p.some((a) => count(p, (x) => x.number === a.number) === n) },
  number: { text: (n, v) => `Exactly ${n} piles show a ${v}`, test: (p, n, v) => count(p, (x) => x.number === v) === n },
  rising: { text: () => 'Numbers rise from left to right', test: (p) => p.every((x, i) => !i || x.number > p[i - 1].number) },
  falling: { text: () => 'Numbers fall from left to right', test: (p) => p.every((x, i) => !i || x.number < p[i - 1].number) },
  run: {
    text: () => 'Four numbers in a row, in any order',
    test: (p) => {
      const n = p.map((x) => x.number).sort((a, b) => a - b);
      return n.every((x, i) => !i || x === n[i - 1] + 1);
    },
  },
};

export const TASKS = [
  ...[10, 13, 16, 19, 22].map((n) => ['sum', n]),
  ['below', 9], ['below', 11], ['above', 20], ['above', 22],
  ...COLORS.flatMap((c, i) => [['colorSum', c, 7], ['colorSum', c, 9 + i], ['colorCount', 3, c], ['apart', c]]),
  ...COLORS.flatMap((a, i) => COLORS.slice(i + 1).map((b) => ['only', a, b])),
  ['allColors'], ['allColors'], ['allNumbers'], ['even'], ['odd'], ['low', 3], ['low', 4], ['high', 4], ['high', 5],
  ['same', 3], ['same', 4], ...[1, 2, 3, 5, 6, 7].map((v) => ['number', 2, v]), ['rising'], ['falling'], ['run'],
];
export const taskText = ([kind, ...args]) => KINDS[kind].text(...args);
export const isDone = ([kind, ...args], piles) => KINDS[kind].test(piles, ...args);

// How far is a task? A number to compare, or null if the piles say it all.
export function progress([kind, ...args], piles) {
  if (['sum', 'below', 'above'].includes(kind)) return sum(piles);
  if (kind === 'colorSum') return sum(piles.filter((x) => x.color === args[0]));
  if (kind === 'colorCount') return count(piles, (x) => x.color === args[1]);
  if (kind === 'number') return count(piles, (x) => x.number === args[1]);
  return null;
}

export const fits = (card, top) => card.color === top.color || card.number === top.number;

export function newGame({ players, tasks = 16, random = Math.random }) {
  const cards = COLORS.flatMap((color) => [1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7].map((number) => ({ color, number })));
  const deck = shuffle(cards, random).map((card, id) => ({ id, ...card }));
  const total = players.length === 4 ? tasks - 2 : tasks;
  const state = {
    players,
    hands: Object.fromEntries(players.map((id) => [id, deck.splice(0, 4)])),
    piles: deck.splice(0, 4),
    deck,
    pool: shuffle(TASKS, random).slice(0, total),
    tasks: [],
    total,
    done: 0,
    turn: 0,
    hints: {}, // player -> { pile, good }
    last: null, // { by, pile, done: [texts] }
    over: false,
    won: false,
  };
  refill(state);
  return state;
}

// Clears tasks that are done. A new one takes the same place, so the others do not move.
// At the end a place stays null. Returns the texts.
function refill(state) {
  const texts = [];
  for (;;) {
    for (let i = 0; i < 4; i++) state.tasks[i] ??= state.pool.pop() ?? null;
    const ready = state.tasks.filter((task) => task && isDone(task, state.piles));
    if (!ready.length) break;
    texts.push(...ready.map(taskText));
    state.done += ready.length;
    state.tasks = state.tasks.map((task) => (ready.includes(task) ? null : task));
  }
  if (state.done === state.total) {
    state.over = true;
    state.won = true;
  }
  return texts;
}

const canPlay = (state, id) => state.hands[id].some((card) => state.piles.some((top) => fits(card, top)));

export function act(state, player, action) {
  if (!state.hands[player]) return 'You can join the next game.';
  if (state.over) return 'The game is over.';
  const { pile } = action;
  if (!state.piles[pile]) return 'Pick a pile.';
  if (action.t === 'hint') {
    // Allowed talk: "good for me" or "leave this one".
    const before = state.hints[player];
    if (before?.pile === pile && before.good === Boolean(action.good)) delete state.hints[player];
    else state.hints[player] = { pile, good: Boolean(action.good) };
    return null;
  }
  if (action.t !== 'play') return 'Unknown action.';
  if (state.players[state.turn] !== player) return 'It is not your turn.';
  const hand = state.hands[player];
  const card = hand.find((c) => c.id === action.card);
  if (!card) return 'Pick one of your cards.';
  if (!fits(card, state.piles[pile])) return 'The color or the number must be the same.';
  hand.splice(hand.indexOf(card), 1);
  state.piles[pile] = card;
  if (state.deck.length) hand.push(state.deck.pop());
  state.hints = {};
  state.last = { by: player, pile, done: refill(state) };
  if (state.over) return null;
  state.turn = (state.turn + 1) % state.players.length;
  if (!canPlay(state, state.players[state.turn])) state.over = true;
  return null;
}

export function viewFor(state, player) {
  const { hands, deck, pool, ...open } = state;
  return { ...open, deck: deck.length, hand: hands[player] ?? null, tasks: state.tasks.map((task) => task && taskText(task)), jobs: state.tasks };
}
