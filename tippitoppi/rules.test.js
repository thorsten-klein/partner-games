import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { taskCards } from './game.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const p = (text) => text.split(' ').map((c) => ({ color: { o: 'orange', p: 'purple', g: 'green', k: 'pink' }[c[0]], number: Number(c[1]) }));
const ALL = rules.COLORS.flatMap((color) => [1, 2, 3, 4, 5, 6, 7].map((number) => ({ color, number })));
const done = (task, piles) => rules.isDone(task, p(piles));

test('tasks are taken word for word', () => {
  assert.ok(done(['colorCount', 3, 'green'], 'g1 g2 g3 o1') && !done(['colorCount', 3, 'green'], 'g1 g2 g3 g4'));
  assert.ok(done(['colorSum', 'green', 7], 'g7 o1 o1 p3') && done(['colorSum', 'green', 7], 'g3 g4 o1 p3'));
  assert.ok(done(['apart', 'orange'], 'o1 g1 o2 p1') && !done(['apart', 'orange'], 'o1 o1 g2 p1'));
  assert.ok(done(['only', 'green', 'pink'], 'g1 g1 g2 g3') && !done(['only', 'green', 'pink'], 'g1 k1 k2 o3'));
  assert.ok(done(['run'], 'g4 o2 p3 k5') && !done(['run'], 'g4 o4 p3 k5'));
  assert.ok(done(['rising'], 'g1 g2 g5 g7') && !done(['rising'], 'g1 g2 g2 g7'));
});

test('every task can be solved', () => {
  const cards = rules.COLORS.flatMap((color) => [1, 2, 3, 4, 5, 6, 7].map((number) => ({ color, number })));
  const random = seeded(4);
  const open = new Set(rules.TASKS);
  for (let i = 0; i < 200000 && open.size; i++) {
    const piles = Array.from({ length: 4 }, () => cards[Math.floor(random() * cards.length)]);
    for (const task of open) if (rules.isDone(task, piles)) open.delete(task);
  }
  assert.deepEqual([...open], []);
});

test('a card needs the same color or number', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(2) });
  state.piles = p('o1 o2 o3 o4');
  state.hands.ana[0] = { id: 99, color: 'green', number: 1 };
  assert.ok(rules.act(state, 'ana', { t: 'play', card: 99, pile: 1 }));
  assert.equal(rules.act(state, 'ana', { t: 'play', card: 99, pile: 0 }), null);
  assert.equal(state.hands.ana.length, 4);
});

test('nobody sees the cards of others', () => {
  const view = rules.viewFor(rules.newGame({ players: ['ana', 'ben'], random: seeded(2) }), 'ana');
  assert.ok(!view.hands && !view.pool && typeof view.deck === 'number');
});

test('people can play it', (t) => {
  for (const [n, tasks] of [[2, 14], [2, 18], [4, 14]]) {
    let wins = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100 + tasks);
      const players = PEOPLE.slice(0, n);
      let current;
      const think = (view, id) => {
        if (view.players[view.turn] !== id) return null;
        const open = current.tasks.filter(Boolean); // same as the texts on the screen
        const moves = view.hand.flatMap((card) => view.piles.flatMap((top, pile) => {
          if (!rules.fits(card, top)) return [];
          const next = view.piles.map((x, i) => (i === pile ? card : x));
          const now = open.filter((task) => rules.isDone(task, next)).length;
          // Tasks that the next player could finish with one card.
          const near = open.filter((task) => next.some((_, i) => ALL.some((c) =>
            rules.fits(c, next[i]) && rules.isDone(task, next.map((x, k) => (k === i ? c : x)))))).length;
          return [{ t: 'play', card: card.id, pile, n: now * 2 + near + random() / 10 }];
        }));
        const { n: _, ...move } = moves.sort((a, b) => b.n - a.n)[0];
        return move;
      };
      const watch = { ...rules, viewFor: (s, id) => { current = s; return rules.viewFor(s, id); } };
      const end = playOut({ rules: watch, state: rules.newGame({ players, tasks, random }), ids: players, random, think, isOver: (s) => s.over });
      wins += end.won;
    }
    report(t, `${n} players, ${tasks} tasks: ${wins} of 40 won`);
  }
});
test('a task shows how far it is', () => {
  const piles = [['orange', 3], ['orange', 5], ['pink', 1], ['green', 1]].map(([color, number]) => ({ color, number }));
  assert.equal(rules.progress(['sum', 16], piles), 10);
  assert.equal(rules.progress(['colorSum', 'orange', 7], piles), 8);
  assert.equal(rules.progress(['colorCount', 3, 'orange'], piles), 2);
  assert.equal(rules.progress(['number', 2, 1], piles), 2);
  assert.equal(rules.progress(['rising'], piles), null);
});

test('the small cards of a task really solve it', () => {
  const open = ['sum', 'below', 'above', 'colorSum', 'low', 'high', 'same']; // these show no full example
  for (const task of rules.TASKS) {
    const shown = [...taskCards(task), null, null].slice(0, 4);
    const cards = shown.map((card, i) => ({ color: rules.COLORS.includes(card) ? card : `any ${i}`, number: Number(card) || -i }));
    if (!open.includes(task[0])) assert.ok(cards.length === 4 && rules.isDone(task, cards), rules.taskText(task));
  }
  assert.deepEqual(taskCards(['same', 3]), ['=', '=', '=']);
});

test('a new task takes the place of the old one', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(4) });
  const stay = [['sum', 28], ['below', 3], ['above', 27]]; // not possible here
  state.piles = p('o1 g2 k3 p4');
  state.tasks = [stay[0], ['colorCount', 2, 'green'], stay[1], stay[2]];
  state.pool = [['sum', 27]];
  state.hands.ana = [{ id: 99, color: 'green', number: 3 }];
  state.turn = 0;
  assert.equal(rules.act(state, 'ana', { t: 'play', card: 99, pile: 2 }), null);
  assert.deepEqual(state.tasks, [stay[0], ['sum', 27], stay[1], stay[2]]);

  // No task is left: the place stays free.
  state.tasks[1] = ['colorCount', 3, 'green'];
  state.over = false;
  state.turn = 1;
  state.hands.ben = [{ id: 98, color: 'green', number: 1 }];
  assert.equal(rules.act(state, 'ben', { t: 'play', card: 98, pile: 0 }), null);
  assert.deepEqual(state.tasks, [stay[0], null, stay[1], stay[2]]);
  assert.equal(rules.viewFor(state, 'ana').tasks[1], null);
});
