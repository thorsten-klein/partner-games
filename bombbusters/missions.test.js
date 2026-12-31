// Computer players try all missions. A wrong move fails the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from './missions.js';
import { run, share } from '../shared/bots-helper.js';

const GAMES = Number(process.env.GAMES ?? 1);
const [from, to] = (process.env.PART ?? '1-42').split('-').map(Number);
MISSIONS.forEach((plan, i) => {
  if (i + 1 < from || i + 1 > to) return;
  test(`mission ${i + 1}`, async (t) => {
    const all = await run(t, 'bombbusters', {
      counts: [2, 3, 5].filter((n) => n >= (plan.min ?? 2)), games: GAMES,
      create: (r, players, random) => r.newGame({ players, mission: i + 1, relaxed: Boolean(process.env.EASY), random }),
      note: (list) => `mission ${i + 1}: ${share(list, (s) => s.won)} won, ${list.filter((s) => !s.won).map((s) => s.reason).join(' ')}`,
    });
    assert.ok(Object.values(all).flat().every((s) => s.phase === 'over'));
  });
});
