import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';
import { story, tell } from './game.js';

// 'As Kd' -> cards
const cards = (text) => text.split(' ').map((c) => ({
  rank: '23456789TJQKA'.indexOf(c[0]) + 2,
  suit: { s: 'spade', h: 'heart', c: 'club', d: 'diamond' }[c[1]],
}));

test('poker hands have the right order', () => {
  const hands = [
    ['Ks Jh 8c 5d 2s', 'High card'], ['As Jh 8c 5d 2s', 'High card'], ['2s 2h 8c 5d 3s', 'Pair'],
    ['2s 2h 3c 3d As', 'Two pairs'], ['2s 2h 2c 5d 3s', 'Three of a kind'], ['As 2h 3c 4d 5s', 'Straight'],
    ['2s 3h 4c 5d 6s', 'Straight'], ['2s 4s 6s 8s Ts', 'Flush'], ['2s 2h 2c 3d 3s', 'Full house'],
    ['2s 2h 2c 2d 3s', 'Four of a kind'], ['As 2s 3s 4s 5s', 'Straight flush'], ['9h Th Jh Qh Kh', 'Straight flush'],
  ].map(([text, name]) => ({ hand: rules.bestHand(cards(text)), name }));
  hands.forEach(({ hand, name }, i) => {
    assert.equal(rules.handName(hand), name);
    if (i) assert.ok(rules.compareHands(hand, hands[i - 1].hand) > 0, `${name} at ${i}`);
  });
});

test('the best five of seven count', () => {
  assert.equal(rules.handName(rules.bestHand(cards('As Ah 2c 3d 4s 5h 9c'))), 'Straight');
  assert.equal(rules.handName(rules.bestHand(cards('As Ah Ac Kd Ks Kh 2c'))), 'Full house');
  assert.equal(rules.compareHands(rules.bestHand(cards('2s 3h As Ks Qs Jd 9c')), rules.bestHand(cards('4s 5h As Ks Qs Jd 9c'))), 0);
});

test('you can take a chip from another player', () => {
  const state = rules.newGame({ players: ['a', 'b', 'c'], random: seeded(1) });
  rules.act(state, 'a', { t: 'take', chip: 2 });
  rules.act(state, 'b', { t: 'take', chip: 2 });
  assert.deepEqual(state.chips, { b: 2 });
  rules.act(state, 'b', { t: 'take', chip: 2 });
  assert.deepEqual(state.chips, {});
  assert.ok(rules.act(state, 'a', { t: 'take', chip: 4 }));
  assert.ok(rules.act(state, 'a', { t: 'ready' }), 'needs all chips');
});

test('hands and coming cards stay secret', () => {
  const state = rules.newGame({ players: ['a', 'b', 'c'], random: seeded(1) });
  const view = rules.viewFor(state, 'a');
  assert.equal(view.hands.b, null);
  assert.ok(!('river' in view) && !('deck' in view));
  assert.deepEqual(view.table, []);
});

test('equal hands may stand in any order', () => {
  const state = rules.newGame({ players: ['a', 'b', 'c'], random: seeded(1) });
  Object.assign(state, {
    round: 3, river: cards('As Ks Qs Js Ts'), chips: { a: 3, b: 1, c: 2 },
    hands: { a: cards('2h 3h'), b: cards('4h 5h'), c: cards('6h 7h') },
  });
  for (const id of ['a', 'b', 'c']) rules.act(state, id, { t: 'ready' });
  assert.equal(state.result.success, true);
  assert.equal(state.vaults, 1);
});

