import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { CARDS, MODULES, SETS, PEOPLE, TOOLS } from './cards.js';
import { seeded } from '../shared/random.js';
import { PEOPLE as NAMES, playOut, report } from '../shared/testplay.js';

const start = (players = ['ana', 'ben']) => rules.newGame({ players, random: seeded(2) });
const id = (name) => CARDS.findIndex((c) => c.name === name);
const kind = (name) => PEOPLE.findIndex((p) => p.name === name);
// Puts open cards in front of the players.
function face(state, cards) {
  state.phase = 'face';
  state.table = Object.fromEntries(Object.entries(cards).map(([p, name]) =>
    [p, { card: id(name), done: false, help: null, used: {}, hurt: 0, heal: 0, craft: 0 }]));
}

test('all pick at the same time, and only see the backs', () => {
  const state = start();
  const view = rules.viewFor(state, 'ana');
  assert.equal(view.backs.length, 3);
  assert.ok(!view.pile && typeof view.decks.ana === 'number');
  rules.act(state, 'ana', { t: 'pick', i: 1 });
  assert.equal(rules.viewFor(state, 'ben').table.ana.card, undefined);
  rules.act(state, 'ana', { t: 'undo' });
  assert.equal(rules.act(state, 'ana', { t: 'pick', i: 0 }), null);
  rules.act(state, 'ben', { t: 'pick', i: 0 });
  assert.equal(state.phase, 'face');
});

test('friends and tools help with hard cards', () => {
  const state = start();
  state.groups = { ana: [{ kind: kind('Hunter'), wounds: 0 }], ben: [{ kind: kind('Runner'), wounds: 0 }] };
  state.tools = { ana: { spear: 1 }, ben: {} };
  face(state, { ana: 'Mammoth', ben: 'Berries' });
  assert.match(rules.act(state, 'ana', { t: 'do', option: 0 }), /skills/);
  state.groups.ben.push({ kind: kind('Fighter'), wounds: 0 });
  rules.act(state, 'ben', { t: 'help', who: 'ana' });
  rules.act(state, 'ana', { t: 'tool', tool: 'spear' });
  assert.equal(rules.strength(state, 'ana').might, 6);
  state.decks.ana = [id('Berries')];
  assert.equal(rules.act(state, 'ana', { t: 'do', option: 0 }), null);
  assert.deepEqual([state.paint, state.tools.ana.spear, state.table.ben?.done ?? true], [1, 0, true]);
  assert.ok(!state.pile.includes(id('Mammoth')), 'it leaves the game');
});

test('a danger cannot be ignored, but a talisman helps', () => {
  const state = start();
  face(state, { ana: 'Wolf', ben: 'Berries' });
  assert.match(rules.act(state, 'ana', { t: 'skip' }), /ignore/);
  assert.match(rules.act(state, 'ana', { t: 'help', who: 'ben' }), /danger/);
  state.tools.ana = { charm: 1 };
  assert.equal(rules.act(state, 'ana', { t: 'charm' }), null);
  assert.ok(state.table.ana.done);
});

test('too many wounds are deadly, and bring a skull', () => {
  const state = start();
  state.groups.ana = [{ kind: kind('Elder'), wounds: 1 }];
  face(state, { ana: 'Wolf', ben: 'Berries' });
  rules.act(state, 'ana', { t: 'do', option: 1 });
  assert.equal(state.table.ana.hurt, 1);
  rules.act(state, 'ana', { t: 'hurt', person: 0 });
  assert.deepEqual([state.skulls, state.groups.ana.length], [1, 1], 'a new person joins an empty group');
});

test('discarding a danger hurts', () => {
  const state = start();
  state.decks.ana = [id('Snake'), id('Berries')];
  face(state, { ana: 'Berries', ben: 'Berries' });
  rules.act(state, 'ana', { t: 'do', option: 1 });
  assert.equal(state.table.ana.hurt, 1);
});

test('at night all eat, and the tribe pays for its tasks', () => {
  const state = start();
  state.camp = { food: 3, wood: 0, stone: 1, fur: 0 };
  rules.act(state, 'ana', { t: 'sleep' });
  rules.act(state, 'ben', { t: 'sleep' });
  assert.deepEqual([state.phase, state.hungry, state.skulls], ['night', 1, 1]);
  assert.match(rules.act(state, 'ana', { t: 'morning' }), /tasks/);
  assert.match(rules.act(state, 'ana', { t: 'bill', i: 0, pay: true }), /enough/);
  rules.act(state, 'ana', { t: 'bill', i: 0, pay: false });
  rules.act(state, 'ben', { t: 'bill', i: 1, pay: true });
  rules.act(state, 'ben', { t: 'morning' });
  assert.deepEqual([state.day, state.phase, state.skulls, state.camp.stone], [2, 'pick', 2, 0]);
});

test('the others can go on when a group leaves', () => {
  const state = start(['ana', 'ben', 'cem']);
  rules.act(state, 'ana', { t: 'pick', i: 0 });
  rules.act(state, 'ben', { t: 'pick', i: 0 });
  rules.removePlayer(state, 'cem');
  assert.equal(state.phase, 'face');
});

test('healing ends when the last person with a wound dies', () => {
  const state = start(['ana']);
  state.phase = 'face';
  state.groups.ana = [{ kind: 2, wounds: 1 }, { kind: 1, wounds: 0 }]; // a fighter with one heart
  state.table.ana = { card: 0, done: true, help: null, used: {}, hurt: 1, heal: 1, craft: 0 };
  assert.equal(rules.act(state, 'ana', { t: 'hurt', person: 0 }), null);
  assert.equal(state.skulls, 1);
  assert.notEqual(state.phase, 'face', 'the game goes on');
});

