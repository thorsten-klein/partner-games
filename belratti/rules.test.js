import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { PAINTINGS } from './paintings.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

const start = (n = 3) => rules.newGame({ players: PEOPLE.slice(0, n), pictures: PAINTINGS, random: seeded(1) });
// With three players, Ana and Ben are directors and Cem paints.
function toJudge(state, count = 3) {
  rules.act(state, 'ana', { t: 'ask', count });
  for (let i = 0; i < count; i++) assert.equal(rules.act(state, 'cem', { t: 'place', card: state.hands.cem[0], theme: i % 2 }), null);
  assert.equal(rules.act(state, 'cem', { t: 'give' }, seeded(2)), null);
}
const perfect = (state) => {
  state.table.forEach((p, i) => rules.act(state, 'ben', { t: 'assign', i, to: p.theme }));
  return rules.act(state, 'ben', { t: 'decide' });
};

test('there are 192 paintings, and roles as in the manual', () => {
  assert.equal(PAINTINGS, 192);
  assert.deepEqual([3, 4, 5, 6, 7].map((n) => Object.values(rules.viewFor(start(n), 'ana').roles).filter((r) => r === 'director').length), [2, 2, 3, 3, 4]);
  assert.deepEqual([3, 4, 5, 6, 7].map(rules.handSize), [18, 9, 9, 6, 6]);
});

test('four fakes are mixed in, and nobody can see which', () => {
  const state = start();
  toJudge(state);
  const view = rules.viewFor(state, 'ana');
  assert.equal(view.table.length, 7);
  assert.ok(view.table.every((p) => p.by === undefined && p.mine === undefined) && !view.deck && !view.hands);
  assert.match(rules.act(state, 'cem', { t: 'assign', i: 0, to: 1 }), /No hints/);
  assert.match(rules.act(state, 'ana', { t: 'decide' }), /exactly 3/);
});

test('a perfect round gives all points and brings back the joker with this number', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'joker', name: 'themes', which: [0] });
  assert.deepEqual(state.used, ['themes']);
  toJudge(state);
  assert.equal(perfect(state), null);
  assert.deepEqual([state.team, state.belratti, state.used], [3, 0, []]);
});

test('wrong themes give nothing, fakes count for Belratti', () => {
  const state = start();
  toJudge(state);
  const real = state.table.findIndex((p) => p.by);
  const fakes = state.table.map((p, i) => (p.by ? -1 : i)).filter((i) => i >= 0);
  rules.act(state, 'ana', { t: 'assign', i: real, to: 1 - state.table[real].theme });
  for (const i of fakes.slice(0, 2)) rules.act(state, 'ana', { t: 'assign', i, to: 0 });
  rules.act(state, 'ana', { t: 'decide' });
  assert.deepEqual([state.team, state.belratti], [0, 2]);
  rules.act(state, 'cem', { t: 'next' });
  assert.equal(rules.roleOf(state, 'ana'), 'painter', 'the roles move on');
});

test('all jokers work', () => {
  const state = start();
  rules.act(state, 'ana', { t: 'ask', count: 4 });
  assert.match(rules.act(state, 'ana', { t: 'joker', name: 'fewer' }), /painters/);
  assert.equal(rules.act(state, 'cem', { t: 'joker', name: 'fewer' }), null);
  assert.equal(rules.act(state, 'cem', { t: 'joker', name: 'count', by: -1 }), null);
  assert.equal(rules.act(state, 'cem', { t: 'joker', name: 'hand' }), null);
  assert.match(rules.act(state, 'cem', { t: 'place', card: state.hands.cem[0], theme: 0 }), /swap/);
  const old = state.hands.cem.slice(0, 2);
  assert.equal(rules.act(state, 'cem', { t: 'swap', cards: old }), null);
  assert.ok(state.hands.cem.length === 18 && !state.hands.cem.includes(old[0]));
  for (let i = 0; i < 3; i++) rules.act(state, 'cem', { t: 'place', card: state.hands.cem[0], theme: 0 });
  rules.act(state, 'cem', { t: 'give' });
  assert.equal(state.table.length, 6);
  assert.equal(rules.act(state, 'ben', { t: 'joker', name: 'query', i: 0 }), null);
  assert.equal(rules.viewFor(state, 'ana').table[0].answer, state.table[0].by !== null);
  assert.match(rules.act(state, 'ben', { t: 'joker', name: 'query', i: 1 }), /used up/);
});

test('someone can leave, and nobody loses cards', () => {
  const state = start(5);
  rules.act(state, 'ana', { t: 'ask', count: 3 });
  rules.act(state, 'dia', { t: 'place', card: state.hands.dia[0], theme: 0 });
  assert.equal(rules.removePlayer(state, 'eva', [], seeded(1)), true);
  assert.equal(state.phase, 'ask');
  const all = [...state.deck, ...state.trash, ...state.themes, ...Object.values(state.hands).flat()];
  assert.deepEqual([all.length, new Set(all).size], [192, 192]);
  assert.equal(rules.removePlayer(start(3), 'ana', []), false);
});

test('people can play it', (t) => {
  for (const n of [3, 5, 7]) {
    let wins = 0; let rounds = 0;
    for (let game = 0; game < 40; game++) {
      const random = seeded(game + n * 100);
      const players = PEOPLE.slice(0, n);
      let truth;
      const watch = { ...rules, viewFor: (s, id) => { truth = s; return rules.viewFor(s, id); } };
      const think = (view, id) => {
        if (view.phase === 'show') return { t: 'next' };
        const director = view.roles[id] === 'director';
        if (view.phase === 'ask') return director ? { t: 'ask', count: 3 + Math.floor(random() * 3) } : null;
        if (view.phase === 'paint') {
          if (director) return null;
          const total = Object.values(view.placed).reduce((a, b) => a + b, 0);
          return total < view.count ? { t: 'place', card: view.hand[0], theme: Math.floor(random() * 2) } : { t: 'give' };
        }
        if (!director) return null;
        const taken = view.choice.filter((c) => c !== null).length;
        if (taken === view.count) return { t: 'decide' };
        // Friends find about four of five pictures.
        const open = view.choice.map((c, i) => i).filter((i) => view.choice[i] === null);
        const real = open.filter((i) => truth.table[i].by);
        const sure = random() < 0.8 && real.length;
        const i = sure ? real[0] : open[Math.floor(random() * open.length)];
        return { t: 'assign', i, to: sure ? truth.table[i].theme : Math.floor(random() * 2) };
      };
      const end = playOut({ rules: watch, state: rules.newGame({ players, pictures: PAINTINGS, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
      wins += end.team >= rules.WIN; rounds += end.round;
    }
    report(t, `${n} players: ${wins} of 40 won, ${(rounds / 40).toFixed(1)} rounds`);
  }
});

test('a second director who taps too late changes nothing and gets no error', () => {
  const state = start();
  toJudge(state);
  assert.equal(perfect(state), null);
  const before = structuredClone(state);
  assert.equal(rules.act(state, 'ana', { t: 'decide' }), null);
  assert.equal(rules.act(state, 'ana', { t: 'assign', i: 0, to: 1 }), null);
  assert.deepEqual(state, before);
});
