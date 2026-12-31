import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

import { SENTENCES, sentence } from './sentences.js';

const start = (more = {}) => rules.newGame({ players: ['ana', 'ben', 'cem'], team: false, random: seeded(5), ...more });
const draw = (state, now = 0, one = false) => state.players.forEach((id) =>
  assert.equal(rules.act(state, id, { t: 'done', lines: [[1, 2, 3, 4]], one }, seeded(1), now), null));
const guess = (state, id, right = true) => rules.act(state, id, {
  t: 'guess', guess: state.dice[state.artist].map((n, i) => (right || i ? n : (n + 1) % 6)),
});

test('drawings and sentences stay secret until the lamp is on', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'done', lines: [[7, 7, 8, 8]] });
  const view = rules.viewFor(state, 'ben');
  assert.ok(!view.dice && !view.drawings && view.drawing === null && view.answer === null);
  assert.deepEqual(view.done, ['ana']);
});

test('the timer starts with the first player who is done', () => {
  const state = start({ timer: 30 });
  assert.equal(rules.viewFor(state, 'ben', 0).msLeft, null);
  rules.act(state, 'ana', { t: 'done', lines: [] }, seeded(1), 1000);
  assert.equal(rules.viewFor(state, 'ben', 11000).msLeft, 20000);
  assert.ok(rules.act(state, 'ana', { t: 'skip' }, seeded(1), 20000), 'too early');
  assert.equal(rules.act(state, 'ana', { t: 'skip' }, seeded(1), 40000), null);
  assert.equal(state.phase, 'guess');
});

test('points for guessers and artist', () => {
  for (const [one, artist] of [[false, 1], [true, 2]]) {
    const state = start();
    draw(state, 0, one);
    assert.equal(state.artist, 'ana');
    assert.ok(guess(state, 'ana'), 'the artist cannot guess');
    guess(state, 'ben');
    guess(state, 'cem', false);
    assert.deepEqual(state.points, { ana: artist, ben: 1, cem: 0 });
  }
});

test('the first to finish loses a point if nobody is right', () => {
  const state = start();
  draw(state);
  guess(state, 'ben', false);
  guess(state, 'cem', false);
  assert.equal(state.points.ana, -1);
});

test('strange drawings are refused or cut', () => {
  assert.equal(rules.cleanDrawing('x'), null);
  assert.equal(rules.cleanDrawing([[1, 'a']]), null);
  assert.equal(rules.cleanDrawing([[1, 99999]]), null);
  assert.ok(rules.cleanDrawing([Array(9000).fill(5)])[0].length <= 6000);
});

test('sentences are correct in both languages', () => {
  const pick = (lang, ...texts) => sentence(lang, texts.map((text, i) => SENTENCES[lang][i].find((p) => p.text === text)));
  assert.equal(pick('en', 'A witch', 'eats', 'angry', 'tree'), 'A witch eats an angry tree.');
  assert.equal(pick('de', 'Eine Hexe', 'isst', 'lang', 'Hut'), 'Eine Hexe isst einen langen Hut.');
  assert.equal(pick('de', 'Oma', 'küsst', 'nass', 'Auto'), 'Oma küsst ein nasses Auto.');
  for (const parts of Object.values(SENTENCES)) {
    for (const part of parts) assert.ok(part.length >= rules.ROW * 5 && new Set(part.map((p) => p.text)).size === part.length);
  }
});

test('the game goes on when someone leaves', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'done', lines: [] });
  rules.act(state, 'ben', { t: 'done', lines: [] });
  rules.removePlayer(state, 'cem');
  assert.equal(state.phase, 'guess');
  rules.removePlayer(state, state.artist);
  assert.equal(state.phase, 'show');
  assert.equal(rules.act(state, 'ben', { t: 'next' }), null);
});

test('people can play it', (t) => {
  for (const [n, team] of [[2, true], [4, false], [6, true]]) {
    const random = seeded(n);
    const players = PEOPLE.slice(0, n);
    let truth;
    const watch = { ...rules, viewFor: (s, id) => { truth = s; return rules.viewFor(s, id); } };
    const think = (view, id) => {
      if (view.phase === 'draw') return view.done.includes(id) ? null : { t: 'done', lines: [[1, 1, 9, 9]] };
      if (view.phase === 'show') return { t: 'next' };
      if (id === view.artist || view.myGuess) return null;
      return { t: 'guess', guess: truth.dice[view.artist].map((n) => (random() < 0.75 ? n : 0)) };
    };
    const end = playOut({ rules: watch, state: rules.newGame({ players, team, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
    assert.equal(end.asked, 3 * n * (n - 1) * 4);
    report(t, `${n} players: ${Math.round((100 * end.parts) / end.asked)}% of the parts right`);
  }
});
