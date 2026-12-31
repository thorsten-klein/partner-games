import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const { ROBOT, suitOf, rankOf } = rules;

test('all 40 cards are dealt and the captain has rocket 4', () => {
  for (const n of [2, 3, 4, 5]) {
    const state = rules.newGame({ players: PEOPLE.slice(0, n), random: seeded(n) });
    const cards = [...Object.values(state.hands).flat(), ...(state.columns ?? []).flatMap((c) => [c.up, c.down])];
    assert.equal(new Set(cards).size, 40);
    assert.ok(state.hands[state.captain].includes('rocket-4'));
  }
});

test('rockets win, then the first suit', () => {
  const win = (...cards) => rules.winnerOf(cards.map((card, seat) => ({ seat, card })));
  assert.equal(win('blue-3', 'blue-7', 'pink-9'), 1);
  assert.equal(win('blue-3', 'rocket-1', 'blue-9'), 1);
  assert.equal(win('pink-1', 'blue-9', 'green-9'), 0);
});

test('you must follow the first suit', () => {
  assert.deepEqual(rules.playable(['blue-1', 'pink-2'], [{ card: 'blue-9' }]), ['blue-1']);
  assert.deepEqual(rules.playable(['pink-2'], [{ card: 'blue-9' }]), ['pink-2']);
});

test('the radio shows the highest, lowest or only card', () => {
  const hand = ['blue-1', 'blue-5', 'blue-9', 'pink-3', 'rocket-2'];
  assert.equal(rules.radioKind(hand, 'blue-9'), 'highest');
  assert.equal(rules.radioKind(hand, 'blue-1'), 'lowest');
  assert.equal(rules.radioKind(hand, 'pink-3'), 'only');
  assert.equal(rules.radioKind(hand, 'blue-5'), null);
  assert.equal(rules.radioKind(hand, 'rocket-2'), null);
});

// One trick with chosen cards and tasks. The first player wins with blue 9.
function trick(tasks) {
  const state = rules.newGame({ players: ['a', 'b', 'c'], random: seeded(1) });
  Object.assign(state, {
    hands: { a: ['blue-9', 'pink-1'], b: ['blue-1', 'pink-2'], c: ['blue-2', 'pink-3'] },
    turn: 'a', phase: 'play', tricks: 2,
    tasks: tasks.map((task) => ({ token: null, done: false, ...task })),
  });
  for (const [id, card] of [['a', 'blue-9'], ['b', 'blue-1'], ['c', 'blue-2']]) {
    assert.equal(rules.act(state, id, { t: 'play', card }), null);
  }
  return state.phase === 'over' ? state.reason : 'open';
}

test('tasks end the mission in the right way', () => {
  assert.equal(trick([{ card: 'blue-1', owner: 'a' }]), 'done');
  assert.equal(trick([{ card: 'blue-1', owner: 'b' }]), 'wrong');
  assert.equal(trick([{ card: 'blue-1', owner: 'a' }, { card: 'pink-1', owner: 'c' }]), 'open');
});

test('the order of tasks counts', () => {
  const later = { card: 'pink-1', owner: 'c' };
  assert.equal(trick([{ card: 'blue-1', owner: 'a', token: 1 }, { ...later, token: 2 }]), 'open');
  assert.equal(trick([{ card: 'blue-1', owner: 'a', token: 2 }, { ...later, token: 1 }]), 'order');
  assert.equal(trick([{ card: 'blue-1', owner: 'a', token: 'last' }, later]), 'order');
  assert.equal(trick([{ card: 'blue-1', owner: 'a', token: 2 }, { card: 'blue-2', owner: 'a', token: 1 }]), 'done');
});

test('hands stay secret', () => {
  const state = rules.newGame({ players: ['a', 'b'], random: seeded(1) });
  const text = JSON.stringify({ ...rules.viewFor(state, 'a'), tasks: [] });
  assert.ok(state.hands.b.every((card) => !text.includes(`"${card}"`)));
  assert.ok(state.columns.every((c) => !text.includes(`"${c.down}"`)));
});

// Takes tasks it can win, and helps the owner of a task to win.
function think(view, id) {
  if (view.phase === 'over' || rules.actorOf(view) !== id) return null;
  const seat = view.turn;
  const cards = seat === ROBOT ? view.robot.map((c) => c.up).filter(Boolean) : view.hand;
  if (view.phase === 'tasks') {
    const open = view.tasks.map((task, i) => ({ ...task, i })).filter((task) => !task.owner);
    const strength = ({ card }) => Math.max(0, ...cards.filter((c) => suitOf(c) === suitOf(card)).map(rankOf))
      + (cards.includes(card) && rankOf(card) < 5 ? -4 : 0);
    return { t: 'task', i: open.sort((a, b) => strength(b) - strength(a))[0].i };
  }
  const can = rules.playable(cards, view.trick);
  const low = [...can].sort((a, b) => (suitOf(a) === 'rocket') - (suitOf(b) === 'rocket') || rankOf(a) - rankOf(b));
  const open = view.tasks.filter((task) => !task.done);
  const mine = open.filter((task) => task.owner === seat);
  const taskCards = open.map((task) => task.card);
  const wins = (card) => rules.winnerOf([...view.trick, { seat, card }]) === seat;
  if (!view.trick.length) {
    // Lead high in the color of the own task, else something low and harmless.
    const lead = mine.flatMap((task) => can.filter((c) => suitOf(c) === suitOf(task.card)))
      .sort((a, b) => rankOf(b) - rankOf(a))[0];
    if (lead) return { t: 'play', card: lead };
    return { t: 'play', card: low.find((c) => !taskCards.includes(c)) ?? low[0] };
  }
  const inTrick = open.find((task) => view.trick.some((play) => play.card === task.card));
  if (inTrick?.owner === seat) {
    const winner = [...low].reverse().find(wins);
    if (winner) return { t: 'play', card: winner };
  }
  if (inTrick) return { t: 'play', card: low.find((c) => !wins(c)) ?? low[0] };
  const winning = rules.winnerOf(view.trick);
  const gift = open.find((task) => task.owner === winning && can.includes(task.card) && !wins(task.card));
  if (gift) return { t: 'play', card: gift.card };
  return { t: 'play', card: low.find((c) => !taskCards.includes(c)) ?? low[0] };
}

test('people can play it', (t) => {
  for (const n of [2, 3, 4, 5]) {
    const wins = [1, 2, 4].map((mission) => {
      let won = 0;
      for (let game = 0; game < 60; game++) {
        const random = seeded(game + n * 100);
        const ids = PEOPLE.slice(0, n);
        const end = playOut({
          rules, ids, random, think, state: rules.newGame({ players: ids, mission, random }),
          isOver: (s) => s.phase === 'over',
        });
        won += end.won;
      }
      return won;
    });
    report(t, `${n} players: missions 1, 2 and 4 won ${wins.join(', ')} of 60 times`);
    assert.ok(wins[0] > 15);
  }
});

test('all missions with only tasks run to the end', () => {
  rules.MISSIONS.forEach((plan, i) => {
    if (!plan.tasks || plan.ask || plan.deal || plan.move) return; // see missions.test.js
    for (const n of [2, 5]) {
      const random = seeded(i);
      const ids = PEOPLE.slice(0, n);
      playOut({
        rules, ids, random, think, state: rules.newGame({ players: ids, mission: i + 1, random }),
        isOver: (s) => s.phase === 'over',
      });
    }
  });
});
