import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const start = (n = 3, extra = 2) => rules.newGame({ ghost: 'ana', players: PEOPLE.slice(0, n), pictures: 160, extra, random: seeded(4) });
const night = (state, right = () => true) => {
  state.cases.forEach((c, i) => c.step < 3 && assert.equal(rules.act(state, 'ana', { t: 'give', case: i, cards: [state.hand[0]] }), null));
  state.cases.forEach((c, i) => c.step < 3 && assert.equal(rules.act(state, c.by, {
    t: 'guess', case: i, card: right(i) ? c.answer[c.step] : state.rows[c.step].find((x) => x !== c.answer[c.step] && !c.wrong.includes(x)) ?? c.answer[c.step],
  }), null));
};

test('right guesses go on, wrong ones keep their pictures', () => {
  const state = start();
  night(state, (i) => i === 0);
  assert.deepEqual([state.phase, state.right], ['morning', [0]]);
  rules.act(state, 'ben', { t: 'next' });
  assert.deepEqual(state.cases.map((c) => [c.step, c.visions.length]), [[1, 0], [0, 1]]);
  assert.equal(state.hand.length, 7);
});

test('only the ghost knows the answers and the hand', () => {
  const state = start();
  const view = rules.viewFor(state, 'ben');
  assert.ok(view.hand === null && view.cases.every((c) => c.answer.length === 0) && !view.deck?.length);
  assert.equal(rules.viewFor(state, 'ana').cases[0].answer.length, 3);
});

test('the culprit stays secret until the end', () => {
  const state = start();
  for (let i = 0; i < 3; i++) { night(state); rules.act(state, 'ben', { t: 'next' }); }
  assert.equal(state.phase, 'final');
  assert.ok(rules.act(state, 'ana', { t: 'final', case: 1, cards: state.hand.slice(0, 2) }));
  rules.act(state, 'ana', { t: 'final', case: 1, cards: state.hand.slice(0, 3) });
  const { culprit } = rules.viewFor(state, 'ben');
  assert.ok(culprit.case === undefined && culprit.visions.length === 3);
  rules.act(state, 'ben', { t: 'vote', case: 1 });
  assert.equal(rules.viewFor(state, 'cem').votes.ben, null);
  rules.act(state, 'cem', { t: 'vote', case: 0 });
  assert.deepEqual([state.phase, state.won], ['over', false], 'half is not enough');
});

test('the night ends after seven hours', () => {
  const state = start();
  for (let i = 0; i < rules.HOURS; i++) { night(state, () => false); rules.act(state, 'ben', { t: 'next' }); }
  assert.deepEqual([state.phase, state.reason], ['over', 'time']);
});

test('a single seer has two cases', () => {
  assert.deepEqual(start(2).cases.map((c) => c.by), ['ben', 'ben']);
});

test('people can play it', (t) => {
  for (const [n, extra] of [[2, 1], [4, 2], [7, 4]]) {
    let wins = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100);
      const players = PEOPLE.slice(0, n);
      let truth;
      const watch = { ...rules, viewFor: (s, id) => { truth = s; return rules.viewFor(s, id); } };
      const think = (view, id) => {
        if (view.phase === 'morning') return { t: 'next' };
        const mine = view.cases.findIndex((c) => c.step < 3 && (id === view.ghost ? !c.given : c.by === id && c.given && c.guess === null));
        if (view.phase === 'night') {
          if (mine < 0) return null;
          if (id === view.ghost) return { t: 'give', case: mine, cards: view.hand.slice(0, 1 + Math.floor(random() * 2)) };
          // More pictures make it easier to find the card.
          const c = view.cases[mine];
          const sure = 0.4 + c.visions.length * 0.12;
          const row = view.rows[c.step].filter((n) => !c.wrong.includes(n));
          return { t: 'guess', case: mine, card: random() < sure ? truth.cases[mine].answer[c.step] : row[Math.floor(random() * row.length)] };
        }
        if (view.phase === 'final') return id === view.ghost ? { t: 'final', case: 0, cards: view.hand.slice(0, 3) } : null;
        if (id === view.ghost || view.votes[id] !== undefined) return null;
        return { t: 'vote', case: random() < 0.75 ? 0 : view.cases.length - 1 };
      };
      const state = rules.newGame({ ghost: 'ana', players, pictures: 160, extra, random });
      wins += playOut({ rules: watch, state, ids: players, random, think, isOver: (s) => s.phase === 'over' }).won;
    }
    report(t, `${n} players, ${extra} more cards: ${wins} of 40 won`);
  }
});

test('a wrong card is kept until the part is found, and cannot be picked again', () => {
  const s = start(2); // one seer with two cases
  const wrong = s.cases.map((c) => s.rows[0].find((n) => n !== c.answer[0]));
  night(s, () => false);
  rules.act(s, 'ben', { t: 'next' });
  assert.deepEqual(rules.viewFor(s, 'ana').cases.map((c) => c.wrong), wrong.map((n) => [n]));
  rules.act(s, 'ana', { t: 'give', case: 0, cards: [s.hand[0]] }, seeded(1));
  assert.equal(rules.act(s, 'ben', { t: 'guess', case: 0, card: wrong[0] }), 'This card was wrong.');
  rules.act(s, 'ben', { t: 'guess', case: 0, card: s.cases[0].answer[0] });
  rules.act(s, 'ana', { t: 'give', case: 1, cards: [s.hand[0]] }, seeded(1));
  rules.act(s, 'ben', { t: 'guess', case: 1, card: s.cases[1].answer[0] });
  rules.act(s, 'ben', { t: 'next' });
  assert.deepEqual(s.cases.map((c) => c.wrong), [[], []]);
});
