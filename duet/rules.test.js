import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { WORDS } from '../shared/words.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const start = (seed = 1, n = 2) =>
  rules.newGame({ players: PEOPLE.slice(0, n), words: WORDS.en, random: seeded(seed) });
const find = (state, giver, type) => state.keys[giver].indexOf(type);
const guess = (state, id, i) => {
  assert.equal(rules.act(state, id, { t: 'pick', i }), null);
  return rules.act(state, id, { t: 'guess', i });
};

test('each key has 9 agents and 3 killers, 15 agents in total', () => {
  const { keys } = start();
  for (const key of keys) {
    assert.equal(key.filter((k) => k === 'a').length, 9);
    assert.equal(key.filter((k) => k === 'k').length, 3);
  }
  assert.equal(keys[0].filter((k, i) => k === 'a' || keys[1][i] === 'a').length, 15);
});

test('each side sees only its own key', () => {
  const state = start();
  assert.equal(rules.viewFor(state, 'ana').keys[1], null);
  assert.equal(rules.viewFor(state, 'ben').keys[0], null);
  assert.deepEqual(rules.viewFor(state, 'nobody').keys, [null, null]);
});

test('a right guess goes on, a wrong one ends the turn', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'clue', word: 'Xylophone', number: 2 });
  guess(state, 'ben', find(state, 0, 'a'));
  assert.equal(state.phase, 'guess');
  guess(state, 'ben', find(state, 0, 'n'));
  assert.deepEqual([state.phase, state.giver, state.turns], ['clue', 1, 8]);
});

test('a killer ends the game', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'clue', word: 'Xylophone', number: 1 });
  guess(state, 'ben', find(state, 0, 'k'));
  assert.deepEqual([state.phase, state.won], ['over', false]);
});

test('after 9 turns one wrong guess is the end', () => {
  const state = start();
  Object.assign(state, { phase: 'sudden', turns: 0 });
  guess(state, 'ana', find(state, 1, 'a'));
  assert.equal(state.phase, 'sudden');
  guess(state, 'ana', find(state, 1, 'n'));
  assert.equal(state.phase, 'over');
});

test('bad clues are refused', () => {
  const state = start();
  for (const word of ['', 'two words', state.words[0]]) {
    assert.ok(rules.act(state, 'ana', { t: 'clue', word, number: 1 }));
  }
  assert.ok(rules.act(state, 'ben', { t: 'clue', word: 'Xylophone', number: 1 }), 'not their turn');
});

test('people can play it: they get four of five clues right', (t) => {
  for (const n of [2, 5]) {
    let wins = 0;
    for (let game = 0; game < 100; game++) {
      const random = seeded(game);
      const ids = PEOPLE.slice(0, n);
      let idea = []; // the words that the clue is about, like in the head of the guesser
      const think = (view, id) => {
        const mine = view.side;
        if (view.phase === 'clue') {
          if (view.giver !== mine) return null;
          const open = view.words.map((_, i) => i).filter((i) => view.keys[mine][i] === 'a' && !view.found[i]);
          idea = open.slice(0, random() < 0.6 ? 2 : 3);
          return { t: 'clue', word: `Clue${view.turns}`, number: idea.length };
        }
        if (view.phase === 'guess' && view.giver === mine) return null;
        const can = view.words.map((_, i) => i).filter((i) => rules.canGuess(view, mine, i));
        const first = rules.sideOf(view, id).map((p) => view.picks[p]).find((i) => i !== undefined);
        if (first !== undefined) {
          if (view.picks[id] !== first) return { t: 'pick', i: first };
          return rules.missing(view, id, first).length ? null : { t: 'guess', i: first };
        }
        const next = idea.find((i) => can.includes(i));
        if (view.phase === 'guess' && next === undefined && view.guesses) return { t: 'stop' };
        const sure = next !== undefined && random() < 0.8;
        return { t: 'pick', i: sure ? next : can[Math.floor(random() * can.length)] };
      };
      const end = playOut({
        rules, ids, random, think, state: start(game, n), isOver: (s) => s.phase === 'over',
      });
      assert.equal(end.won, end.found.filter(Boolean).length === 15);
      wins += end.won;
    }
    report(t, `${n} players: ${wins} of 100 won`);
  }
});
