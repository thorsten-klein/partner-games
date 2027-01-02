import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { extras, story, tell } from './game.js';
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

// Two players against the ghost rabbit. `right` says who finds the picture of the other one.
function ghostRound(state, right) {
  const other = state.players.find((id) => id !== state.teller);
  rules.act(state, state.teller, { t: 'tell', card: state.hands[state.teller][0], clue: 'Home' });
  rules.act(state, other, { t: 'hide', card: state.hands[other][0] }, seeded(1));
  assert.deepEqual([state.table.length, state.table.filter((c) => c.by === null).length], [6, 4]);
  for (const id of state.players) {
    const i = state.table.findIndex((c) => (right.includes(id) ? c.by && c.by !== id : c.by === null));
    assert.equal(rules.act(state, id, { t: 'vote', i }), null);
  }
}
const TWO = ['ana', 'ben'];

test('two players: the team needs both right votes, else the ghost rabbit gets the points', () => {
  for (const [right, race] of [[TWO, { team: 3, ghost: 0 }], [['ana'], { team: 0, ghost: 3 }], [['ben'], { team: 0, ghost: 3 }], [[], { team: 0, ghost: 3 }]]) {
    const state = rules.newGame({ players: TWO, pictures: 160, random: seeded(3) });
    ghostRound(state, right);
    assert.deepEqual([state.phase, state.race], ['show', race]);
    const { text } = tell(story(rules.viewFor(state, 'ana')), TWO.map((id) => ({ id, name: id })));
    assert.match(text, right.length === 2 ? /Your team \+3/ : /Ghost rabbit \+3/);
    rules.act(state, 'ben', { t: 'next' });
    assert.deepEqual([state.teller, state.hands.ana.length, state.hands.ben.length], ['ben', 6, 6]);
  }
});

test('two players: the first at the goal wins, and a small deck is enough', () => {
  for (const [right, won] of [[TWO, true], [['ana'], false]]) {
    const state = rules.newGame({ players: TWO, pictures: 50, goal: 45, random: seeded(3) });
    while (state.phase !== 'over') { ghostRound(state, right); rules.act(state, 'ana', { t: 'next' }, seeded(2)); }
    assert.deepEqual([state.round, state.won], [15, won]);
    const seen = [...state.deck, ...state.trash, ...Object.values(state.hands).flat()];
    assert.deepEqual([seen.length, new Set(seen).size], [50, 50], 'no picture is lost or twice there');
  }
});

test('two players: both vote, and nobody sees too much', () => {
  const state = rules.newGame({ players: TWO, pictures: 160, random: seeded(3) });
  rules.act(state, 'ana', { t: 'tell', card: state.hands.ana[0], clue: 'Home' });
  rules.act(state, 'ben', { t: 'hide', card: state.hands.ben[0] });
  for (const id of TWO) {
    const view = rules.viewFor(state, id);
    assert.ok(view.table.every((c) => c.by === undefined) && view.table.filter((c) => c.mine).length === 1);
    assert.match(rules.act(state, id, { t: 'vote', i: view.table.findIndex((c) => c.mine) }), /own/);
  }
  rules.act(state, 'ana', { t: 'vote', i: state.table.findIndex((c) => c.by !== 'ana') });
  assert.deepEqual([state.phase, rules.viewFor(state, 'ben').votes], ['vote', null]);
  assert.match(extras[0].draw({ players: [], game: rules.viewFor(state, 'ben') }).text, /ghost rabbit/);
});

test('a game of three ends when someone leaves, as two play by other rules', () => {
  const state = rules.newGame({ players: FOUR.slice(0, 3), pictures: 160, random: seeded(3) });
  assert.equal(rules.removePlayer(state, 'dia'), true); // only watched
  assert.equal(rules.removePlayer(state, 'ana'), false);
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
