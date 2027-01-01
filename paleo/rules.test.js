import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { think } from './bot.js';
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

test('a player can ask for help, and takes it back', () => {
  const state = start();
  face(state, { ana: 'Deer', ben: 'Berries' });
  state.groups.ana = [{ kind: kind('Weaver'), wounds: 0 }];
  state.groups.ben = [{ kind: kind('Fighter'), wounds: 0 }];
  assert.match(rules.act(state, 'ben', { t: 'ask', option: 0 }), /do not need/);
  assert.equal(rules.act(state, 'ana', { t: 'ask', option: 0, to: Object.keys(state.table) }), null);
  assert.deepEqual(rules.missing(state, 'ana', rules.asked(state, 'ana')), { might: 2 });
  rules.act(state, 'ana', { t: 'ask', option: null });
  assert.equal(rules.asked(state, 'ana'), null);
  rules.act(state, 'ana', { t: 'ask', option: 0, to: Object.keys(state.table) });
  assert.ok(rules.asksMe(state, 'ana', 'ben'));
  assert.match(rules.act(state, 'ana', { t: 'ask', option: 0, to: ['nobody'] }), /cannot come/);
  rules.act(state, 'ben', { t: 'help', who: 'ana' });
  assert.equal(rules.asked(state, 'ana'), null); // now it is enough
});

test('a computer player waits for people, and comes when they ask', () => {
  const state = start(['ana', 'bot']);
  face(state, { ana: 'Deer', bot: 'Berries' });
  state.groups.ana = [{ kind: kind('Weaver'), wounds: 0 }];
  state.groups.bot = [{ kind: kind('Runner'), wounds: 0 }];
  state.tools.bot = { spear: 1 };
  const memory = {};
  const idea = (now) => think(rules.viewFor(state, 'bot'), 'bot', { memory, now, bots: ['bot'], nameOf: (x) => x });
  assert.deepEqual(idea(900).action, { t: 'offer', on: true });
  rules.act(state, 'bot', { t: 'offer', on: true });
  assert.ok(rules.offers(state, 'bot'));
  assert.ok(idea(1000).wait > 50000);
  assert.equal(idea(70000).action.t, 'do'); // not forever
  rules.act(state, 'ana', { t: 'ask', option: 0, to: Object.keys(state.table) });
  const { action } = idea(2000);
  assert.deepEqual(action, { t: 'help', who: 'ana' });
  rules.act(state, 'bot', action);
  assert.deepEqual(idea(3000).action, { t: 'tool', tool: 'spear' });
  rules.act(state, 'bot', { t: 'tool', tool: 'spear' });
  assert.equal(rules.act(state, 'ana', { t: 'do', option: 0 }), null);
  // Without the right people it says so, once, and plays on.
  face(state, { ana: 'Deer', bot: 'Berries' });
  state.groups.bot = [{ kind: kind('Weaver'), wounds: 0 }];
  state.tools.bot = {};
  rules.act(state, 'ana', { t: 'ask', option: 0, to: Object.keys(state.table) });
  const no = idea(4000);
  assert.match(no.say[0], /cannot help/);
  assert.equal(rules.act(state, 'bot', no.action), null);
  assert.equal(state.table.ana.ask.to.bot, 'no');
  assert.equal(idea(5000).action.t, 'do');
});

test('an action only happens when all accept it, if the setting is on', () => {
  const state = rules.newGame({ players: ['ana', 'ben', 'bot'], confirm: true, random: seeded(2) });
  const food = state.camp.food;
  const vote = (id, yes, key = 'do0') => rules.act(state, id, { t: 'vote', who: 'ana', key, yes });
  face(state, { ana: 'Berries', ben: 'Berries' });
  assert.equal(rules.act(state, 'ana', { t: 'do', option: 0 }), null);
  assert.equal(state.camp.food, food); // only a plan
  assert.deepEqual(rules.votesLeft(state, 'ana'), ['ben', 'bot']); // also who sleeps
  assert.match(vote('ana', true), /not work/);
  assert.match(vote('ben', true, 'do1'), /new one/);
  vote('ben', false);
  assert.deepEqual([state.table.ana.plan, state.table.ana.declined.by], [null, 'ben']);
  rules.act(state, 'ana', { t: 'do', option: 0 });
  vote('ben', true);
  const idea = think(rules.viewFor(state, 'bot'), 'bot', { memory: {} });
  assert.deepEqual(idea.action, { t: 'vote', who: 'ana', key: 'do0', yes: true });
  rules.act(state, 'bot', idea.action);
  assert.equal(state.camp.food, food + 2);
  assert.ok(state.table.ana.done);
  // Nobody waits for who left. And the setting can go off in the middle.
  rules.act(state, 'ben', { t: 'skip' });
  rules.act(state, 'ana', { t: 'vote', who: 'ben', key: 'skip', yes: true });
  rules.removePlayer(state, 'bot');
  assert.equal(state.phase, 'pick');
  face(state, { ana: 'Berries' });
  rules.act(state, 'ana', { t: 'do', option: 0 });
  assert.equal(state.phase, 'face');
  rules.setConfirm(state, false);
  assert.equal(state.phase, 'pick');
});

test('a computer player chooses something else when its plan is declined', () => {
  const state = rules.newGame({ players: ['ana', 'bot'], confirm: true, random: seeded(2) });
  face(state, { bot: 'Berries' });
  const idea = () => think(rules.viewFor(state, 'bot'), 'bot', { memory: {}, now: 1, nameOf: (x) => x }).action;
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const action = idea();
    seen.push(rules.planKey(action));
    assert.equal(rules.act(state, 'bot', action), null);
    assert.equal(think(rules.viewFor(state, 'bot'), 'bot', { memory: {}, now: 1, nameOf: (x) => x }), null); // it waits
    rules.act(state, 'ana', { t: 'vote', who: 'bot', key: seen.at(-1), yes: false });
  }
  assert.equal(new Set(seen).size, 3);
  assert.ok(idea()); // then it asks again
});

test('nobody offers help with an own danger, and a computer player asks who offers', () => {
  const state = start(['ana', 'bot']);
  face(state, { ana: 'Berries', bot: 'Wolf' });
  state.groups.bot = [{ kind: kind('Weaver'), wounds: 0 }];
  state.tools.bot = {};
  const idea = () => think(rules.viewFor(state, 'bot'), 'bot', { memory: {}, now: 1000, bots: ['bot'], nameOf: (x) => x }).action;
  assert.match(rules.act(state, 'bot', { t: 'offer', on: true }), /danger/);
  assert.equal(idea().t, 'do');
  rules.act(state, 'ana', { t: 'offer', on: true });
  assert.deepEqual(idea(), { t: 'ask', option: 0, to: ['ana'] });
  rules.act(state, 'bot', idea());
  rules.act(state, 'ana', { t: 'help', who: 'bot' });
  assert.equal(rules.offers(state, 'ana'), false);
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
