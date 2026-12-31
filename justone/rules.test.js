import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { WORDS } from '../shared/words.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

function start(n = 4) {
  const state = rules.newGame({ players: PEOPLE.slice(0, n), words: WORDS.en, random: seeded(2) });
  rules.act(state, 'ana', { t: 'pick', n: 0 });
  state.word = 'Island';
  return state;
}
const write = (state, clues) =>
  Object.entries(clues).forEach(([id, text]) => assert.equal(rules.act(state, id, { t: 'write', text }), null));

test('equal clues are removed, also with other letters', () => {
  const state = start();
  write(state, { ben: 'Béach', cem: 'beach', dia: 'Sea' });
  assert.equal(state.phase, 'compare');
  assert.deepEqual(state.clues.map((c) => c.out), [true, true, false]);
});

test('parts of the word are removed', () => {
  const state = start();
  write(state, { ben: 'Islands', cem: 'Water', dia: 'Sea' });
  assert.deepEqual(state.clues.map((c) => c.out), [true, false, false]);
});

test('the guesser never sees the word or removed clues', () => {
  const state = start();
  const secret = () => JSON.stringify(rules.viewFor(state, 'ana'));
  write(state, { ben: 'Beach', cem: 'beach' });
  assert.ok(!/Island|each/.test(secret()));
  write(state, { dia: 'Sea' });
  assert.ok(!/Island|each|Sea/.test(secret()));
  rules.act(state, 'ben', { t: 'show' });
  assert.ok(!/Island|each/.test(secret()) && secret().includes('Sea'));
});

test('three players write two clues each', () => {
  const state = start(3);
  write(state, { ben: 'Beach', cem: 'Sea' });
  assert.equal(state.phase, 'write');
  write(state, { ben: 'Palm', cem: 'Robinson' });
  assert.equal(state.phase, 'compare');
  assert.equal(state.clues.length, 4);
});

test('a right guess scores, a wrong one costs the next card', () => {
  for (const [text, score, left] of [['ISLAND', 1, 11], ['Beach', 0, 10]]) {
    const state = start();
    write(state, { ben: 'Palm', cem: 'Water', dia: 'Sea' });
    rules.act(state, 'ben', { t: 'show' });
    rules.act(state, 'ana', { t: 'guess', text });
    rules.act(state, 'ben', { t: 'next' });
    assert.deepEqual([state.score, state.left, state.guesser], [score, left, 'ben']);
  }
});

test('the others can accept a typing error', () => {
  const state = start();
  write(state, { ben: 'Palm', cem: 'Water', dia: 'Sea' });
  rules.act(state, 'ben', { t: 'show' });
  rules.act(state, 'ana', { t: 'guess', text: 'Iland' });
  assert.ok(rules.act(state, 'ana', { t: 'accept' }), 'not the guesser');
  assert.equal(rules.act(state, 'cem', { t: 'accept' }), null);
  assert.equal(state.outcome, 'right');
});

test('the game goes on when someone leaves', () => {
  const state = start(5);
  write(state, { ben: 'Palm', cem: 'Water', dia: 'Sea' });
  rules.removePlayer(state, 'eva');
  assert.equal(state.phase, 'compare');
  rules.removePlayer(state, 'ana');
  assert.deepEqual([state.phase, state.guesser, state.left], ['pick', 'ben', 12]);
});

test('people can play it', (t) => {
  for (const n of [3, 5, 7]) {
    let sum = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100);
      const ids = PEOPLE.slice(0, n);
      let word = null; // what a good guesser would find out
      const think = (view, id) => {
        const guesser = view.guesser === id;
        if (view.word) word = view.word;
        if (view.phase === 'pick') return guesser ? { t: 'pick', n: Math.floor(random() * 5) } : null;
        if (view.phase === 'write') {
          if (guesser || view.done.includes(id)) return null;
          const used = view.clues.map((c) => c.text);
          const ideas = ['Big', 'Red', 'Old', 'Loud', 'Cold', 'Round', 'Fast', 'Soft'].filter((w) => !used.includes(w));
          return { t: 'write', text: ideas[Math.floor(random() * ideas.length)] };
        }
        if (view.phase === 'compare') return guesser ? null : { t: 'show' };
        if (view.phase === 'guess') {
          if (!guesser) return null;
          if (!view.clues.length) return { t: 'pass' };
          return { t: 'guess', text: random() < 1 - 0.6 ** view.clues.length ? word : 'Wrong' };
        }
        return view.phase === 'result' ? { t: 'next' } : null;
      };
      const state = rules.newGame({ players: ids, words: WORDS.en, random });
      const end = playOut({ rules, ids, random, think, state, isOver: (s) => s.phase === 'over' });
      assert.ok(end.score >= 0 && end.score <= rules.CARDS && end.round <= rules.CARDS);
      sum += end.score;
    }
    report(t, `${n} players: ${(sum / 40).toFixed(1)} of 13 points on average`);
  }
});
