import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { BORDER, GOODS_CARDS, TRIBE } from './cards.js';
import { seeded } from '../shared/random.js';
import { playOut, report } from '../shared/testplay.js';

const start = (seed = 1) => {
  const state = rules.newGame({ players: ['ana', 'ben'], random: seeded(seed) });
  state.players = ['ana', 'ben'];
  return state;
};
const put = (state, ...spots) => spots.forEach((i, n) => assert.equal(rules.act(state, state.players[n % 2], { t: 'place', border: i }), null, `spot ${i}`));
const number = (n) => n - 1; // cards are counted from 1 in the manual

test('there are 45 tribe cards, 9 of each, and 19 goods cards', () => {
  assert.equal(GOODS_CARDS.length, 19);
  for (const s of ['well', 'camel', 'oasis', 'targia', 'camp']) assert.equal(TRIBE.filter((c) => c.symbol === s).length, 9);
  assert.deepEqual(BORDER.map((b, i) => (b.kind === 'raid' ? i + 1 : 0)).filter(Boolean), [4, 8, 12, 16]);
});

test('figures cannot stand on the robber, in corners, or opposite the other tribe', () => {
  const state = start();
  const can = (i) => rules.canPlace(state, 'ana', number(i));
  assert.match(can(1), /robber/);
  assert.match(can(4), /corners/);
  state.figures.ben = [number(2)];
  assert.match(can(2), /taken/);
  assert.match(can(10), /opposite/);
  assert.equal(can(3), null);
});

test('markers go where the lines cross', () => {
  assert.deepEqual(rules.crossings([number(2), number(5), number(6)]), [1, 4]);
  assert.deepEqual(rules.crossings([number(2), number(3), number(5)]).sort(), [1, 2]);
  assert.deepEqual(rules.crossings([number(5), number(15), number(2)]), [1], 'both in one row');
});

test('a used goods card becomes a tribe card, face down until the next round', () => {
  const state = start();
  state.middle[0] = { kind: 'goods', card: 0 };
  Object.assign(state, { phase: 'act', turn: 0, markers: { ana: [0], ben: [] } });
  rules.act(state, 'ana', { t: 'use', cell: 0 });
  assert.equal(state.box.ana.d, 4);
  assert.deepEqual(rules.viewFor(state, 'ana').middle[0], { kind: 'tribe', hidden: true });
  rules.act(state, 'ana', { t: 'done' });
  rules.act(state, 'ben', { t: 'done' });
  assert.ok(rules.viewFor(state, 'ana').middle[0].card !== undefined);
  assert.deepEqual([state.round, state.robber, state.start], [2, 1, 1]);
});

test('a tribe card can be laid, kept or thrown away, and only one stays in the hand', () => {
  const state = start();
  Object.assign(state, { phase: 'act', turn: 0, offer: 0 });
  assert.equal(rules.act(state, 'ana', { t: 'lay', row: 0 }), null);
  assert.deepEqual([state.rows.ana[0], state.box.ana.d, state.box.ana.s], [[0], 1, 1]);
  state.offer = 7;
  assert.match(rules.act(state, 'ana', { t: 'lay', row: 0 }), /cannot pay/);
  assert.equal(rules.viewFor(state, 'ben').offer, null, 'a secret for the other tribe');
  assert.equal(rules.act(state, 'ana', { t: 'keep' }), null);
  assert.equal(rules.viewFor(state, 'ben').hand, null);
  state.offer = 8;
  assert.match(rules.act(state, 'ana', { t: 'keep' }), /one card/);
  assert.equal(rules.act(state, 'ana', { t: 'throw' }), null);
});

test('a raid takes goods or points, then the robber walks on', () => {
  const state = start();
  Object.assign(state, { robber: 2, phase: 'act', turn: 1, start: 0 });
  rules.act(state, 'ben', { t: 'done' });
  assert.deepEqual([state.phase, state.robber], ['raid', 3]);
  rules.act(state, 'ana', { t: 'pay', with: 'v' });
  rules.act(state, 'ben', { t: 'pay', with: 's' });
  assert.deepEqual([state.box.ana.v, state.box.ben.s, state.phase, state.robber], [3, 1, 'place', 4]);
});

test('ten goods and three gold are the limit', () => {
  const state = start();
  Object.assign(state, { phase: 'act', turn: 0 });
  state.box.ana.d = 7;
  assert.match(rules.act(state, 'ana', { t: 'done' }), /Give the rest back/);
  rules.act(state, 'ana', { t: 'return', good: 'd' });
  assert.equal(rules.act(state, 'ana', { t: 'done' }), null);
});

