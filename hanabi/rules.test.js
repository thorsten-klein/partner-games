import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const start = (n = 2) => rules.newGame({ players: PEOPLE.slice(0, n), random: seeded(3) });

test('the deck has 50 cards', () => {
  assert.equal(start(2).deck.length, 40);
  assert.equal(start(5).deck.length, 30);
});

test('you never see your own cards', () => {
  const state = start();
  const view = rules.viewFor(state, 'ana');
  assert.ok(view.hands.ana.every((card) => !('color' in card) && !('number' in card)));
  assert.ok(view.hands.ben.every((card) => card.color && card.number));
  assert.equal(typeof view.deck, 'number');
});

test('a clue marks all cards that fit and rules out the rest', () => {
  const state = start();
  const { number } = state.hands.ben[0];
  assert.equal(rules.act(state, 'ana', { t: 'clue', to: 'ben', kind: 'number', value: number }), null);
  assert.equal(state.clues, 7);
  for (const card of state.hands.ben) {
    if (card.number === number) assert.deepEqual(card.numbers, [number]);
    else assert.ok(!card.numbers.includes(number));
  }
});

test('empty clues, clues to yourself and wrong turns are refused', () => {
  const state = start();
  const missing = [1, 2, 3, 4, 5].find((n) => !state.hands.ben.some((c) => c.number === n));
  if (missing) assert.ok(rules.act(state, 'ana', { t: 'clue', to: 'ben', kind: 'number', value: missing }));
  assert.ok(rules.act(state, 'ana', { t: 'clue', to: 'ana', kind: 'number', value: 1 }));
  assert.ok(rules.act(state, 'ben', { t: 'play', card: state.hands.ben[0].id }));
});

test('a card can always be thrown away, but there are never more than 8 tokens', () => {
  const state = start();
  const old = state.hands.ana[0].id;
  assert.equal(rules.act(state, 'ana', { t: 'discard', card: old }), null);
  assert.equal(state.clues, rules.MAX_CLUES);
  assert.equal(state.trash.length, 1);
  assert.ok(!state.hands.ana.some((card) => card.id === old));
  state.clues = 3;
  rules.act(state, 'ben', { t: 'discard', card: state.hands.ben[0].id });
  assert.equal(state.clues, 4);
});

test('the newest card is the first one', () => {
  const state = start();
  const next = state.deck.at(-1).id;
  rules.act(state, 'ana', { t: 'discard', card: state.hands.ana[2].id });
  assert.equal(state.hands.ana[0].id, next);
});

test('right cards build, wrong cards burn a fuse', () => {
  const state = start();
  Object.assign(state.hands.ana[0], { color: 'red', number: 1 });
  Object.assign(state.hands.ben[0], { color: 'red', number: 4 });
  rules.act(state, 'ana', { t: 'play', card: state.hands.ana[0].id });
  assert.equal(state.fires.red, 1);
  rules.act(state, 'ben', { t: 'play', card: state.hands.ben[0].id });
  assert.equal(state.fuses, 2);
});

test('after the last card everyone has one more turn', () => {
  const state = start(3);
  state.deck.length = 1;
  state.clues = 0;
  for (let i = 0; i < 4; i++) {
    assert.equal(state.over, false);
    const id = state.players[state.turn];
    rules.act(state, id, { t: 'discard', card: state.hands[id][0].id });
  }
  assert.equal(state.over, true);
});

// Plays what is safe, helps the others, or throws the oldest unknown card away.
function think(view, id) {
  if (view.players[view.turn] !== id) return null;
  const next = (color) => view.fires[color] + 1;
  const mine = view.hands[id];
  const sure = mine.find((c) => c.numbers.length && c.colors.every((color) => c.numbers.every((n) => n === next(color))));
  if (sure) return { t: 'play', card: sure.id };
  // A single hinted card with a number that is needed: people take that chance.
  const likely = mine.find((c) => c.hinted && c.numbers.length === 1 && view.fuses > 1
    && c.colors.filter((color) => next(color) === c.numbers[0]).length / c.colors.length > 0.55);
  if (likely) return { t: 'play', card: likely.id };
  if (view.clues) {
    for (const to of view.players.filter((p) => p !== id)) {
      for (const card of view.hands[to]) {
        if (card.number !== next(card.color)) continue;
        if (card.numbers.length > 1) return { t: 'clue', to, kind: 'number', value: card.number };
        if (card.colors.length > 1) return { t: 'clue', to, kind: 'color', value: card.color };
      }
    }
  }
  if (view.clues < rules.MAX_CLUES) return { t: 'discard', card: (mine.findLast((c) => !c.hinted) ?? mine.at(-1)).id };
  const to = view.players.find((p) => p !== id);
  return { t: 'clue', to, kind: 'number', value: view.hands[to].at(-1).number };
}

test('people can play it', (t) => {
  for (const n of [2, 3, 4, 5]) {
    let sum = 0;
    for (let game = 0; game < 40; game++) {
      const ids = PEOPLE.slice(0, n);
      const random = seeded(game + n * 100);
      const end = playOut({
        rules, ids, random, think, state: rules.newGame({ players: ids, random }), isOver: (s) => s.over,
      });
      assert.ok(end.clues >= 0 && end.clues <= 8);
      sum += rules.score(end);
    }
    report(t, `${n} players: ${(sum / 40).toFixed(1)} of 25 points on average`);
    assert.ok(sum / 40 > 10);
  }
});