test('two players: both can move the chip of the secret hand, and see one of its cards', () => {
  const state = rules.newGame({ players: ['a', 'b'], random: seeded(1) });
  for (const id of ['a', 'b']) {
    const [open, hidden] = rules.viewFor(state, id).hands.secret;
    assert.deepEqual([open, hidden], [state.hands.secret[0], null]);
  }
  const take = (id, chip, secret) => rules.act(state, id, { t: 'take', chip, secret });
  assert.deepEqual([take('a', 3), take('b', 2), take('a', 1, true)], [null, null, null]);
  assert.deepEqual(state.chips, { a: 3, b: 2, secret: 1 });
  take('b', 1); // b takes the chip of the secret hand
  assert.deepEqual(state.chips, { a: 3, b: 1 });
  assert.ok(rules.act(state, 'a', { t: 'ready' }), 'the secret hand needs a chip, too');
  take('b', 2, true);
  take('b', 2, true); // a second tap takes it back
  assert.deepEqual(state.chips, { a: 3, b: 1 });
  // In this challenge nobody takes chips from people. The one of the secret hand is free for both.
  take('a', 2, true);
  state.challenge = 'hold';
  assert.ok(take('a', 1) && take('a', 1, true));
  assert.equal(take('b', 2), null);
});

test('two players: the secret hand must be in the right place', () => {
  for (const [chips, success] of [[{ a: 1, secret: 2, b: 3 }, true], [{ a: 1, b: 2, secret: 3 }, false]]) {
    const state = rules.newGame({ players: ['a', 'b'], random: seeded(1) });
    Object.assign(state, { round: 3, river: cards('2s 7h 9c Jd Kd'), chips, hands: { a: cards('3h 4h'), secret: cards('2h 3c'), b: cards('Ks Kh') } });
    for (const id of ['a', 'b']) assert.equal(rules.act(state, id, { t: 'ready' }), null);
    assert.equal(state.result.success, success);
    const view = rules.viewFor(state, 'a');
    assert.deepEqual(view.hands.secret, state.hands.secret);
    assert.match(tell(story(view), ['a', 'b'].map((id) => ({ id, name: id }))).text, /Secret hand/);
  }
});

test('more players have no secret hand', () => {
  const state = rules.newGame({ players: ['a', 'b', 'c'], random: seeded(1) });
  assert.deepEqual(Object.keys(state.hands), ['a', 'b', 'c']);
  rules.act(state, 'a', { t: 'take', chip: 1, secret: true });
  assert.deepEqual(state.chips, { a: 1 });
});

function feelingFor(view, hand, kicker) {
  if (view.table.length) return [0.15, 0.5, 0.7, 0.8, 0.9, 0.93, 0.97, 1, 1][hand[0]] + kicker / 250;
  return kicker / 28 + (hand[0] ? 0.3 : 0);
}

test('people can play it: they take chips by how good their hand feels', (t) => {
  for (const n of [3, 4, 6]) {
    let wins = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100);
      const ids = PEOPLE.slice(0, n);
      const wish = {};
      const think = (view, id) => {
        if (view.phase === 'reveal') return { t: 'next' };
        const key = `${view.heist}-${view.round}-${id}`;
        if (!wish[key]) {
          const own = view.hands[id];
          const hand = rules.bestHand([...own, ...view.table]);
          const kicker = own[0].rank + own[1].rank;
          const feeling = feelingFor(view, hand, kicker);
          wish[key] = Math.min(n, Math.max(1, Math.ceil(feeling * n)));
        }
        if (!view.chips[id]) {
          // The wanted chip, or the free one next to it.
          const free = Array.from({ length: n }, (_, i) => i + 1).filter((c) => !Object.values(view.chips).includes(c));
          return { t: 'take', chip: free.sort((a, b) => Math.abs(a - wish[key]) - Math.abs(b - wish[key]))[0] };
        }
        if (ids.every((p) => view.chips[p]) && !view.ready.includes(id)) return { t: 'ready' };
        return null;
      };
      const state = rules.newGame({ players: ids, random });
      const end = playOut({ rules, ids, random, think, state, isOver: (s) => s.phase === 'over' });
      assert.ok(end.vaults === 3 || end.alarms === 3);
      wins += end.vaults === 3;
    }
    report(t, `${n} players: ${wins} of 40 won`);
  }
});
