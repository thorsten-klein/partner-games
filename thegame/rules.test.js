import test from 'node:test';
import assert from 'node:assert/strict';
import { think } from './bot.js';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

test('piles go up or down, and exactly ten back is fine', () => {
  const piles = [47, 1, 60, 100];
  const ok = (pile, card) => rules.fits(piles, pile, card);
  assert.deepEqual([ok(0, 48), ok(0, 37), ok(0, 38), ok(2, 59), ok(2, 70), ok(2, 61)], [true, true, false, true, true, false]);
});

test('a turn needs two cards, or one when the deck is empty', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  state.hands.ana = [10, 11, 12, 13, 14, 15, 16];
  rules.act(state, 'ana', { t: 'play', card: 10, pile: 0 });
  assert.match(rules.act(state, 'ana', { t: 'end' }), /at least 2/);
  rules.act(state, 'ana', { t: 'play', card: 11, pile: 0 });
  assert.equal(rules.act(state, 'ana', { t: 'end' }), null);
  assert.equal(state.hands.ana.length, 7);
  assert.equal(state.players[state.turn], 'ben');
  state.deck = [];
  state.hands.ben = [20, 30];
  rules.act(state, 'ben', { t: 'play', card: 20, pile: 0 });
  assert.equal(rules.act(state, 'ben', { t: 'end' }), null);
});

test('the game ends when someone is stuck', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [90, 90, 10, 10], hands: { ana: [91, 50, 51], ben: [52] } });
  rules.act(state, 'ana', { t: 'play', card: 91, pile: 0 });
  assert.equal(state.over, true);
});

test('others can keep a pile free, but their cards stay secret', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  assert.equal(rules.act(state, 'ben', { t: 'hint', pile: 2 }), null);
  const view = rules.viewFor(state, 'ana');
  assert.deepEqual(view.hints, { ben: 2 });
  assert.ok(!view.hands && typeof view.deck === 'number');
});

test('a player can say where a jump of 10 back is possible', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [47, 20, 60, 60], hands: { ana: [50, 65, 80], ben: [37, 70, 90] } });
  assert.ok(rules.act(state, 'ben', { t: 'jump', pile: 1 }), 'it must be true');
  for (const pile of [0, 2, 3]) assert.equal(rules.act(state, 'ben', { t: 'jump', pile }), null);
  assert.deepEqual(rules.viewFor(state, 'ana').jumps, { ben: [0, 2, 3] });
  assert.ok(!JSON.stringify(rules.viewFor(state, 'ana')).includes('37'), 'the card stays secret');
  rules.act(state, 'ana', { t: 'play', card: 50, pile: 0 });
  assert.deepEqual(state.jumps, { ben: [2, 3] }, 'the sign goes when the pile changes');
  rules.act(state, 'ana', { t: 'play', card: 80, pile: 1 });
  rules.act(state, 'ana', { t: 'end' });
  rules.act(state, 'ben', { t: 'play', card: 70, pile: 2 });
  assert.deepEqual(state.jumps, {}, 'the card is used');
});

test('a computer player says where it can jump 10 back', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [47, 20, 60, 100], hands: { ana: [50, 65, 80], ben: [37, 70, 90] } });
  for (let i = 0; i < 2; i++) rules.act(state, 'ben', think(rules.viewFor(state, 'ben'), 'ben').action);
  assert.deepEqual(state.jumps, { ben: [0, 2] });
  assert.notEqual(think(rules.viewFor(state, 'ben'), 'ben')?.action.t, 'jump', 'it says it once');
});

test('people can play it', (t) => {
  for (const n of [2, 3, 5]) {
    let left = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100);
      const players = PEOPLE.slice(0, n);
      const think = (view, id) => {
        if (view.players[view.turn] !== id) return null;
        const moves = view.hand.flatMap((card) => [0, 1, 2, 3].filter((pile) => rules.fits(view.piles, pile, card))
          .map((pile) => ({ card, pile, cost: rules.PILES[pile].up ? card - view.piles[pile] : view.piles[pile] - card })));
        moves.sort((a, b) => a.cost - b.cost);
        if (view.played >= rules.need(view) && !(moves[0]?.cost < 4)) return { t: 'end' };
        return moves[0] ? { t: 'play', card: moves[0].card, pile: moves[0].pile } : { t: 'end' };
      };
      const end = playOut({ rules, state: rules.newGame({ players, random }), ids: players, random, think, isOver: (s) => s.over });
      left += rules.cardsLeft(end);
    }
    report(t, `${n} players: ${(left / 40).toFixed(1)} cards left on average`);
  }
});
