// Computer players try all missions with a special rule. A wrong move fails the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as r from './rules.js';
import { run, share } from '../shared/bots-helper.js';
import { seeded } from '../shared/random.js';

const GAMES = Number(process.env.GAMES ?? 1);
const COUNTS = [2, 3, 5];
test('there are 50 missions', () => assert.equal(r.MISSIONS.length, 50));
r.MISSIONS.forEach((plan, i) => {
  const plain = !plan.rule && !plan.ask && !plan.deal && !plan.dead && !plan.move;
  if (plain && !process.env.GAMES) return;
  test(`mission ${i + 1}`, async (t) => {
    await run(t, 'crew', {
      counts: COUNTS, games: GAMES, create: (rules, players, random) => rules.newGame({ players, mission: i + 1, random }),
      note: (list) => `mission ${i + 1}: ${share(list, (s) => s.won)} won`,
    });
  });
});

const start = (mission, players = ['a', 'b', 'c']) => r.newGame({ players, mission, random: seeded(mission) });

// Plays one trick with these cards. Player a leads.
function trick(state, cards) {
  Object.assign(state, { phase: 'play', turn: 'a', trick: [] });
  cards.forEach((card, i) => {
    const id = state.seats[i];
    state.hands[id].push(card);
    assert.equal(r.act(state, id, { t: 'play', card }), null);
  });
  return state.phase === 'over' ? state.reason : 'open';
}
const empty = (state, tricks = 5) => Object.assign(state, { hands: { a: [], b: [], c: [] }, captain: 'a', tricks });

test('the nine, the ones and the rockets', () => {
  assert.equal(trick(empty(start(16)), ['blue-9', 'blue-1', 'blue-2']), 'nine');
  assert.equal(trick(empty(start(16)), ['blue-9', 'rocket-1', 'blue-2']), 'open');
  assert.equal(trick(empty(start(9)), ['blue-1', 'pink-3', 'pink-2']), 'done');
  assert.equal(trick(empty(start(26)), ['blue-1', 'pink-3', 'pink-2']), 'open');
  assert.equal(trick(empty(start(13)), ['rocket-1', 'rocket-2', 'pink-2']), 'rocket');
  assert.equal(trick(empty(start(44)), ['rocket-2', 'pink-3', 'pink-2']), 'rocket');
  assert.equal(trick(empty(start(44)), ['rocket-1', 'pink-3', 'pink-2']), 'open');
});

test('nobody wins two tricks more than another', () => {
  const state = empty(start(29));
  assert.equal(trick(state, ['blue-8', 'blue-1', 'blue-2']), 'open');
  assert.equal(trick(state, ['blue-7', 'blue-3', 'blue-4']), 'even');
  assert.equal(trick(empty(start(34)), ['blue-1', 'blue-8', 'blue-2']), 'captain');
});

test('the captain gives a job, and the others answer first', () => {
  const state = start(5);
  const [x, y] = state.seats.filter((id) => id !== state.captain);
  assert.equal(r.act(state, state.captain, { t: 'choose', seat: x }), 'First everybody answers.');
  for (const id of [x, y]) assert.equal(r.act(state, id, { t: 'answer', say: false }), null);
  assert.equal(r.act(state, state.captain, { t: 'choose', seat: state.captain }), 'Pick somebody else.');
  assert.equal(r.act(state, state.captain, { t: 'choose', seat: x }), null);
  assert.equal(state.jobs[x], 'sick');
  assert.equal(state.phase, 'play');
});

test('tasks stay secret until the captain decides', () => {
  assert.ok(r.viewFor(start(20), 'a').tasks.every((t) => t.card === null));
  assert.deepEqual(r.viewFor(start(24), 'a').tasks.map((t) => Boolean(t.card)), [true, false, false, false, false, false]);
});

test('arrows only care about each other', () => {
  const state = empty(start(6));
  state.tasks = [{ card: 'blue-1', token: 'a1' }, { card: 'pink-1', token: 'a2' }, { card: 'green-1', token: null }]
    .map((t) => ({ ...t, owner: 'a', done: false }));
  const copy = structuredClone(state);
  assert.equal(trick(state, ['green-9', 'green-1', 'green-2']), 'open');
  assert.equal(trick(copy, ['pink-9', 'pink-1', 'pink-2']), 'order');
});

test('mission 48 ends in the last trick', () => {
  const make = (tricks) => {
    const state = empty(start(48), tricks);
    state.tasks = [{ card: 'blue-1', token: 'last', owner: 'a', done: false }];
    return state;
  };
  assert.equal(trick(make(3), ['blue-9', 'blue-1', 'blue-2']), 'final');
  assert.equal(trick(make(1), ['blue-9', 'blue-1', 'blue-2']), 'done');
});

test('help: everybody passes one card', () => {
  const state = start(1);
  Object.assign(state, { phase: 'play' });
  assert.equal(r.act(state, state.captain, { t: 'help', to: 'left' }), null);
  const before = structuredClone(state.hands);
  const give = Object.fromEntries(state.seats.map((id) => [id, state.hands[id].find((c) => !c.startsWith('rocket'))]));
  for (const id of state.seats) assert.equal(r.act(state, id, { t: 'pass', card: give[id] }), null);
  assert.equal(state.phase, 'play');
  assert.ok(state.hands.b.includes(give.a) && !state.hands.a.includes(give.a));
  assert.equal(state.hands.a.length, before.a.length);
});

test('after the first trick of mission 12 the cards move', () => {
  const state = start(12);
  Object.assign(state, { phase: 'play', tasks: [{ card: 'x-1', token: null, owner: 'a', done: false }], turn: state.seats[0] });
  for (let i = 0; i < 3; i++) {
    const id = state.turn;
    r.act(state, id, { t: 'play', card: r.playable(state.hands[id], state.trick)[0] }, seeded(3));
  }
  assert.equal(new Set(Object.values(state.hands).flat()).size, 37);
});

test('with five players one task can move', () => {
  const state = start(25, ['a', 'b', 'c', 'd', 'e']);
  state.tasks.forEach((t) => { t.owner = 'a'; });
  state.phase = 'play';
  assert.equal(r.act(state, 'a', { t: 'give', i: 0, seat: 'b' }), null);
  assert.match(r.act(state, 'a', { t: 'give', i: 1, seat: 'b' }), /too late/);
  assert.equal(state.tasks[0].owner, 'b');
});