test('packs can be mixed freely', () => {
  const all = Object.keys(MODULES);
  for (const packs of [['fever'], ['coast', 'volcano', 'wolves'], all]) {
    const state = rules.newGame({ players: ['ana', 'ben'], packs, random: seeded(3) });
    assert.deepEqual([...state.modules].sort(), [...packs].sort());
    const cards = [...Object.values(state.decks).flat()];
    for (const id of all) assert.equal(SETS[id].every((c) => cards.includes(c) || state.river.includes(c) || state.dreams.includes(c)), packs.includes(id), id);
    assert.ok(packs.every((id) => MODULES[id].cards.filter((c) => c.options.some((o) => o.gain?.paint)).length >= 2), 'pictures in each pack');
  }
  // Nothing useful picked: the first story.
  assert.deepEqual(rules.newGame({ players: ['ana'], packs: ['nothing'], random: seeded(3) }).modules, rules.LEVELS[1]);
});

test('people can play it', (t) => {
  const mixes = [rules.LEVELS[1], rules.LEVELS[4], ['coast', 'fever'], ['volcano', 'neighbors'], ['fever'], ['coast', 'volcano', 'wolves'], Object.keys(MODULES)];
  for (const packs of mixes) for (const n of [2, 3, 4]) {
    let wins = 0; let days = 0;
    for (let game = 0; game < 60; game++) {
      const random = seeded(game + n * 100);
      const players = NAMES.slice(0, n);
      const worth = (view, o) => {
        const g = { ...o.gain };
        const hungry = view.camp.food < rules.people(view) + 3;
        return (g.paint ?? 0) * 30 + (g.food ?? 0) * (hungry ? 2 : 0.5) + ((g.wood ?? 0) + (g.stone ?? 0)) * 1.2 + (g.fur ?? 0) * 0.5
          + (g.person ?? 0) * 3 + (g.idea ?? 0) * 2 + (g.dream ?? 0) * 3 + (g.craft ?? 0) * (view.camp.wood ? 2 : 0) - (o.discard ?? 0) * 0.8
          - Object.values(o.cost ?? {}).reduce((a, b) => a + b, 0) * 0.8 - (o.lose?.wound ?? 0) * 4;
      };
      const think = (view, me) => {
        if (view.phase === 'pick') {
          if (view.table[me] || !view.backs.length) return null;
          const order = ['dream', 'camp', 'mountain', 'forest', 'river', 'danger'];
          return { t: 'pick', i: view.backs.map((b, i) => [order.indexOf(b) + random() * 2, i]).sort((a, b) => a[0] - b[0])[0][1] };
        }
        if (view.phase === 'night') {
          const i = view.bills.findIndex((b) => b.paid === null);
          return i < 0 ? { t: 'morning' } : { t: 'bill', i, pay: rules.canPayBill(view, view.bills[i].module) };
        }
        const seat = view.table[me];
        if (!seat) return null;
        const group = view.groups[me];
        const left = (p) => PEOPLE[p.kind].hearts - p.wounds;
        if (seat.hurt) return { t: 'hurt', person: group.map((p, i) => [left(p), i]).sort((a, b) => b[0] - a[0])[0][1] };
        if (seat.heal) return { t: 'heal', person: group.findIndex((p) => p.wounds) };
        if (seat.craft) {
          const tool = ['bow', 'axe', 'spear', 'lamp', 'torch', 'needle'].find((x) => view.recipes.includes(x) && Object.entries(TOOLS[x].cost).every(([s, k]) => view.camp[s] >= k));
          return tool ? { t: 'craft', tool } : { t: 'enough' };
        }
        if (seat.done || seat.help) return null;
        const { options, danger } = CARDS[seat.card];
        // Can a card with a picture work with a tool or a friend?
        const big = options.find((o) => o.gain?.paint || (danger && o.need));
        if (big && rules.blocked(view, me, big) === 'You need more skills.') {
          const have = rules.strength(view, me);
          const [skill] = Object.entries(big.need).find(([s, k]) => have[s] < k);
          const tool = Object.keys(view.tools[me]).find((x) => view.tools[me][x] > (seat.used[x] ?? 0) && TOOLS[x].adds[skill]);
          if (tool) return { t: 'tool', tool };
        }
        // Friends first look if somebody has a picture.
        const friend = Object.keys(view.table).find((p) => p !== me && !view.table[p].done && !view.table[p].help
          && CARDS[view.table[p].card].options.some((o) => o.gain?.paint && rules.blocked(view, p, o) === 'You need more skills.'));
        if (friend && !danger && !big && !rules.helpersOf(view, me).length) return { t: 'help', who: friend };
        const waits = big?.gain?.paint && Object.keys(view.table).some((p) => p !== me && !view.table[p].done && !view.table[p].help);
        if (waits && rules.blocked(view, me, big) && random() < 0.9 && Object.keys(view.table).some((p) => p !== me && !view.table[p].done && !view.table[p].help && !CARDS[view.table[p].card].options.some((o) => o.gain?.paint))) return null;
        const fine = options.map((o, i) => [rules.blocked(view, me, o) ? -99 : worth(view, o), i]).sort((a, b) => b[0] - a[0])[0];
        if (danger && view.tools[me].charm && fine[0] < 0) return { t: 'charm' };
        return fine[0] < 0 && !danger ? { t: 'skip' } : { t: 'do', option: fine[1] };
      };
      const end = playOut({ rules, state: rules.newGame({ players, packs, random }), ids: players, random, think, isOver: (s) => s.phase === 'over' });
      wins += end.won; days += end.day;
    }
    report(t, `${packs.join(' + ')}, ${n} players: ${wins} of 60 won, ${(days / 60).toFixed(1)} days`);
  }
});
