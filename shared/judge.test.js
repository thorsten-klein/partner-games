import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './judge.js';
import { seeded } from './random.js';
import { PEOPLE, playOut, report } from './testplay.js';
import { CARDS } from '../darkcards/cards.js';
import { extras, story, tell } from '../darkcards/game.js';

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

test('two players: Mr. Random adds 3 answers, and nobody knows which', () => {
  const state = start({ players: ['ana', 'ben'] });
  const own = state.hands.ben.slice(0, state.prompt.pick);
  hand(state, 'ben');
  assert.deepEqual([state.phase, state.entries.length], ['judge', 4]);
  const view = rules.viewFor(state, 'ana');
  assert.ok(view.entries.every((e) => !e.by && e.cards.length === state.prompt.pick));
  const all = state.entries.flatMap((e) => e.cards);
  assert.equal(new Set([...all, ...Object.values(state.hands).flat(), ...state.deck]).size, CARDS.en.answers.length, 'each answer is there once');
  // He gets the point like all others.
  rules.act(state, 'ana', { t: 'win', i: state.entries.findIndex((e) => e.by === 'random') });
  assert.deepEqual(state.points, { ana: 0, ben: 0, random: 1 });
  const players = ['ana', 'ben'].map((id) => ({ id, name: id }));
  const shown = rules.viewFor(state, 'ana');
  assert.match(tell(story(shown), players).text, /Mr\. Random \+1/);
  assert.match(extras[0].draw({ players, game: shown }).text, /Mr\. Random/);
  rules.act(state, 'ben', { t: 'next' });
  assert.equal(state.judge, 'ben');
  hand(state, 'ana');
  rules.act(state, 'ben', { t: 'win', i: state.entries.findIndex((e) => e.by === 'ana') });
  assert.deepEqual(state.points, { ana: 1, ben: 0, random: 1 });
  assert.ok(own.every((c) => !state.hands.ben.includes(c)));
});

test('two players: Mr. Random needs twice as many points', () => {
  for (const [by, most] of [['random', 10], ['player', 5]]) {
    const state = start({ players: ['ana', 'ben'] });
    while (state.phase !== 'over') {
      const player = state.players.find((id) => id !== state.judge);
      hand(state, player);
      rules.act(state, state.judge, { t: 'win', i: state.entries.findIndex((e) => (e.by === 'random') === (by === 'random')) });
      rules.act(state, player, { t: 'next' }, seeded(state.round));
    }
    assert.equal(Math.max(...Object.values(state.points)), most);
  }
});

test('a game of three ends when someone leaves', () => {
  const state = start();
  assert.ok(!('random' in state.points));
  assert.equal(rules.removePlayer(state, 'dia', []), true); // only watched
  assert.equal(rules.removePlayer(state, 'ben', []), false);
});

test('there are enough different cards', () => {
  for (const { answers, prompts } of Object.values(CARDS)) {
    assert.equal(new Set(answers).size, answers.length);
    assert.ok(answers.length >= 8 * 10 && prompts.every((p) => p.pick >= 1 && p.pick <= 2));
  }
});

test('people can play it', (t) => {
  for (const n of [2, 3, 5, 8]) {
    const random = seeded(n);
    const players = [...PEOPLE, 'hana'].slice(0, n);
    const think = (view, id) => {
      if (view.phase === 'show') return { t: 'next' };
      if (view.phase === 'judge') return id === view.judge ? { t: 'win', i: Math.floor(random() * view.entries.length) } : null;
      if (id === view.judge || view.mine) return null;
      return { t: 'hand', cards: view.hand.slice(0, view.prompt.pick) };
    };
    const end = playOut({ rules, state: rules.newGame({ players, ...CARDS.de, size: 10, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
    assert.ok(Object.entries(end.points).some(([id, n]) => n === rules.goalOf(end, id)));
    report(t, `${n} players: ${end.round} rounds`);
  }
});
