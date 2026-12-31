import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './judge.js';
import { seeded } from './random.js';
import { PEOPLE, playOut, report } from './testplay.js';
import { CARDS } from '../darkcards/cards.js';
import { CAPTIONS } from '../memes/captions.js';

const start = (more) => rules.newGame({ players: ['ana', 'ben', 'cem'], ...CARDS.en, random: seeded(2), ...more });
const hand = (state, id) => rules.act(state, id, { t: 'hand', cards: state.hands[id].slice(0, state.prompt.pick) }, seeded(1));

test('nobody knows who played what until the judge has picked', () => {
  const state = start();
  assert.ok(hand(state, 'ana'), 'the judge does not play');
  hand(state, 'ben');
  assert.deepEqual(rules.viewFor(state, 'ana').entries, []);
  hand(state, 'cem');
  const view = rules.viewFor(state, 'ana');
  assert.equal(view.phase, 'judge');
  assert.ok(view.entries.every((e) => !e.by) && !view.hands);
  assert.ok(rules.act(state, 'ben', { t: 'win', i: 0 }));
  rules.act(state, 'ana', { t: 'win', i: 1 });
  assert.equal(state.points[state.entries[1].by], 1);
  rules.act(state, 'ana', { t: 'next' });
  assert.equal(state.judge, 'ben');
  assert.ok(Object.values(state.hands).every((h) => h.length === 7));
});

test('a hand can be swapped once', () => {
  const state = start();
  const before = [...state.hands.ben];
  assert.equal(rules.act(state, 'ben', { t: 'swap' }), null);
  assert.ok(state.hands.ben.length === 7 && !state.hands.ben.some((c) => before.includes(c)));
  assert.ok(rules.act(state, 'ben', { t: 'swap' }));
});

test('if the judge leaves, the cards go back and the next one judges', () => {
  const state = rules.newGame({ players: PEOPLE.slice(0, 4), ...CARDS.en, random: seeded(2) });
  hand(state, 'ben');
  rules.removePlayer(state, 'ana', [], seeded(1));
  assert.deepEqual([state.judge, state.phase, state.entries.length, state.hands.ben.length], ['ben', 'play', 0, 7]);
});

test('if the last missing player leaves, the round goes on', () => {
  const state = rules.newGame({ players: PEOPLE.slice(0, 4), ...CARDS.en, random: seeded(2) });
  hand(state, 'ben');
  hand(state, 'cem');
  rules.removePlayer(state, 'dia', [], seeded(1));
  assert.equal(state.phase, 'judge');
});

test('there are enough different cards', () => {
  for (const { answers, prompts } of Object.values(CARDS)) {
    assert.equal(new Set(answers).size, answers.length);
    assert.ok(answers.length >= 8 * 10 && prompts.every((p) => p.pick >= 1 && p.pick <= 2));
  }
  for (const list of Object.values(CAPTIONS)) assert.ok(new Set(list).size === list.length && list.length > 63);
});

test('people can play it', (t) => {
  for (const n of [3, 5, 8]) {
    const random = seeded(n);
    const players = [...PEOPLE, 'hana'].slice(0, n);
    const think = (view, id) => {
      if (view.phase === 'show') return { t: 'next' };
      if (view.phase === 'judge') return id === view.judge ? { t: 'win', i: Math.floor(random() * view.entries.length) } : null;
      if (id === view.judge || view.mine) return null;
      return { t: 'hand', cards: view.hand.slice(0, view.prompt.pick) };
    };
    const end = playOut({ rules, state: rules.newGame({ players, ...CARDS.de, size: 10, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
    assert.equal(Math.max(...Object.values(end.points)), 5);
    report(t, `${n} players: ${end.round} rounds`);
  }
});
