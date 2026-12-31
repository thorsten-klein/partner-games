// Computer players try the harder variants. A wrong move fails the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mean, run, share } from './bots-helper.js';

test('Hanabi with rainbow cards', async (t) => {
  await run(t, 'hanabi', {
    counts: [2, 4], games: 12, create: (r, players, random) => r.newGame({ players, rainbow: true, random }),
    note: (list) => `${mean(list, (s) => Object.values(s.fires).reduce((a, b) => a + b))} of 30`,
  });
});
test('The Mind, face down', async (t) => {
  await run(t, 'mind', {
    counts: [2, 4], games: 8, create: (r, players, random) => r.newGame({ players, blind: true, random }),
    note: (list) => `${share(list, (s) => s.won)} won`,
  });
  const r = await import('../mind/rules.js');
  const state = r.newGame({ players: ['a', 'b'], blind: true });
  Object.assign(state, { phase: 'play', hands: { a: [50], b: [20] } });
  r.act(state, 'a', { t: 'play' });
  assert.deepEqual(r.viewFor(state, 'b').pile, [null]);
  assert.ok(!JSON.stringify(r.viewFor(state, 'b')).includes('50'));
  r.act(state, 'b', { t: 'play' });
  assert.deepEqual(state.news.wrong, [20]);
  assert.equal(state.lives, 1);
});
test('Bomb Busters, new missions', async (t) => {
  for (const mission of [11, 12, 14, 16]) {
    await run(t, 'bombbusters', {
      counts: [3], games: 5, create: (r, players, random) => r.newGame({ players, mission, random }),
      note: (list) => `mission ${mission}: ${share(list, (s) => s.won)} won`,
    });
  }
});
test('Sky Team with fuel', async (t) => {
  const { AIRPORTS } = await import('../skyteam/rules.js');
  for (const [i, { more, traffic }] of AIRPORTS.entries()) {
    if (!more && !traffic) continue;
    const all = await run(t, 'skyteam', {
      counts: [2], games: Number(process.env.GAMES ?? 12), create: (r, [pilot, copilot], random) => r.newGame({ pilot, copilot, airport: i + 1, rerolls: 1, random }),
      note: (list) => `airport ${i + 1} ${more ?? ''}: ${share(list, (s) => s.won)} landed, ${JSON.stringify(list.reduce((sum, s) => ({ ...sum, [s.reason]: (sum[s.reason] ?? 0) + 1 }), {}))}`,
    });
    if (i === 5) assert.ok(all[2].some((s) => s.won), 'it can be won');
  }
});
