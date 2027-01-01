import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../shared/random.js';
import { mean, run, share } from '../shared/bots-helper.js';
import { LOOK } from './bot.js';
import { CHAINS, FOES, LANDS, act, newGame, removePlayer, viewFor } from './rules.js';

const B = { desert: 'B', fortress: 'B', forest: 'B', cave: 'B' };
// A game where `a` has just rolled these numbers. All dice are real dice of `a`.
function table(numbers, more = {}) {
  const s = newGame({ players: ['a', 'b', 'c', 'd'], random: seeded(1), ...more });
  s.turn = s.order.indexOf('a');
  s.heroes = { a: 'adventurer', b: 'fighter', c: 'healer', d: 'warrior' };
  const all = s.pool.a;
  while (all.length < numbers.length) all.push({ id: s.nextDie++, owner: 'ally', value: 1 });
  s.rolled = all.splice(0, numbers.length);
  s.rolled.forEach((d, i) => { d.value = numbers[i]; });
  s.phase = 'place';
  return s;
}
const ids = (s, value, n = 9) => s.rolled.filter((d) => d.value === value).slice(0, n).map((d) => d.id);
const ok = (s, a, random = () => 0) => assert.equal(act(s, 'a', a, random), null);
const no = (s, a) => assert.equal(typeof act(s, 'a', a), 'string');
const foe = (s, kind, dice = []) => { const f = { id: 90 + s.foes.length, kind, dice }; s.foes.push(f); return f; };
const dice = (owner, ...values) => values.map((value, i) => ({ id: 500 + i + value * 10, owner, value }));

