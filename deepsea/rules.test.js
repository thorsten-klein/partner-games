import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../shared/random.js';
import { run, share } from '../shared/bots-helper.js';
import { LOOK } from './bot.js';
import { DECK, MISSIONS, ROBOT, act, canPass, canTake, levelOf, newGame, planOf, sonarError, viewFor, winnerOf } from './rules.js';
import { TASKS, isTrick, statusOf } from './tasks.js';

const seats = ['a', 'b', 'c'];
const ok = (s, who, a, now = 0) => assert.equal(act(s, who, a, Math.random, now), null);
const no = (s, who, a) => assert.equal(typeof act(s, who, a, Math.random, 0), 'string');
// A trick as a text: who leads, then the cards.
const trick = (lead, ...cards) => {
  const list = cards.map((card, i) => ({ seat: seats[(seats.indexOf(lead) + i) % 3], card: card.replace(/^(\D)(\d)$/, (_, s, n) => `${{ p: 'pink', b: 'blue', g: 'green', y: 'yellow', s: 'rocket' }[s]}-${n}`) }));
  const winner = winnerOf(list);
  return { winner, card: list.find((p) => p.seat === winner).card, cards: list.map((p) => p.card), lead };
};
const is = (kind, arg, tricks, ...log) => statusOf({ kind, arg, owner: 'a', guess: typeof arg === 'number' ? arg : null }, { log, tricks, seats, captain: 'b' });
const A = trick('a', 'p9', 'p2', 'p3');
const B = trick('a', 'p1', 'p8', 'p4');

test('there are 96 tasks with levels for 3, 4 and 5 players', () => {
  assert.equal(TASKS.length, 96);
  for (const t of TASKS) assert.ok(t.level.length === 3 && t.level.every((n) => n >= 1 && n <= 6), JSON.stringify(t));
});
test('every task can be read at the start and has an end', () => {
  const log = Array.from({ length: 13 }, (_, i) => trick('a', DECK[i * 3].replace('rocket', 'rocket'), DECK[i * 3 + 1], DECK[i * 3 + 2]));
  for (const t of TASKS) {
    const task = { ...t, owner: 'a', guess: 2 };
    assert.equal(statusOf(task, { log: [], tricks: 13, seats, captain: 'b' }), 'open', JSON.stringify(t));
    assert.notEqual(statusOf(task, { log, tricks: 0, seats, captain: 'b' }), 'open', JSON.stringify(t));
  }
});
test('win cards, or none of them', () => {
  assert.equal(is('win', ['pink-9'], 5, A), 'done');
  assert.equal(is('win', ['pink-4'], 5, B), 'failed');
  assert.equal(is('win', ['pink-9', 'blue-1'], 5, A), 'open');
  assert.equal(is('none', [9], 5, A), 'failed');
  assert.equal(is('none', [9], 5, B), 'open');
  assert.equal(is('none', [9], 0, B), 'done');
  assert.equal(is('lead', ['pink'], 5, B), 'failed');
});
test('special tricks', () => {
  assert.equal(is('with', [9], 3, A), 'done');
  assert.equal(is('with', [6, 6], 3, trick('a', 'p6', 'b6', 'p1')), 'done');
  assert.equal(is('with', [6, 6], 3, trick('a', 'p6', 'b5', 'p1')), 'open');
  assert.equal(is('bysub', 'pink-7', 3, trick('b', 'p7', 'p1', 's2')), 'done');
  assert.equal(is('bysub', 'pink-7', 3, trick('a', 'p7', 'p1', 'p2')), 'failed');
  assert.equal(is('final', 'green-2', 1, trick('a', 'g9', 'g2', 'g1')), 'failed');
  assert.equal(is('final', 'green-2', 0, trick('a', 'g9', 'g2', 'g1')), 'done');
  assert.ok(isTrick('below7', ['pink-1', 'blue-6', 'pink-2'], 3));
  assert.ok(!isTrick('below7', ['pink-1', 'blue-6', 'rocket-2'], 3), 'no submarines');
  assert.ok(isTrick('high', ['pink-9', 'blue-9', 'pink-8'], 3) && !isTrick('high', ['pink-9', 'blue-9', 'pink-5'], 3));
  assert.ok(isTrick('greenyellow', ['green-9', 'yellow-9', 'rocket-1'], 3) && !isTrick('greenyellow', ['pink-9', 'blue-9', 'rocket-1'], 3));
});
test('how many tricks, and which', () => {
  assert.equal(is('tricks', 1, 3, A), 'open');
  assert.equal(is('tricks', 1, 0, A, B), 'done');
  assert.equal(is('tricks', 1, 3, A, A), 'failed');
  assert.equal(is('guess', 2, 0, A, A), 'done');
  assert.equal(is('row', 2, 3, A, A), 'done');
  assert.equal(is('row', 2, 1, A, B), 'failed');
  assert.equal(is('onlyrow', 2, 3, A, B), 'failed');
  assert.equal(is('onlyrow', 2, 0, B, A, A), 'done');
  assert.equal(is('norow', 2, 3, A, A), 'failed');
  assert.equal(is('place', { first: 2 }, 3, A, A), 'done');
  assert.equal(is('place', { first: 1, only: true }, 3, A, A), 'failed');
  assert.equal(is('place', { first: 1, last: 1 }, 0, A, B, A), 'done');
  assert.equal(is('notfirst', 3, 3, B, B, A), 'failed');
  assert.equal(is('most', 'each', 1, A, A), 'done');
  assert.equal(is('fewest', 0, 1, B, trick('c', 'p9', 'p1', 'p2')), 'open');
  assert.equal(is('captain', 'fewer', 1, B, B), 'done');
  assert.equal(is('captain', 'same', 0, A, B), 'done');
});
test('how many cards', () => {
  assert.equal(is('exact', { pink: 3 }, 0, A), 'done');
  assert.equal(is('exact', { pink: 2 }, 3, A), 'failed');
  assert.equal(is('least', { pink: 3 }, 3, A), 'done');
  assert.equal(is('least', { 9: 3 }, 3, trick('b', 'p9', 'p1', 'p2'), trick('b', 'b9', 'b1', 'b2')), 'failed');
  assert.equal(is('onlysub', 1, 3, trick('a', 's2', 's1', 'p2')), 'failed');
  assert.equal(is('onlysub', 1, 0, trick('b', 'p2', 's1', 'p1')), 'failed', 'somebody else won it');
  assert.equal(is('equal', ['pink', 'yellow'], 0, trick('a', 'p2', 'y1', 'b1')), 'done');
  assert.equal(is('more', ['yellow', 'blue'], 0, trick('a', 'p2', 'y1', 'p1')), 'done');
});

