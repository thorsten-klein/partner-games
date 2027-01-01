import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, report } from '../shared/testplay.js';

function started(hands, extra = {}) {
  const state = rules.newGame({ players: Object.keys(hands), random: seeded(1) });
  return Object.assign(state, { hands, phase: 'play', level: 4 }, extra);
}

test('a level starts when all are ready', () => {
  const state = rules.newGame({ players: ['a', 'b'], random: seeded(1) });
  assert.equal(rules.act(state, 'a', { t: 'ready' }), null);
  assert.ok(rules.act(state, 'a', { t: 'play' }));
  rules.act(state, 'b', { t: 'ready' });
  assert.equal(state.phase, 'play');
});

test('a card that comes too early costs one life and all lower cards', () => {
  const state = started({ a: [30, 90], b: [10, 20, 40] });
  rules.act(state, 'a', { t: 'play' });
  assert.equal(state.lives, 1);
  assert.deepEqual(state.hands, { a: [90], b: [40] });
  assert.deepEqual(state.news.cards.map((c) => c.card), [10, 20]);
});

test('the last life ends the game', () => {
  const state = started({ a: [30], b: [10] }, { lives: 1 });
  rules.act(state, 'a', { t: 'play' });
  assert.equal(state.phase, 'over');
  assert.equal(state.won, false);
});

test('a star needs all players and takes the lowest cards', () => {
  const state = started({ a: [30, 90], b: [10, 20] });
  rules.act(state, 'a', { t: 'star' });
  assert.equal(state.stars, 1);
  rules.act(state, 'b', { t: 'star' });
  assert.deepEqual([state.stars, state.hands.a, state.hands.b], [0, [90], [20]]);
});

test('levels give rewards', () => {
  const state = started({ a: [5], b: [] }, { level: 3 });
  rules.act(state, 'a', { t: 'play' });
  assert.deepEqual([state.level, state.lives, state.hands.a.length], [4, 3, 4]);
});

test('players see only their own cards', () => {
  const state = started({ a: [30], b: [10] });
  const text = JSON.stringify(rules.viewFor(state, 'a'));
  assert.ok(!text.includes('10') && text.includes('30'));
});

test('when all are ready, the host counts down and then all start together', () => {
  const state = rules.newGame({ players: ['a', 'b'], count: 3000, random: seeded(1) });
  rules.act(state, 'a', { t: 'ready' }, seeded(1), 1000);
  rules.act(state, 'b', { t: 'ready' }, seeded(1), 1000);
  assert.equal(rules.viewFor(state, 'a', 2000).left, 2000);
  assert.ok(rules.act(state, 'a', { t: 'play' }, seeded(1), 2000), 'nobody can play too early');
  rules.act(state, 'a', { t: 'time' }, seeded(1), 3900);
  assert.equal(state.phase, 'count', 'a fast clock does not help');
  rules.act(state, 'a', { t: 'time' }, seeded(1), 4000);
  assert.equal(state.phase, 'play');
  assert.equal(rules.viewFor(state, 'a', 4000).left, null);
});

test('the history shows who played what, in this level and the one before', () => {
  const state = started({ a: [30], b: [10, 40] });
  rules.act(state, 'a', { t: 'play' });
  for (const id of ['a', 'b']) rules.act(state, id, { t: 'ready' });
  rules.act(state, 'b', { t: 'play' });
  const [before, now] = rules.viewFor(state, 'a').log;
  assert.deepEqual(before.moves.map((m) => [m.type, m.by, m.card]), [['miss', 'a', 30], ['play', 'b', 40]]);
  assert.deepEqual(before.moves[0].cards, [{ player: 'b', card: 10 }]);
  assert.deepEqual(now, { level: 5, moves: [] });
});

test('the history keeps cards that lie face down secret', () => {
  const state = started({ a: [37], b: [41, 83] }, { blind: true });
  rules.act(state, 'a', { t: 'play' });
  const view = rules.viewFor(state, 'b');
  assert.deepEqual(view.log.at(-1).moves.map((m) => [m.by, m.card]), [['a', null]]);
  assert.ok(!JSON.stringify(view).includes('37'));
});

test('people can play it: they wait longer for higher cards', (t) => {
  for (const n of [2, 3, 4]) {
    const ids = PEOPLE.slice(0, n);
    let wins = 0;
    let levels = 0;
    for (let game = 0; game < 60; game++) {
      const random = seeded(game + n * 1000);
      let state = rules.newGame({ players: ids, random });
      while (state.phase !== 'over') {
        if (state.phase === 'ready') {
          ids.forEach((id) => rules.act(state, id, { t: 'ready' }));
          continue;
        }
        // Each person waits in their head. The clock is not perfect.
        const waits = ids.map((id) => {
          const { hand, pile } = rules.viewFor(state, id);
          return { id, wait: hand.length ? (hand[0] - (pile.at(-1) ?? 0)) * (0.8 + random() * 0.4) : Infinity };
        }).sort((a, b) => a.wait - b.wait);
        assert.equal(rules.act(state, waits[0].id, { t: 'play' }, random), null);
        state = JSON.parse(JSON.stringify(state));
      }
      wins += state.won;
      levels += state.level;
    }
    report(t, `${n} players: ${wins} of 60 won, level ${(levels / 60).toFixed(1)} on average`);
    assert.ok(levels / 60 > 2);
  }
});
