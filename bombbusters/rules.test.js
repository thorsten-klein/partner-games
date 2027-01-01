import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

// Builds stands from text: '3 4 y r' for each player.
function table(stands, extra = {}) {
  let id = 0;
  const kinds = { y: ['yellow', 'yellow', 4.1], r: ['red', 'red', 5.5] };
  const state = rules.newGame({ players: Object.keys(stands), random: seeded(1) });
  return Object.assign(state, {
    phase: 'play',
    stands: Object.entries(stands).map(([owner, text]) => ({
      owner, has: [], none: [], labels: [],
      wires: text.split(' ').map((w) => {
        const [kind, value, size] = kinds[w] ?? ['blue', Number(w), Number(w)];
        return { id: id++, kind, value, size, cut: false, info: null, not: [], seen: [] };
      }),
    })),
  }, extra);
}
const cut = (state, id, value, ...wires) => rules.act(state, id, { t: 'cut', value, wires });

test('a right cut opens both wires', () => {
  const state = table({ a: '3 5', b: '3 5' });
  assert.equal(cut(state, 'a', 3, 2), null);
  assert.deepEqual(state.stands.map((s) => s.wires[0].cut), [true, true]);
  assert.equal(state.turn, 'b');
});

test('a wrong cut costs a life and shows the value', () => {
  const state = table({ a: '3 5', b: '3 5' });
  cut(state, 'a', 3, 3);
  assert.equal(state.lives, 2);
  assert.equal(state.stands[1].wires[1].info, 5);
});

test('a red wire is the end', () => {
  const state = table({ a: '3', b: '3 r' });
  cut(state, 'a', 3, 2);
  assert.deepEqual([state.phase, state.won], ['over', false]);
});

test('the double detector works once, and survives one red wire', () => {
  const state = table({ a: '3 3 5 5', b: '3 r 3 5 5' });
  assert.equal(cut(state, 'a', 5, 4, 5), null);
  assert.deepEqual([state.phase, state.lives, state.stands[1].wires[0].info], ['play', 2, 3]);
  state.turn = 'a';
  assert.ok(cut(state, 'a', 5, 6, 7));
});

test('cutting alone needs all wires that are left', () => {
  const state = table({ a: '3 3 5 5', b: '5 5' });
  assert.ok(rules.act(state, 'a', { t: 'solo', value: 5 }));
  assert.equal(rules.act(state, 'a', { t: 'solo', value: 3 }), null);
  assert.ok(state.stands[0].wires[0].cut && state.stands[0].wires[1].cut);
});

test('only red wires left: show them and win', () => {
  const state = table({ a: '3 r', b: '3' });
  cut(state, 'a', 3, 2);
  assert.equal(state.turn, 'a');
  assert.equal(rules.act(state, 'a', { t: 'reds' }), null);
  assert.equal(state.won, true);
});

test('closed wires of the others stay secret', () => {
  const state = table({ a: '3 5', b: '3 r' });
  const [, stand] = rules.viewFor(state, 'a').stands;
  assert.ok(stand.wires.every((w) => !('value' in w) && !('kind' in w) && !('size' in w)));
});

test('missions have the right wires', () => {
  const state = rules.newGame({ players: ['a', 'b'], mission: 8, random: seeded(1) });
  const count = (kind) => state.stands.flatMap((s) => s.wires).filter((w) => w.kind === kind).length;
  assert.deepEqual([count('blue'), count('yellow'), count('red')], [48, 4, 1]);
  assert.equal(state.markers.red.sizes.length, 3);
  assert.equal(state.stands.length, 4);
});

function seenSize(w) {
  if (w.cut) return w.size;
  if (typeof w.info === 'number') return w.info;
  return null;
}

// Thinks like a careful player: wires are sorted, so neighbors limit each other.
function think(view, id) {
  const mine = view.stands.filter((s) => s.owner === id);
  if (view.phase === 'info') {
    const [stand] = mine;
    if (!view.todo[id]) return null;
    const blue = stand.wires.filter((w) => w.kind === 'blue');
    return { t: 'info', wire: blue[Math.floor(blue.length / 2)].id };
  }
  if (view.turn !== id) return null;
  const open = mine.flatMap((s) => s.wires).filter((w) => !w.cut);
  if (open.every((w) => w.kind === 'red')) return { t: 'reds' };

  const total = (value) => (value === 'yellow' ? view.markers.yellow.count : 4);
  const values = [...new Set(open.filter((w) => w.kind !== 'red').map((w) => w.value))];
  const solo = values.find((v) => open.filter((w) => w.value === v).length === total(v) - (view.cut[v] ?? 0));
  if (solo) return { t: 'solo', value: solo };

  const sizes = [
    ...Array.from({ length: view.blue }, (_, i) => ({ value: i + 1, size: i + 1 })),
    ...view.markers.yellow.sizes.map((size) => ({ value: 'yellow', size })),
    ...view.markers.red.sizes.map((size) => ({ value: 'red', size })),
  ];
  // How many copies of a value can still be on closed wires of the others.
  const hidden = (value) => (value === 'red' ? view.markers.red.count
    : total(value) - (view.cut[value] ?? 0) - open.filter((w) => w.value === value).length);
  let best = null;
  for (const stand of view.stands.filter((s) => s.owner !== id)) {
    const known = stand.wires.map((w) => seenSize(w));
    stand.wires.forEach((wire, i) => {
      if (wire.cut) return;
      const low = known.slice(0, i).findLast((s) => s !== null) ?? 0;
      const high = known.slice(i + 1).find((s) => s !== null) ?? 99;
      const options = wire.info ? [{ value: wire.info }]
        : sizes.filter((o) => o.size >= low && o.size <= high && hidden(o.value) > 0);
      const sum = options.reduce((n, o) => n + hidden(o.value), 0);
      const danger = options.some((o) => o.value === 'red') ? 0.5 : 1;
      for (const value of values) {
        if (!options.some((o) => o.value === value)) continue;
        const chance = (wire.info ? 1 : hidden(value) / sum) * danger;
        if (!best || chance > best.chance) best = { chance, value, wire: wire.id };
      }
    });
  }
  return { t: 'cut', value: best.value, wires: [best.wire] };
}

test('people can play it', (t) => {
  for (const relaxed of [false, true]) {
    for (const n of [2, 3, 4, 5]) {
      const wins = [1, 2, 4, 8].map((mission) => {
        let won = 0;
        for (let game = 0; game < 40; game++) {
          const random = seeded(game + n * 100);
          const ids = PEOPLE.slice(0, n);
          const end = playOut({
            rules, ids, random, think, state: rules.newGame({ players: ids, mission, relaxed, random }),
            isOver: (s) => s.phase === 'over',
          });
          won += end.won;
        }
        return won;
      });
      report(t, `${n} players${relaxed ? ', relaxed' : ''}: missions 1, 2, 4 and 9 won ${wins.join(', ')} of 40 times`);
      assert.ok(wins[0] > 20);
    }
  }
});
