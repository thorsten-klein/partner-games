import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

// Plays one round. `votes` names whose picture each player picks.
function round(players, votes) {
  const state = rules.newGame({ players, pictures: 160, random: seeded(3) });
  const [teller, ...others] = players;
  rules.act(state, teller, { t: 'tell', card: state.hands[teller][0], clue: 'Home' });
  for (let i = 0; i < rules.cardsEach(state); i++) {
    for (const id of others) assert.equal(rules.act(state, id, { t: 'hide', card: state.hands[id][0] }, seeded(1)), null);
  }
  for (const id of others) {
    const i = state.table.findIndex((c) => c.by === votes[id]);
    assert.equal(rules.act(state, id, { t: 'vote', i }), null);
  }
  return state;
}
const FOUR = ['ana', 'ben', 'cem', 'dia'];

test('some find it: teller and finders get 3, and 1 per vote', () => {
  const { points } = round(FOUR, { ben: 'ana', cem: 'ana', dia: 'ben' });
  assert.deepEqual(points, { ana: 3, ben: 4, cem: 3, dia: 0 });
});

test('all or nobody find it: the teller gets nothing', () => {
  assert.deepEqual(round(FOUR, { ben: 'ana', cem: 'ana', dia: 'ana' }).points, { ana: 0, ben: 2, cem: 2, dia: 2 });
  assert.deepEqual(round(FOUR, { ben: 'cem', cem: 'ben', dia: 'ben' }).points, { ana: 0, ben: 4, cem: 3, dia: 2 });
});

test('three players give two pictures each', () => {
  assert.equal(round(FOUR.slice(0, 3), { ben: 'ana', cem: 'ben' }).table.length, 5);
});

test('nobody can see who a picture is from, or vote for the own one', () => {
  const state = rules.newGame({ players: FOUR, pictures: 160, random: seeded(3) });
  rules.act(state, 'ana', { t: 'tell', card: state.hands.ana[0], clue: 'Home' });
  assert.deepEqual(rules.viewFor(state, 'ben').table, []);
  for (const id of FOUR.slice(1)) rules.act(state, id, { t: 'hide', card: state.hands[id][0] });
  const view = rules.viewFor(state, 'ben');
  assert.ok(!view.hands && view.table.every((c) => c.by === undefined));
  assert.ok(rules.act(state, 'ben', { t: 'vote', i: view.table.findIndex((c) => c.mine) }));
});

test('the teller needs a picture and a story', () => {
  const state = rules.newGame({ players: FOUR, pictures: 160, random: seeded(3) });
  assert.match(rules.act(state, 'ana', { t: 'tell', card: '', clue: 'x' }), /picture/);
  assert.match(rules.act(state, 'ana', { t: 'tell', card: String(state.hands.ana[0]), clue: ' ' }), /word/);
});

test('the game goes on when someone leaves', () => {
  const state = rules.newGame({ players: FOUR, pictures: 160, random: seeded(3) });
  rules.act(state, 'ana', { t: 'tell', card: state.hands.ana[0], clue: 'Home' });
  rules.act(state, 'ben', { t: 'hide', card: state.hands.ben[0] });
  rules.removePlayer(state, 'ana', [], seeded(1));
  assert.deepEqual([state.phase, state.teller, state.hands.ben.length], ['tell', 'ben', 6]);
});

test('people can play it', (t) => {
  for (const n of [3, 5, 7]) {
    const random = seeded(n);
    const players = PEOPLE.slice(0, n);
    const think = (view, id) => {
      if (view.phase === 'show') return { t: 'next' };
      const teller = id === view.teller;
      if (view.phase === 'tell') return teller ? { t: 'tell', card: view.hand[0], clue: 'A dream' } : null;
      if (teller) return null;
      if (view.phase === 'hide') return view.given < view.each ? { t: 'hide', card: view.hand[0] } : null;
      if (view.myVote !== null) return null;
      const free = view.table.map((c, i) => i).filter((i) => !view.table[i].mine);
      return { t: 'vote', i: free[Math.floor(random() * free.length)] };
    };
    const end = playOut({ rules, state: rules.newGame({ players, pictures: 160, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
    assert.ok(Math.max(...Object.values(end.points)) >= 30);
    report(t, `${n} players: ${end.round} rounds`);
  }
});
