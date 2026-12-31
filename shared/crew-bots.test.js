import test from 'node:test';
import { run, share } from './bots-helper.js';

test('The Crew', async (t) => {
  for (const [mission, games] of [[1, 6], [5, 6], [9, 4]]) {
    await run(t, 'crew', {
      counts: [2, 4], games, create: (r, players, random) => r.newGame({ players, mission, random }),
      note: (list) => `mission ${mission}: ${share(list, (s) => s.won)} won`,
    });
  }
});
