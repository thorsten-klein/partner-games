// Extra help: each window must work at every moment of a game, and say nothing that is secret.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../games.js';
import { IDS } from './bots-helper.js';
import { ON_OFF, extraData, extrasOf, switches, waits } from './extras.js';
import { seeded } from './random.js';
import { botsPlay } from './testplay.js';
import { SETUP, human } from './story.test.js';
import { strength } from '../gang/extras.js';

for (const [name, [ids, more]] of Object.entries(SETUP)) {
  test(name, async () => {
    const [rules, bot, game] = await Promise.all(['rules', 'bot', 'game'].map((part) => import(`../${name}/${part}.js`)
      .catch((error) => { if (part !== 'rules') throw error; return import('./judge.js'); })));
    assert.ok(game.extras?.length, 'has extra help');
    const on = Object.fromEntries(switches(game).map((s) => [s.name, 'on']));
    const players = ids.map((id) => ({ id, name: id.toUpperCase() }));
    let waited = 0;
    const look = (state) => {
      const view = (id) => ({ me: id, players, game: game.viewFor(state, id) });
      if (!game.isOver(state) && ids.some((id) => waits(game, game.viewFor(state, id), id))) waited += 1;
      for (const id of [...ids, 'guest']) {
        const data = extraData(game, structuredClone(state), on, id);
        for (const extra of game.extras) {
          const { text } = extra.draw(view(id), data[extra.name]);
          assert.ok(text.replace(/<[^>]*>/g, '').trim() && !/undefined|NaN|Someone|\[object/.test(text), `${extra.name}: ${text}`);
        }
      }
    };
    const random = seeded(5);
    let n = 0;
    const watched = { ...rules, act(state, ...rest) { const error = rules.act(state, ...rest); if (!error && n++ % 5 === 0) look(state); return error; } };
    const { state } = botsPlay({ rules: watched, bot, ids, random, human, isOver: game.isOver, state: rules.newGame({ players: ids, random, ...more }) });
    look(state);
    assert.ok(waited > 0, 'somebody has to act');
  });
}

test('each game has own switches, all off at first', async () => {
  for (const { id } of GAMES.filter((g) => g.id !== 'landmarks')) {
    const game = await import(`../${id}/game.js`);
    const names = [...game.options, ...switches(game)].map((o) => o.name);
    assert.equal(new Set(names).size, names.length, id);
    assert.ok(extrasOf(game).length > 1, id);
    for (const s of switches(game)) assert.equal(s.choices, ON_OFF);
  }
});

test('The Game: the open cards are all that nobody played', async () => {
  const { act, newGame } = await import('../thegame/rules.js');
  const { extras: [rest] } = await import('../thegame/game.js');
  const state = newGame({ players: ['a', 'b'], random: seeded(1) });
  assert.equal(rest.data(state).length, 98);
  const card = state.hands.a[0];
  assert.equal(act(state, 'a', { t: 'play', card, pile: 0 }), null);
  assert.ok(!rest.data(state).includes(card));
});

test('Hanabi: the own hand counts as not seen', async () => {
  const { newGame } = await import('../hanabi/rules.js');
  const { extras: [rest] } = await import('../hanabi/game.js');
  const state = newGame({ players: ['a', 'b'], random: seeded(1) });
  const sum = (id) => Object.values(rest.data(state, id)).flat().reduce((a, b) => a + b, 0);
  assert.equal(sum('a'), 45);
  assert.equal(sum('guest'), 50);
});

test('The Gang: aces are strong', () => {
  const card = (rank, suit) => ({ rank, suit });
  assert.ok(strength([card(14, 'heart'), card(14, 'club')], []) > 0.95);
  assert.ok(strength([card(2, 'heart'), card(3, 'club')], []) < 0.1);
});

test('rules that change in a game', async () => {
  const gang = await import('../gang/game.js');
  const alarms = gang.options.find((o) => o.name === 'alarms');
  const state = { alarms: 2, maxAlarms: 3 };
  assert.equal(alarms.live(state, '2'), false); // too late
  alarms.live(state, '5');
  assert.equal(state.maxAlarms, 5);
});
