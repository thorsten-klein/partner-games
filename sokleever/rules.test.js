import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

import { WORDS } from '../shared/words.js';

const create = (more = {}) => rules.newGame({ players: ['ana', 'ben', 'cem'], words: WORDS.en, random: seeded(3), ...more });
const clues = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`clue${i}`, `Zzq${'abcdefgh'[i]}`]));
const writeAll = (state) => state.players.forEach((id) => assert.equal(rules.act(state, id, { t: 'clues', ...clues(state.size) }), null));

// Puts the real cards into place, like a team that knows it all.
function solve(state, wrong = 0) {
  const by = state.players.find((id) => id !== state.owner);
  for (let i = 0; i < state.size; i++) {
    if (state.locked.includes(i)) continue;
    const card = state.loose.find((c) => c.card === i);
    assert.equal(rules.act(state, by, { t: 'put', card: card.id, place: i }), null);
    while (state.places[i].turn !== 0) rules.act(state, by, { t: 'turn', place: i });
    if (i < wrong) rules.act(state, by, { t: 'turn', place: i });
  }
  assert.equal(rules.act(state, by, { t: 'check' }), null);
}

test('all write at the same time, then solve one clover after the other', () => {
  const state = create();
  rules.act(state, 'ana', { t: 'clues', ...clues(4) });
  rules.act(state, 'cem', { t: 'clues', ...clues(4) });
  assert.equal(state.phase, 'write');
  rules.act(state, 'ben', { t: 'clues', ...clues(4) });
  assert.equal(state.phase, 'build');
  assert.match(rules.act(state, state.owner, { t: 'check' }), /quiet/);
});

test('one after another: one writes, then the others solve', () => {
  const state = create({ together: false });
  const [first] = state.writers;
  assert.equal(state.writers.length, 1);
  assert.ok(rules.act(state, state.players.find((id) => id !== first), { t: 'clues', ...clues(4) }));
  rules.act(state, first, { t: 'clues', ...clues(4) });
  assert.deepEqual([state.phase, state.owner], ['build', first]);
  solve(state);
  rules.act(state, 'ana', { t: 'next' });
  assert.equal(state.phase, 'write');
  assert.notEqual(state.writers[0], first);
});

test('words from the cards are refused as clues', () => {
  const state = create();
  const [word] = state.clovers.ana.cards[0];
  assert.match(rules.act(state, 'ana', { t: 'clues', ...clues(4), clue2: word.toUpperCase() }), /too close/);
  assert.match(rules.act(state, 'ana', { t: 'clues', ...clues(4), clue2: 'two words' }), /single/);
  assert.match(rules.act(state, 'ana', { t: 'clues', ...clues(4), clue2: '' }), /every leaf/);
});

test('points: all at once is best, wrong cards get one more try', () => {
  for (const size of [4, 6, 8]) {
    const state = create({ size, extra: 2 });
    writeAll(state);
    solve(state);
    assert.deepEqual([state.phase, state.score], ['show', size + 2]);
    rules.act(state, 'ana', { t: 'next' });
    solve(state, 2);
    assert.deepEqual([state.phase, state.locked.length, state.tries], ['build', size - 2, 1]);
    solve(state);
    assert.deepEqual([state.phase, state.gained], ['show', size]);
  }
});

test('the view does not give away the solution', () => {
  const state = create();
  writeAll(state);
  const by = state.players.find((id) => id !== state.owner);
  const view = rules.viewFor(state, by);
  assert.equal(view.solution, null);
  assert.ok(!view.clovers && view.loose.length === 5 && view.loose.every((c) => Object.keys(c).join() === 'id,words'));
  assert.ok(rules.viewFor(state, state.owner).solution);
});

test('neighbor cards share an edge on every board', () => {
  for (const size of [4, 6, 8]) {
    const edges = rules.edgesOf(size);
    assert.equal(edges.length, size);
    for (let i = 0; i < size; i++) assert.equal(edges.filter((e) => e.places.includes(i)).length, 2);
  }
});

test('the game goes on when someone leaves', () => {
  const state = create();
  rules.act(state, 'ana', { t: 'clues', ...clues(4) });
  rules.act(state, 'cem', { t: 'clues', ...clues(4) });
  rules.removePlayer(state, 'ben');
  assert.equal(state.phase, 'build');
  assert.equal(state.order.length, 1);
});

test('people can play it', (t) => {
  for (const n of [2, 4, 6]) {
    const random = seeded(n);
    const players = PEOPLE.slice(0, n);
    let score = 0;
    for (let game = 0; game < 10; game++) {
      const state = rules.newGame({ players, words: WORDS.en, together: game % 2 === 0, random });
      let truth;
      const watch = { ...rules, viewFor: (s, id) => { truth = s; return rules.viewFor(s, id); } };
      const think = (view, id) => {
        if (view.phase === 'write') return view.mine && !view.mine.clues ? { t: 'clues', ...clues(4) } : null;
        if (view.phase === 'show') return { t: 'next' };
        if (id === view.owner) return null;
        const place = view.places.findIndex((c) => !c);
        if (place < 0) return { t: 'check' };
        // Good clues point to the right card most of the time.
        const right = truth.loose.find((c) => c.card === place);
        const card = random() < 0.8 && right ? right : truth.loose[0];
        return { t: 'put', card: card.id, place };
      };
      const end = playOut({ rules: watch, state, ids: players, random, think, isOver: (s) => s.phase === 'over' });
      assert.equal(Object.keys(end.scores).length, n);
      score += end.score;
    }
    report(t, `${n} players: ${(score / 10).toFixed(1)} of ${n * 6} points, without turning cards`);
  }
});

test('eight cards make a ring, and each pair of neighbors is one clue', () => {
  const edges = rules.edgesOf(8);
  assert.equal(edges.length, 8);
  const cells = Array.from({ length: 8 }, (_, i) => rules.cellOf(8, i).join());
  assert.equal(new Set(cells).size, 8);
  assert.ok(!cells.includes('1,1')); // the middle is free
  for (const { places: [a, b], side } of edges) {
    const [[r1, c1], [r2, c2]] = [rules.cellOf(8, a), rules.cellOf(8, b)];
    assert.equal(Math.abs(r1 - r2) + Math.abs(c1 - c2), 1); // next to each other
    const outer = { 0: r1 === 0 && r2 === 0, 1: c1 === 2 && c2 === 2, 2: r1 === 2 && r2 === 2, 3: c1 === 0 && c2 === 0 };
    assert.ok(outer[side]);
  }
});