test('full rows give points: 4 for equal, 2 for all different', () => {
  const box = { d: 0, s: 0, p: 0, g: 0, v: 0 };
  assert.equal(rules.score([[4, 6, 7, 8], [], []], box).rows, 4);
  assert.equal(rules.score([[4, 14, 22, 31], [], []], box).rows, 2);
  assert.equal(rules.score([[4, 6, 14, 15], [4, 6, 7], []], box).rows, 0);
});

test('placing three figures each leads to the actions', () => {
  const state = start();
  put(state, 1, 4, 2, 5, 6, 14);
  assert.deepEqual([state.phase, state.markers.ana], ['act', [7, 8]]);
});

function raidPayment(view, id, box, random, goods) {
  if (!view.owed[id].begun && box.v >= 3 && random() < 0.4) return 'v';
  if (BORDER[view.robber].gold) {
    if (box.g) return 'g';
    return 'v';
  }
  return goods[0];
}

function cellValue(cell, rows, box) {
  if (cell.kind === 'goods') return 2;
  if (rules.canPay(rules.price(cell.card, rows, box), box)) return 5;
  return 1;
}

test('people can play it', (t) => {
  const games = [];
  for (let game = 0; game < 60; game++) {
    const random = seeded(game);
    const any = (list) => list[Math.floor(random() * list.length)];
    const think = (view, id) => {
      const box = view.box[id];
      const rows = view.rows[id];
      const row = rows.findIndex((r) => r.length < 4);
      const goods = ['d', 's', 'p'].sort((a, b) => box[b] - box[a]);
      if (view.phase === 'raid') return view.owed[id] ? { t: 'pay', with: raidPayment(view, id, box, random, goods) } : null;
      if (view.players[view.turn] !== id) return null;
      if (view.phase === 'place') {
        const free = BORDER.map((_, i) => i).filter((i) => !rules.canPlace(view, id, i));
        // Tries some places and takes the one with the best crossings.
        const worth = (i) => rules.crossings([...view.figures[id], i]).reduce((n, c) => {
          const cell = view.middle[c];
          if (!cell) return n;
          return n + cellValue(cell, rows, box);
        }, 0) + (BORDER[i].kind === 'noble' && view.hand !== null ? 3 : 0) + random();
        return { t: 'place', border: free.map((i) => [worth(i), i]).sort((a, b) => b[0] - a[0])[0][1] };
      }
      if (view.pick) return { t: 'pick', good: goods.at(-1) };
      if (view.offer !== null) {
        if (row >= 0 && rules.canPay(rules.price(view.offer, rows, box), box)) return { t: 'lay', row };
        return view.hand === null ? { t: 'keep' } : { t: 'throw' };
      }
      if (view.trading) return box[goods[0]] >= 5 ? { t: 'swap', give: goods[0], get: 'g' } : { t: 'enough' };
      const cell = view.markers[id].find((c) => view.middle[c]?.kind === 'goods') ?? view.markers[id][0];
      const take = view.figures[id].find((f) => ['take', 'caravan', 'trader'].includes(BORDER[f].kind));
      if (take !== undefined) return { t: 'use', border: take };
      if (cell !== undefined) return { t: 'use', cell };
      const border = view.figures[id][0];
      if (border !== undefined) {
        const { kind } = BORDER[border];
        if (kind === 'tribe') return { t: 'use', border };
        if (kind === 'noble' && view.hand !== null) {
          return rules.canPay(rules.price(view.hand, rows, box, true), box) && row >= 0 ? { t: 'use', border, row } : { t: 'use', border, throwAway: true };
        }
        const deal = kind === 'smith' && any(rules.smithDeals(box));
        return deal ? { t: 'use', border, deal } : { t: 'use', border, skip: true };
      }
      if (box.g > 3) return { t: 'return', good: 'g' };
      return rules.goodsOf(box) > 10 ? { t: 'return', good: goods[0] } : { t: 'done' };
    };
    const end = playOut({ rules, state: rules.newGame({ players: ['ana', 'ben'], random }), ids: ['ana', 'ben'], random, think, isOver: (s) => s.phase === 'over' });
    for (const id of end.players) for (const g of 'dspgv') assert.ok(end.box[id][g] >= 0);
    games.push(end);
  }
  const mean = (f) => (games.reduce((n, g) => n + f(g), 0) / games.length).toFixed(1);
  report(t, `${mean((g) => g.round)} rounds, ${mean((g) => (g.rows.ana.flat().length + g.rows.ben.flat().length) / 2)} cards, ${mean((g) => (g.result.scores.ana.total + g.result.scores.ben.total) / 2)} points`);
});
