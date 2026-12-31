// Computer players play whole games. A wrong move fails the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mean, nextRound, run, share } from './bots-helper.js';

test('The Mind', async (t) => {
  const all = await run(t, 'mind', {
    counts: [2, 3, 4], games: 10, create: (r, players, random) => r.newGame({ players, random }),
    note: (list) => `${share(list, (s) => s.won)} won`,
  });
  assert.ok(Object.values(all).flat().every((s) => s.won), 'they count at the same speed');
});
test('The Gang', async (t) => {
  await run(t, 'gang', {
    counts: [3, 4, 6], games: 8, human: nextRound, create: (r, players, random) => r.newGame({ players, random }),
    note: (list) => `${share(list, (s) => s.vaults === 3)} won`,
  });
});
test('The Game', async (t) => {
  await run(t, 'thegame', {
    counts: [2, 3, 5], create: (r, players, random) => r.newGame({ players, random }),
    note: (list) => `${mean(list, (s) => s.deck.length + Object.values(s.hands).flat().length)} cards left`,
  });
});
test('Tippi Toppi', async (t) => {
  await run(t, 'tippitoppi', {
    counts: [2, 3, 4], games: 8, create: (r, players, random) => r.newGame({ players, random }),
    note: (list) => `${share(list, (s) => s.won)} won, ${mean(list, (s) => s.done)} tasks`,
  });
});
test('Hanabi', async (t) => {
  await run(t, 'hanabi', {
    counts: [2, 3, 4, 5], create: (r, players, random) => r.newGame({ players, random }),
    note: (list) => `${mean(list, (s) => Object.values(s.fires).reduce((a, b) => a + b))} points, ${mean(list, (s) => s.maxFuses - s.fuses)} mistakes`,
  });
});
