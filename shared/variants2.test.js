// Computer players try the harder variants. A wrong move fails the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, mean, nextRound, run, share } from './bots-helper.js';

test('The Gang with challenges', async (t) => {
  await run(t, 'gang', {
    counts: [2, 3, 5], games: 8, human: nextRound, create: (r, players, random) => r.newGame({ players, challenges: true, random }),
    note: (list) => `${share(list, (s) => s.vaults === 3)} won`,
  });
});
test('Belratti, Masterpieces', async (t) => {
  const { PAINTINGS } = await import('../belratti/paintings.js');
  const all = await run(t, 'belratti', {
    counts: [3, 4, 6], games: 8, human: (view, id) => (view.phase === 'show' && id === IDS[0] ? { action: { t: 'next' } } : null),
    create: (r, players, random) => r.newGame({ players, pictures: PAINTINGS, master: true, fakes: 3, random }),
    note: (list) => `${share(list, (s) => s.team === 3)} won, ${mean(list, (s) => s.round)} rounds`,
  });
  assert.ok(Object.values(all).flat().every((s) => s.round <= 5));
});
