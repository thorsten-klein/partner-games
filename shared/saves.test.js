import test from 'node:test';
import assert from 'node:assert/strict';
import { keepGame, listGames, matchSeats, packGame, resultText, swapIds, unpackGame } from './saves.js';
import * as hanabi from '../hanabi/rules.js';
import { seeded } from './random.js';

// Works like localStorage, with little room.
function fakeStore(room = Infinity) {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i],
    getItem: (key) => map.get(key) ?? null,
    removeItem: (key) => map.delete(key),
    setItem(key, value) {
      const used = [...map].reduce((n, [k, v]) => n + (k === key ? 0 : v.length), 0);
      if (used + value.length > room) throw new Error('full');
      map.set(key, value);
    },
  };
}

test('a new player takes over the place of someone who left', () => {
  const game = hanabi.newGame({ players: ['ana', 'ben'], random: seeded(1) });
  const next = swapIds(game, { ana: 'cem' });
  assert.deepEqual(next.players, ['cem', 'ben']);
  assert.deepEqual(next.hands.cem, game.hands.ana);
  assert.equal(hanabi.act(next, 'cem', { t: 'play', card: next.hands.cem[0].id }), null);
  assert.ok(!JSON.stringify(next).includes('ana'));
});

test('two players can swap places', () => {
  assert.deepEqual(swapIds({ ana: 1, ben: ['ana'] }, { ana: 'ben', ben: 'ana' }), { ben: 1, ana: ['ben'] });
});

test('places go to the same person, then the same name, then anyone', () => {
  const seats = [{ id: 'host', name: 'Ana' }, { id: 'b1', name: 'Ben' }, { id: 'c1', name: 'Cem' }];
  assert.deepEqual(matchSeats(seats, [{ id: 'host', name: 'Ben' }, { id: 'c1', name: 'New' }]), { host: null, b1: 'host', c1: 'c1' });
  assert.deepEqual(matchSeats(seats, [{ id: 'host', name: 'Dia' }, { id: 'x', name: 'Eva' }]), { host: 'host', b1: 'x', c1: null });
});

test('a game can be sent as a file', () => {
  const entry = { gameId: 'hanabi', game: { a: 1 }, options: {}, over: false, time: 5, players: [{ id: 'a', name: 'Ana' }] };
  assert.deepEqual(unpackGame(packGame(entry), ['hanabi']), entry);
  for (const text of ['', 'x', '{}', '[]', 'null', packGame({ ...entry, gameId: 'chess' }), packGame({ ...entry, players: [] })]) {
    assert.throws(() => unpackGame(text, ['hanabi']), /^Error: (This|The players)/, text);
  }
});

test('the history makes room by dropping the oldest game', () => {
  const store = fakeStore(400);
  for (let i = 1; i <= 6; i++) keepGame({ id: `g${i}`, time: i, gameId: 'mind', game: 'x'.repeat(60) }, store);
  const ids = listGames(store).map((g) => g.id);
  assert.equal(ids[0], 'g6');
  assert.ok(ids.length < 6 && !ids.includes('g1'));
});

test('the history says how a game went', () => {
  assert.equal(resultText({ won: true }, true), 'Won');
  assert.equal(resultText({ score: 9 }, true), '9 points');
  assert.equal(resultText({ won: false }, false), 'Not finished');
});