test('dice, ally dice and the deck', () => {
  for (const [n, each] of [[2, 7], [3, 6], [4, 5]]) {
    const s = newGame({ players: ['a', 'b', 'c', 'd'].slice(0, n), specials: ['dragon'], random: seeded(n) });
    for (const id of s.order) assert.equal(s.pool[id].length, each);
    assert.equal(s.deck.length, 31);
    const at = s.deck.findIndex((c) => c.kind === 'master');
    assert.ok(at >= 10 && at <= 20, 'the lord is in the middle');
    assert.equal(viewFor(s).deck, 31, 'nobody sees the order');
  }
});
test('one number at a time, and the rest rolls again', () => {
  const s = table([1, 1, 3, 5, 6]);
  no(s, { t: 'place', dice: [s.rolled[0].id, s.rolled[2].id], to: 'fortress' });
  no(s, { t: 'place', dice: ids(s, 3), to: 'desert' });
  ok(s, { t: 'place', dice: ids(s, 1), to: 'desert' }, () => 0.99);
  assert.deepEqual(s.rolled.map((d) => d.value), [6, 6, 6]);
  no(s, { t: 'enemy' });
});
test('desert: three ones, one moves on, and one is kept', () => {
  const s = table([1, 1, 1, 2, 2]);
  s.lands.desert.two = dice('b', 1, 2);
  ok(s, { t: 'place', dice: ids(s, 1), to: 'desert' });
  assert.deepEqual([s.ask[0].t, s.ask[0].from], ['pass', 'two']);
  const mine = s.lands.desert.two.find((d) => d.owner === 'a');
  ok(s, { t: 'answer', die: mine.id });
  assert.deepEqual(s.stones, ['desert']);
  assert.deepEqual(s.lands.desert, { one: [], two: [], eaten: [mine] });
  assert.equal(s.pool.a.length, 2);
  assert.equal(s.pool.b.length, 7);
});
test('desert, side B: chains, and the player keeps dice there', () => {
  const s = table([1, 1, 5, 5, 5], { sides: B });
  no(s, { t: 'place', dice: ids(s, 1), to: 'desert', spots: [1] });
  ok(s, { t: 'place', dice: ids(s, 1), to: 'desert', spots: CHAINS[1] });
  assert.equal(s.ask[0].t, 'chain');
  const [first] = s.lands.desert.cells.filter(Boolean);
  ok(s, { t: 'answer', dice: [first.id] });
  assert.deepEqual(s.lands.desert.done, [1]);
  assert.equal(s.lands.desert.cells.filter(Boolean).length, 1);
  s.lands.desert.done = [0, 1, 2, 3];
  s.lands.desert.cells[3] = { id: 800, owner: 'b', value: 1 };
  s.lands.desert.cells[5] = { id: 801, owner: 'b', value: 1 };
  s.rolled[0].value = 1;
  ok(s, { t: 'place', dice: [s.rolled[0].id], to: 'desert', spots: [6] });
  assert.deepEqual(s.stones, ['desert']);
  assert.deepEqual(s.lands.desert.done, []);
});
test('fortress: three gates, or towers with 3, 4 and 5 dice', () => {
  const s = table([2, 2, 2, 2, 6]);
  s.lands.fortress.open = [3, 4];
  ok(s, { t: 'place', dice: ids(s, 2), to: 'fortress' });
  assert.deepEqual([s.stones, s.lands.fortress.open], [['fortress'], []]);
  const t = table([2, 2, 2, 2, 6], { sides: B });
  no(t, { t: 'place', dice: ids(t, 2), to: 'fortress' });
  ok(t, { t: 'place', dice: ids(t, 2, 3), to: 'fortress' });
  assert.equal(t.lands.fortress.level[2], 1);
  assert.equal(t.stones.length, 0);
});
test('forest: each stone needs one die more; the arch has a gate', () => {
  const s = table([5, 5, 6, 1, 1]);
  s.lands.forest.path = dice('b', 5, 6, 6.1, 5.1);
  ok(s, { t: 'place', dice: ids(s, 5), to: 'forest' });
  assert.deepEqual([s.stones, s.lands.forest.stones], [['forest'], 1]);
  const t = table([5, 4, 3, 1, 1], { sides: B });
  t.lands.forest = { left: dice('b', 6, 6.1, 6.2), right: dice('b', 5, 5.1, 5.2) };
  ok(t, { t: 'place', dice: ids(t, 5), to: 'forest' }, () => 0.35);
  no(t, { t: 'place', dice: ids(t, 3).slice(0, 2), to: 'forest' });
  ok(t, { t: 'place', dice: ids(t, 3, 1), to: 'forest' });
  assert.deepEqual(t.stones, ['forest']);
  assert.equal(t.vortex.length, 1);
});
test('ice cave: each number once, and a gift for four or more', () => {
  const s = table([4, 4, 1, 1, 1]);
  s.lands.cave.row = dice('b', 1, 2, 3);
  foe(s, 'troll');
  no(s, { t: 'place', dice: ids(s, 4), to: 'cave' });
  no(s, { t: 'place', dice: ids(s, 1, 1), to: 'cave' });
  ok(s, { t: 'place', dice: ids(s, 4, 1), to: 'cave' });
  no(s, { t: 'place', dice: [s.rolled[0].id], to: 'forest' });
  ok(s, { t: 'answer', take: true });
  const bonus = (id) => s.pool[id].filter((d) => d.owner === 'bonus').length;
  assert.deepEqual([bonus('a'), bonus('b'), s.bonus], [1, 1, 2]);
});
test('ice cave, side B: no equal neighbors, and a line brings its gift', () => {
  const s = table([4, 2, 1, 1, 1], { sides: B });
  s.damage.forest = 2;
  s.lands.cave.cells[0] = { id: 800, owner: 'b', value: 4 };
  no(s, { t: 'place', dice: ids(s, 4), to: 'cave', spots: [2] });
  ok(s, { t: 'place', dice: ids(s, 2), to: 'cave', spots: [2] });
  ok(s, { t: 'answer', take: true });
  no(s, { t: 'answer', land: 'desert' });
  ok(s, { t: 'answer', land: 'forest' });
  assert.equal(s.damage.forest, 1);
});
test('enemies: lower ranks attack again, and empty lands get damage', () => {
  const s = table([1]);
  Object.assign(s, { phase: 'enemy', rolled: [] });
  s.pool.b.push(...dice('b', 1));
  foe(s, 'bats');
  foe(s, 'icegiant');
  s.lands.fortress.parts[2] = dice('b', 2);
  s.deck = [{ id: 1, kind: 'scorpion' }, { id: 2, kind: 'bats' }];
  ok(s, { t: 'enemy' });
  assert.deepEqual(s.damage, { desert: 1, fortress: 0, forest: 0, cave: 0 });
  assert.equal(s.vortex.length, 1, 'the bats took the die');
  assert.equal(s.foes.length, 3);
});
test('the Lord of Shadows comes back, and a land falls at 7', () => {
  const s = table([1]);
  Object.assign(s, { phase: 'enemy', rolled: [] });
  s.damage.cave = 6;
  s.deck = [{ id: 1, kind: 'master' }];
  ok(s, { t: 'enemy' }, () => 4.5 / 6); // all lands
  assert.deepEqual([s.phase, s.won, s.reason], ['over', false, 'cave']);
  assert.equal(s.deck.length, 1);
});
test('dragon, phantom and giant', () => {
  const s = table([1]);
  Object.assign(s, { phase: 'enemy', rolled: [] });
  s.lands.forest.path = dice('b', 5, 6);
  s.deck = [{ id: 1, kind: 'dragon', number: 5 }];
  ok(s, { t: 'enemy' });
  assert.deepEqual([s.vortex.length, s.lands.forest.path.length, s.foes.length], [1, 1, 0]);
  Object.assign(s, { phase: 'enemy', turn: s.order.indexOf('a'), deck: [{ id: 2, kind: 'giant' }] });
  ok(s, { t: 'enemy' }); // desert
  assert.deepEqual([s.lost.desert, s.damage.desert], [1, 0]);
});
test('a sum of 6 beats an enemy, a sum of 10 frees all dice', () => {
  const s = table([5, 5, 3, 3, 1]);
  const f = foe(s, 'bats', dice('b', 1));
  s.vortex = dice('c', 2, 3);
  ok(s, { t: 'place', dice: ids(s, 5, 1), to: 'foe', foe: f.id }, () => 0.7);
  assert.equal(s.foes.length, 0);
  ok(s, { t: 'place', dice: ids(s, 5, 2), to: 'counter' });
  assert.deepEqual([s.vortex.length, s.counter.length, s.pool.c.length], [0, 0, 7]);
  assert.deepEqual([s.phase, s.pool.a.length], ['enemy', 5], 'the turn is over, the other dice stay');
});
test('the powers of the heroes, once per turn', () => {
  const as = (hero, numbers, more) => { const s = table(numbers, more); s.heroes.a = hero; return s; };
  let s = as('adventurer', [1, 1, 1, 1, 1]);
  ok(s, { t: 'power' }, () => 0.9);
  assert.equal(s.rolled[0].value, 6);
  no(s, { t: 'power' });
  s = as('fighter', [4, 4, 1, 1, 1]);
  ok(s, { t: 'place', dice: ids(s, 4, 1), to: 'foe', foe: foe(s, 'bats').id });
  assert.deepEqual([s.foes.length, s.used], [0, true]);
  s = as('healer', [4, 4, 1, 1, 1]);
  s.damage.forest = 3;
  ok(s, { t: 'power', die: s.rolled[0].id, land: 'forest' });
  assert.deepEqual([s.damage.forest, s.rolled.length, s.pool.a.length], [2, 4, 1]);
  s = as('warrior', [5, 6, 1, 2, 3]);
  ok(s, { t: 'place', dice: [...ids(s, 5), ...ids(s, 6)], to: 'forest' });
  assert.equal(s.lands.forest.path.length, 2);
  s = as('thief', [2, 2, 2, 2, 6]);
  ok(s, { t: 'place', dice: ids(s, 2), to: 'fortress' });
  ok(s, { t: 'answer', dice: s.ask[0].dice.slice(0, 2) });
  assert.deepEqual([s.rolled.length, s.pool.a.length], [3, 2]);
  s = as('protector', [1, 1, 1, 1, 1]);
  s.vortex = dice('b', 1);
  ok(s, { t: 'power', die: s.vortex[0].id });
  assert.equal(s.pool.b.length, 6);
  s = as('sorcerer', [1, 1, 1, 1, 1]);
  ok(s, { t: 'power', die: s.rolled[0].id, other: s.rolled[1].id, value: 6 });
  assert.deepEqual([s.vortex.length, s.rolled[0].value], [1, 6]);
  s = as('summoner', [1, 1, 1, 1, 1]);
  no(s, { t: 'power', die: s.rolled[0].id, value: 6 });
  s.rolled[0].owner = 'bonus';
  ok(s, { t: 'power', die: s.rolled[0].id, value: 6 });
  s = as('frostrunner', [5, 1, 1, 1, 1]);
  s.lands.cave.row = dice('b', 6);
  ok(s, { t: 'place', dice: ids(s, 5), to: 'forest', frost: s.lands.cave.row[0].id });
  assert.deepEqual([s.lands.forest.path.length, s.lands.cave.row.length], [2, 0]);
  s = as('avenger', [6, 1, 1, 1, 1]);
  const f = foe(s, 'bats');
  ok(s, { t: 'place', dice: ids(s, 6), to: 'foe', foe: f.id });
  ok(s, { t: 'answer', die: s.ask[0].dice[0].id, to: 'forest' });
  assert.equal(s.lands.forest.path.length, 1);
});
test('a player can leave, and the dice become ally dice', () => {
  const s = table([1, 2, 3, 4, 5]);
  s.lands.forest.path = dice('a', 5);
  removePlayer(s, 'a');
  assert.deepEqual([s.order.length, s.phase, s.lands.forest.path[0].owner], [3, 'start', 'ally']);
  assert.ok(!JSON.stringify(s.pool).includes('"owner":"a"'));
});

Object.assign(LOOK, { moves: 3, times: 2 }); // a short look ahead is enough here
const counts = [2, 3, 4];
const note = (list) => `${share(list, (s) => s.won)} won, ${mean(list, (s) => s.stones.length)} stones`;
const games = (name, more, n = 4) => test(`computer players, ${name}`, async (t) => {
  const all = await run(t, 'adventure', { counts, games: n, note, create: (r, players, random) => r.newGame({ players, random, ...more }) });
  for (const s of Object.values(all).flat()) assert.ok(s.won || LANDS.includes(s.reason) || s.reason === 'dice');
});
games('first adventure', {});
games('other sides, all heroes', { sides: B, heroes: { a: 'summoner', b: 'thief', c: 'protector', d: 'sorcerer' }, goal: 6 }, 1);
games('all special enemies', { specials: Object.keys(FOES).filter((k) => ['dragon', 'phantom', 'giant'].includes(k)), heroes: 'all', goal: 8 }, 3);