test('the tasks add up to the level of the mission', () => {
  for (const n of [2, 3, 4, 5]) {
    for (let mission = 1; mission <= MISSIONS.length; mission++) {
      const s = newGame({ players: ['a', 'b', 'c', 'd', 'e'].slice(0, n), mission, random: seeded(mission * n) });
      const plan = planOf(s);
      if (plan.level) assert.equal(s.tasks.reduce((sum, t) => sum + levelOf(t, s.seats.length), 0), plan.level);
      if (plan.give && plan.give !== 'free') assert.ok(s.tasks.every((t) => t.kind !== 'captain'));
    }
  }
});
test('you can only pass if the others can take the rest', () => {
  const s = newGame({ players: seats, mission: 1, random: seeded(1) });
  s.tasks = [{ ...s.tasks[0], kind: 'win', arg: ['pink-3'] }];
  const order = [0, 1, 2].map((i) => seats[(seats.indexOf(s.captain) + i) % 3]);
  ok(s, order[0], { t: 'skip' });
  ok(s, order[1], { t: 'skip' });
  assert.ok(!canPass(s));
  no(s, order[2], { t: 'skip' });
  ok(s, order[2], { t: 'task', i: 0 });
  assert.deepEqual([s.phase, s.turn], ['play', s.captain]);
  const t = { owner: null, kind: 'captain' };
  assert.ok(!canTake(s, s.captain, t) && canTake(s, order[1], t));
});
test('the last task that the captain cannot take goes to somebody else', () => {
  const s = newGame({ players: seats, mission: 1, random: seeded(2) });
  s.tasks = [{ ...s.tasks[0], kind: 'captain', arg: 'more' }];
  const order = [0, 1, 2].map((i) => seats[(seats.indexOf(s.captain) + i) % 3]);
  ok(s, order[0], { t: 'skip' });
  ok(s, order[1], { t: 'skip' });
  no(s, order[2], { t: 'skip' });
});
test('a secret number stays secret', () => {
  const s = newGame({ players: seats, mission: 1, random: seeded(1) });
  s.tasks = [{ ...s.tasks[0], kind: 'guess', arg: 'secret' }];
  ok(s, s.captain, { t: 'task', i: 0 });
  assert.equal(s.phase, 'guess');
  ok(s, s.captain, { t: 'guess', n: 3 });
  assert.equal(viewFor(s, s.captain).tasks[0].guess, 3);
  assert.equal(viewFor(s, seats.find((id) => id !== s.captain)).tasks[0].guess, '?');
});
test('the sonar: currents, deep water, and once for each player', () => {
  const s = newGame({ players: seats, mission: 11, random: seeded(4) });
  Object.assign(s, { phase: 'play', turn: s.captain });
  const top = (id) => s.hands[id].filter((c) => !c.startsWith('rocket')).find((c, _, all) => all.every((o) => o.split('-')[0] !== c.split('-')[0] || o <= c));
  assert.equal(s.spare, 1);
  ok(s, 'a', { t: 'radio', card: top('a') });
  assert.match(s.radio.a.kind, /highest|only/);
  no(s, 'a', { t: 'radio', card: top('a') });
  no(s, 'b', { t: 'radio', card: top('b') });
  Object.assign(s, { spare: null, sonar: 'currents' });
  ok(s, 'b', { t: 'radio', card: top('b') });
  assert.equal(s.radio.b.kind, null);
  s.sonar = 'none';
  assert.ok(sonarError(s, 'c'));
});
test('the clock ends the mission', () => {
  const s = newGame({ players: seats, mission: 14, timed: true, random: seeded(4) });
  for (const id of seats) if (id !== s.captain) ok(s, id, { t: 'answer', say: false });
  ok(s, s.captain, { t: 'choose', seat: s.captain }, 1000);
  if (s.phase === 'guess') ok(s, s.captain, { t: 'guess', n: 2 }, 1000);
  assert.equal(viewFor(s, 'a', 2000).left, 209000);
  ok(s, 'a', { t: 'time' }, 5000);
  assert.equal(s.phase, 'play');
  ok(s, 'a', { t: 'time' }, 211000);
  assert.deepEqual([s.won, s.reason], [false, 'time']);
});
test('two volunteers share the tasks, and the captain can play for the robot', () => {
  const s = newGame({ players: ['a', 'b'], mission: 26, random: seeded(4) });
  const other = s.captain === 'a' ? 'b' : 'a';
  ok(s, other, { t: 'answer', say: true });
  ok(s, s.captain, { t: 'choose', seat: other });
  ok(s, s.captain, { t: 'choose', seat: ROBOT });
  while (s.phase === 'tasks') ok(s, s.turn === ROBOT ? s.captain : s.turn, { t: 'task', i: s.tasks.findIndex((t) => !t.owner) });
  assert.ok(s.tasks.every((t) => [other, ROBOT].includes(t.owner)));
});

test('the extra help knows which cards are left', async () => {
  const { extras: [rest] } = await import('./extras.js');
  const s = newGame({ players: seats, random: seeded(1) });
  assert.equal(rest.data(s).length, 40);
  s.log.push(A);
  assert.ok(!rest.data(s).includes('pink-9'));
  assert.match(rest.draw({ game: viewFor(s, 'a') }, rest.data(s)).text, /x-grid/);
});

Object.assign(LOOK, { deals: 8, tries: 5 }); // quick games
for (const [mission, counts] of [[3, [2, 3, 5]], [8, [2, 4]], [14, [3, 4]], [17, [2, 4]], [19, [3, 5]], [23, [3]], [26, [2, 5]], [27, [4]], [32, [3, 5]]]) {
  test(`computer players, mission ${mission}`, async (t) => {
    await run(t, 'deepsea', { counts, games: 3, note: (list) => `mission ${mission}: ${share(list, (s) => s.won)} won`, create: (r, players, random) => r.newGame({ players, mission, random }) });
  });
}
