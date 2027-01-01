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

test('others can say "Please stop here!", but their cards stay secret', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  assert.equal(rules.act(state, 'ben', { t: 'stop', pile: 2 }), null);
  const view = rules.viewFor(state, 'ana');
  assert.deepEqual(view.stops, { ben: { 2: 100 } }, 'with the number of the pile');
  assert.ok(!view.hands && typeof view.deck === 'number');
});

test('a stop stays with its number until the player takes it back or plays there', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [41, 20, 60, 60], hands: { ana: [45, 65, 80], ben: [47, 70, 90] } });
  rules.act(state, 'ben', { t: 'stop', pile: 0 });
  rules.act(state, 'ben', { t: 'stop', pile: 1 });
  rules.act(state, 'ana', { t: 'play', card: 45, pile: 0 });
  assert.deepEqual(state.stops.ben, { 0: 41, 1: 20 }, 'it was given at 41');
  rules.act(state, 'ben', { t: 'stop', pile: 1 });
  assert.deepEqual(state.stops.ben, { 0: 41 }, 'taken back');
  state.turn = 1;
  assert.equal(rules.act(state, 'ben', { t: 'play', card: 47, pile: 0 }), null);
  assert.deepEqual(state.stops.ben, {});
});

test('everybody can say "I can save!" at any time', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [47, 20, 60, 60], hands: { ana: [50, 65, 80], ben: [37, 70, 90] } });
  for (const [id, pile] of [['ben', 0], ['ben', 2], ['ana', 0], ['ben', 1], ['ben', 1]]) assert.equal(rules.act(state, id, { t: 'save', pile }), null);
  assert.deepEqual(rules.viewFor(state, 'ana').saves, { ben: [0, 2], ana: [0] }, 'a second tap takes it back');
  rules.act(state, 'ana', { t: 'play', card: 50, pile: 0 });
  assert.deepEqual(state.saves, { ben: [2], ana: [] }, 'the sign goes when the pile changes');
  rules.setSave(state, false);
  assert.deepEqual(state.saves, {});
  assert.ok(rules.act(state, 'ben', { t: 'save', pile: 1 }), 'it can be turned off');
});

test('a computer player says where it can save, and takes it back', () => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  Object.assign(state, { piles: [47, 20, 60, 100], hands: { ana: [50, 65, 80], ben: [37, 70, 90] } });
  const ben = () => rules.act(state, 'ben', think(rules.viewFor(state, 'ben'), 'ben').action);
  ben(); ben();
  assert.deepEqual(state.saves, { ben: [0, 2] });
  assert.notEqual(think(rules.viewFor(state, 'ben'), 'ben')?.action.t, 'save', 'it says it once');
  state.hands.ben = [70, 90];
  ben();
  assert.deepEqual(state.saves, { ben: [2] });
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

test('fire cards: the next player must cover them', () => {
  const start = (piles, ben) => {
    const state = rules.newGame({ players: ['ana', 'ben'], fire: true, random: seeded(1) });
    Object.assign(state, { piles, hands: { ana: [33, 34, 90, 91, 92, 93, 94], ben } });
    rules.act(state, 'ana', { t: 'play', card: 90, pile: 1 });
    rules.act(state, 'ana', { t: 'play', card: 33, pile: 0 });
    return state;
  };
  // Who plays it may also cover it in the same turn.
  let state = start([30, 1, 100, 100], [2, 3, 4, 5, 6, 7, 8]);
  rules.act(state, 'ana', { t: 'play', card: 34, pile: 0 });
  rules.act(state, 'ana', { t: 'end' });
  assert.deepEqual([state.over, state.due], [false, []]);
  // The next player can cover it, and may not end the turn before.
  state = start([30, 1, 100, 100], [40, 60, 61, 62, 63, 64, 65]);
  rules.act(state, 'ana', { t: 'end' });
  assert.deepEqual([state.over, state.due], [false, [0]]);
  rules.act(state, 'ben', { t: 'play', card: 65, pile: 2 });
  rules.act(state, 'ben', { t: 'play', card: 64, pile: 2 });
  assert.match(rules.act(state, 'ben', { t: 'end' }), /Cover the fire/);
  rules.act(state, 'ben', { t: 'play', card: 40, pile: 0 });
  assert.equal(rules.act(state, 'ben', { t: 'end' }), null);
  assert.equal(state.over, false);
  // Nobody can cover it: all lose.
  state = start([30, 1, 100, 100], [2, 3, 4, 5, 6, 7, 8]);
  rules.act(state, 'ana', { t: 'end' });
  assert.deepEqual([state.over, state.burned], [true, 0]);
  // Without the option nothing burns.
  state = start([30, 1, 100, 100], [2, 3, 4, 5, 6, 7, 8]);
  rules.setFire(state, false);
  rules.act(state, 'ana', { t: 'end' });
  assert.equal(state.over, false);
});

test('computer players handle fire cards', (t) => {
  for (const fire of [false, true]) {
    let left = 0;
    let burned = 0;
    for (let game = 0; game < 40; game++) {
      const players = PEOPLE.slice(0, 3);
      const state = rules.newGame({ players, fire, random: seeded(game) });
      for (let i = 0; i < 400 && !state.over; i++) {
        const id = players[state.turn];
        assert.equal(rules.act(state, id, think(rules.viewFor(state, id), id).action), null);
      }
      assert.ok(state.over);
      left += rules.cardsLeft(state);
      burned += Number.isInteger(state.burned) ? 1 : 0;
    }
    report(t, `fire ${fire}: ${(left / 40).toFixed(1)} cards left on average, ${burned} of 40 lost by fire`);
  }
});
