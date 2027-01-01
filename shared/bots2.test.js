// More computer players. Slow ones have their own file, so files run side by side.
import test from 'node:test';
import { mean, nextRound, run, share } from './bots-helper.js';

test('Kompromat', (t) => run(t, 'kompromat', {
  counts: [2], games: 30, human: nextRound, create: (r, players, random) => r.newGame({ players, random }),
  note: (list) => `${share(list, (s) => s.reason === 'fame')} ended by notoriety`,
}));
test('Sky Team', async (t) => {
  for (const airport of [1, 4]) {
    await run(t, 'skyteam', {
      counts: [2], games: 40, create: (r, [pilot, copilot], random) => r.newGame({ pilot, copilot, airport, random }),
      note: (list) => `airport ${airport}: ${share(list, (s) => s.won)} landed ${JSON.stringify(list.reduce((m, s) => ({ ...m, [s.reason]: (m[s.reason] ?? 0) + 1 }), {}))}`,
    });
  }
});
test('Paleo', async (t) => {
  const night = (canPayBill) => (view, id) => {
    if (view.phase !== 'night' || id !== 'bot-a') return null;
    const i = view.bills.findIndex((b) => b.paid === null);
    return { action: i < 0 ? { t: 'morning' } : { t: 'bill', i, pay: canPayBill(view, view.bills[i].module) } };
  };
  const { canPayBill } = await import('../paleo/rules.js');
  for (const packs of [['wolves', 'mammothbone'], ['herd', 'winter'], ['coast', 'fever'], ['volcano', 'neighbors'], ['coast', 'volcano', 'neighbors', 'fever'],
    ['valley', 'nextstep'], ['heroes', 'wideriver'], ['whitehands', 'beast'], ['birds', 'initiation'], ['nightfall', 'jungle'], ['blackrock', 'dreamland'], ['firegod', 'whale'], ['caves', 'spark']]) {
    await run(t, 'paleo', {
      counts: [2, 4], games: 20, human: night(canPayBill), create: (r, players, random) => r.newGame({ players, packs, random }),
      note: (list) => `${packs.join(' + ')}: ${share(list, (s) => s.won)} won`,
    });
  }
});
test('Targi', (t) => run(t, 'targi', {
  counts: [2], games: 40, create: (r, players, random) => r.newGame({ players, random }),
  note: (list) => `${mean(list, (s) => (s.result.scores['bot-a'].total + s.result.scores['bot-b'].total) / 2)} points, ${mean(list, (s) => Object.values(s.rows).flat(2).length / 2)} cards, ${mean(list, (s) => s.round)} rounds`,
}));
test('Bomb Busters', async (t) => {
  for (const [mission, games] of [[1, 20], [5, 12], [10, 8]]) {
    await run(t, 'bombbusters', {
      counts: [2, 3, 5], games, create: (r, players, random) => r.newGame({ players, mission, random }),
      note: (list) => `mission ${mission}: ${share(list, (s) => s.won)} won`,
    });
  }
});
