import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../shared/random.js';
import { mean, run, share } from '../shared/bots-helper.js';
import { PLAIN, SUPER, act, canPlace, exitsOf, fits, joined, mapOf, mostAway, newGame, openExits, placesFor, removePlayer, viewFor } from './rules.js';

const start = (more = {}) => { const s = newGame({ players: ['a', 'b'], random: seeded(3), ...more }); s.turn = s.order.indexOf('a'); return s; };
let id = 500;
const card = (kind, ...exits) => ({ id: id++, kind, exits });
const ok = (s, who, a) => assert.equal(act(s, who, a, () => 0.5), null);
const no = (s, who, a) => assert.equal(typeof act(s, who, a), 'string');
const put = (s, c, x, y, turn = 0) => { s.hands.a.push(c); s.turn = s.order.indexOf('a'); ok(s, 'a', { t: 'place', card: c.id, x, y, turn }); };

test('the deck has 69 cards, and Bandida has 70', () => {
  assert.equal(PLAIN.length, 69);
  const all = (s) => s.deck.length + s.hands.a.length + s.hands.b.length;
  assert.equal(all(start()), 69);
  assert.equal(all(start({ mode: 'escape' })), 70);
  assert.equal(all(start({ mode: 'catch' })), 69);
  assert.equal(all(start({ mode: 'lovers' })), 71);
  assert.ok(start({ mode: 'lovers' }).hands.a.every((c) => c.exits), 'no alarm at the start');
});
test('the first card has five or six exits', () => {
  assert.equal(openExits(start()).length, 5);
  assert.equal(openExits(start({ exits: 6 })).length, 6);
});
test('a card must join a tunnel and fit on all sides, in all four turns', () => {
  const { table } = start({ exits: 6 });
  const map = mapOf(table);
  const dead = card('plain', 0);
  assert.ok(fits(dead, { x: 2, y: 0, turn: 0 }, map));
  assert.ok(fits(dead, { x: -1, y: 0, turn: 2 }, map));
  assert.ok(fits(dead, { x: 0, y: 1, turn: 1 }, map));
  assert.ok(fits(dead, { x: 1, y: -1, turn: 3 }, map));
  assert.ok(!fits(dead, { x: 3, y: 0, turn: 0 }, map), 'it touches nothing');
  assert.ok(!fits(dead, { x: 0, y: 1, turn: 0 }, map), 'a wall at an exit');
  assert.ok(!fits(dead, { x: 1, y: 0, turn: 0 }, map), 'on another card');
  assert.equal(placesFor(dead, table).length, 6, 'one way for each exit');
  assert.equal(placesFor(card('plain', 0, 3), table, { x: 2, y: 0 }).length, 1, 'the same look counts once');
});
test('closing the last exit wins', () => {
  const s = start({ exits: 6 });
  [[2, 0, 0], [-1, 0, 2], [0, 1, 1], [1, 1, 1], [0, -1, 3]].forEach(([x, y, turn]) => put(s, card('plain', 0), x, y, turn));
  assert.equal(openExits(s).length, 1);
  put(s, card('plain', 0), 1, -1, 3);
  assert.deepEqual([s.phase, s.won], ['over', true]);
});
test('new cards only if nothing fits', () => {
  const s = start();
  no(s, 'a', { t: 'swap' });
  no(s, 'b', { t: 'swap' });
  // Nothing fits into a hole of one cell.
  s.table = [{ ...card('super', 0), id: 0, x: 0, y: 0, turn: 0 }];
  for (const [x, y, turn] of [[-1, 1, 0], [-1, -1, 2], [-2, 0, 2]]) s.table.push({ ...card('plain'), x, y, turn });
  assert.equal(exitsOf(s.table).length, 1);
  assert.ok(!canPlace(s, s.hands.a));
  ok(s, 'a', { t: 'swap' });
  assert.deepEqual([s.won, s.reason], [false, 'cards']);
});
test('objects: backpack, dynamite and broken tool', () => {
  const s = start({ mode: 'catch' });
  s.deck = s.deck.filter((c) => c.exits);
  s.hands.a = [];
  put(s, card('backpack', 0, 3), 2, 0);
  assert.deepEqual([s.size.a, s.hands.a.length], [4, 4]);
  s.hands.a = [card('plain', 0)];
  put(s, card('dynamite', 0, 3), 4, 0);
  assert.deepEqual([s.more, s.order[s.turn]], ['dynamite', 'a']);
  ok(s, 'a', { t: 'place', card: s.hands.a[0].id, x: 6, y: 0, turn: 0 });
  assert.deepEqual([s.more, s.order[s.turn], s.hands.a.length], [null, 'b', 4]);
  s.hands.a = [card('plain', 0)];
  put(s, card('tool', 0, 3), -1, 0, 2);
  ok(s, 'a', { t: 'place', card: s.hands.a[0].id, x: -3, y: 0, turn: 2 });
  assert.deepEqual([s.size.a, s.hands.a.length], [3, 3]);
});
test('the map takes cards away, and the tunnels stay joined', () => {
  const s = start({ mode: 'catch' });
  s.deck = s.deck.filter((c) => c.exits);
  const [one, two, end] = [card('plain', 0, 3), card('plain', 0, 3), card('plain', 0)];
  put(s, one, 2, 0); put(s, two, 4, 0); put(s, end, 6, 0);
  put(s, card('map', 0, 3), -1, 0, 2);
  assert.equal(mostAway(s.table), 3);
  no(s, 'a', { t: 'take', cards: [one.id, two.id] });
  no(s, 'a', { t: 'take', cards: [one.id, two.id, 0] });
  ok(s, 'a', { t: 'take', cards: [one.id, two.id, end.id] });
  assert.ok(joined(s.table));
  assert.deepEqual([s.table.length, s.phase], [2, 'play']);
});
test('the alarm: everybody drops a card; the guard takes five', () => {
  const s = start({ mode: 'escape' });
  s.deck = [{ id: 900, kind: 'alarm' }, ...s.deck.filter((c) => c.exits)];
  s.hands.a.pop();
  put(s, card('plain', 0, 3), 2, 0);
  assert.equal(s.phase, 'discard');
  ok(s, 'b', { t: 'drop', card: s.hands.b.find((c) => c.kind !== 'ladder').id });
  no(s, 'b', { t: 'drop', card: s.hands.b[0].id });
  ok(s, 'a', { t: 'drop', card: s.hands.a.find((c) => c.kind !== 'ladder').id });
  assert.deepEqual([s.phase, s.size.a, s.size.b], ['play', 2, 2]);
  const t = start({ mode: 'escape' });
  t.deck = [{ id: 901, kind: 'guard' }, { ...card('ladder', 0) }, ...t.deck.filter((c) => c.kind === 'plain').slice(0, 9)];
  t.hands.a.pop();
  put(t, card('plain', 0, 3), 2, 0);
  assert.ok([...t.deck, ...t.hands.a].some((c) => c.kind === 'ladder'), 'the ladder stays');
  assert.deepEqual([t.hands.a.length, t.deck.length], [3, 4]);
});
test('without the ladder, closing everything loses', () => {
  const close = (kind) => {
    const s = start({ mode: 'escape' });
    s.table = [{ ...card('super', 3), id: 0, x: 0, y: 0, turn: 0 }];
    put(s, card(kind, 0), 2, 0);
    return [s.won, s.reason];
  };
  assert.deepEqual(close('plain'), [false, 'early']);
  assert.deepEqual(close('ladder'), [true, 'escape']);
});
test('Bandido in the game of the lovers has two sides', () => {
  const s = start({ mode: 'lovers' });
  const c = { ...card('lover'), exits: SUPER[5] };
  s.hands.a.push(c);
  no(s, 'a', { t: 'place', card: c.id, x: 3, y: 0, turn: 0, side: 5 });
  ok(s, 'a', { t: 'place', card: c.id, x: 2, y: 0, turn: 0, side: 6 });
  assert.equal(s.table.at(-1).exits.length, 6);
});
test('hands are secret, and a player can leave', () => {
  const s = start();
  const view = viewFor(s, 'a');
  assert.ok(!('hands' in view) && typeof view.deck === 'number');
  removePlayer(s, 'a');
  assert.deepEqual([s.order, s.order[s.turn]], [['b'], 'b']);
});

const note = (list) => `${share(list, (s) => s.won)} won, ${mean(list, (s) => s.table.length)} cards on the table`;
for (const [name, exits, modes] of [['bandido', 6, ['bandido']], ['bandida', 5, ['catch', 'escape', 'lovers']]]) {
  for (const mode of modes) {
    test(`computer players, ${mode}`, async (t) => {
      const all = await run(t, name, { counts: [2, 3, 4], games: 8, note, create: (r, players, random) => r.newGame({ players, random, mode, exits }) });
      for (const s of Object.values(all).flat()) assert.ok(joined(s.table));
    });
  }
}
