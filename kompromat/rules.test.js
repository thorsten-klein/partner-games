import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { playOut, report } from '../shared/testplay.js';

const { MISSIONS } = rules;
const start = (seed = 1) => rules.newGame({ players: ['ana', 'ben'], random: seeded(seed) });
const find = (test) => MISSIONS.findIndex(test);
// Puts cards on the first mission and shows it.
function show(state, ana, ben) {
  state.decks = { ana: [], ben: [] };
  state.tries = { ana: state.row.map(() => [1]), ben: state.row.map(() => [1]) };
  Object.assign(state.tries, { ana: [ana, [1], [1], [1]], ben: [ben, [1], [1], [1]] });
  state.turn = { id: 'ana', card: null, mission: 0 };
  rules.act(state, 'ana', { t: 'stop' });
  return state;
}

test('ones count as 11 when that fits', () => {
  assert.deepEqual([[1, 10], [1, 1], [1, 10, 5], [0.5, 10, 10]].map(rules.total), [21, 12, 16, 20.5]);
});

test('the higher total wins, on a tie the one with more cards', () => {
  assert.equal(show(start(), [10, 9], [10, 8]).reveal.winner, 'ana');
  assert.equal(show(start(), [10, 9], [10, 7, 2]).reveal.winner, 'ben');
  assert.equal(show(start(), [10, 9], [9, 10]).reveal.winner, null);
});

test('over 21 gives notoriety, and the other one wins', () => {
  const state = show(start(), [10, 9, 8], [2]);
  assert.deepEqual([state.reveal.winner, state.fame.ana >= 1], ['ben', true]);
});

test('exactly 21 can give one notoriety back', () => {
  const state = start();
  state.fame.ana = 3;
  state.row[0].trap = null;
  show(state, [10, 9, 2], [2]);
  assert.equal(rules.act(state, 'ana', { t: 'calm' }), null);
  assert.equal(state.fame.ana, 2);
  assert.ok(rules.act(state, 'ana', { t: 'calm' }));
});

test('nine notoriety lose at once', () => {
  const state = start();
  state.fame.ana = 8;
  show(state, [10, 9, 8], [2]);
  assert.deepEqual([state.phase, state.winner, state.reason], ['over', 'ben', 'fame']);
});

test('documents are worth more together', () => {
  const docs = MISSIONS.map((m, i) => (m.kind === 'document' ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual([1, 2, 3].map((n) => rules.points(docs.slice(0, n), 0)), [2, 6, 12]);
});

test('hidden cards stay hidden, but a wiretap shows them', () => {
  const state = start();
  const [first, second] = [state.turn.id, state.players.find((p) => p !== state.turn.id)];
  assert.equal(rules.viewFor(state, second).turn.card, null);
  rules.act(state, first, { t: 'go', mission: 2 });
  rules.act(state, first, { t: 'draw' });
  let view = rules.viewFor(state, second);
  assert.ok(view.tries[first][2][0] !== null && view.tries[first][2][1] === null && !view.missions);
  const wire = find((m) => m.use === 'tap');
  assert.ok(rules.act(state, second, { t: 'item', card: wire, mission: 2 }), 'not owned');
  state.won[second].push(wire);
  assert.equal(rules.act(state, second, { t: 'item', card: wire, mission: 2 }), null);
  view = rules.viewFor(state, second);
  assert.ok(view.tries[first][2][1] !== null);
  assert.match(rules.act(state, second, { t: 'item', card: wire, mission: 2 }), /used up/);
});

test('over 21 you must stop', () => {
  const state = start();
  const { id } = state.turn;
  rules.act(state, id, { t: 'go', mission: 0 });
  state.tries[id][0] = [10, 9, 8];
  assert.match(rules.act(state, id, { t: 'draw' }), /over 21/);
  assert.match(rules.act(state, id, { t: 'go', mission: 1 }), /already/);
});

function simpleMove(now, id, view) {
  if (now < (id === 'ana' ? 15 : 16) - Math.max(0, view.fame[id] - 3) && view.decks[id]) return { t: 'draw' };
  return { t: 'stop' };
}

test('people can play it', (t) => {
  let fame = 0;
  let sum = 0;
  const wins = { ana: 0, ben: 0, none: 0 };
  for (let game = 0; game < 80; game++) {
    const random = seeded(game);
    // Ana stops at 15, Ben is braver. Both get careful with much notoriety.
    const think = (view, id) => {
      if (view.phase === 'reveal') return view.reveal.perfect.includes(id) && random() < 0.5 ? { t: 'calm' } : { t: 'next' };
      const item = view.won[id].find((c) => MISSIONS[c].use === 'calm' && !view.used.includes(c));
      if (item !== undefined && view.fame[id] > 6) return { t: 'item', card: item };
      if (view.turn.id !== id) return null;
      if (view.turn.mission === null) return { t: 'go', mission: view.tries[id].map((c, m) => [c.length ? 99 : (MISSIONS[view.row[m].trap]?.marks ?? 0) * view.fame[id] + random(), m]).sort((a, b) => a[0] - b[0])[0][1] };
      const now = rules.total(view.tries[id][view.turn.mission]);
      return simpleMove(now, id, view);
    };
    const end = playOut({ rules, state: rules.newGame({ players: ['ana', 'ben'], random }), ids: ['ana', 'ben'], random, think, isOver: (s) => s.phase === 'over' });
    wins[end.winner ?? 'none'] += 1;
    if (end.reason === 'fame') fame += 1;
    for (const id of end.players) sum += rules.points(end.won[id], end.fame[id]);
  }
  report(t, `careful ${wins.ana}, brave ${wins.ben}, draw ${wins.none}; ${fame} ended by notoriety; ${(sum / 160).toFixed(1)} points each`);
});
