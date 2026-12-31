// Computer players in the picture games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, mean, run, share } from './bots-helper.js';
import { hasArt } from './art.js';
import { DREAMS } from './dreams.js';

const next = (phase) => (view, id) => (view.phase === phase && id === IDS[0] ? { action: { t: 'next' } } : null);

test('Dixit', (t) => run(t, 'dixit', {
  counts: [3, 5], games: 12, human: next('show'), create: (r, players, random) => r.newGame({ players, pictures: DREAMS, random }),
  note: (list) => `${mean(list, (s) => s.round)} rounds, winner ${mean(list, (s) => Math.max(...Object.values(s.points)))} points`,
}));
test('Mysterium', async (t) => {
  for (const extra of [1, 4]) {
    await run(t, 'mysterium', {
      counts: [2, 4], games: 12, human: next('morning'), create: (r, players, random) => r.newGame({ ghost: players[0], players, pictures: DREAMS, extra, random }),
      note: (list) => `${extra} more cards: ${share(list, (s) => s.won)} won, ${share(list, (s) => s.reason === 'time')} out of time`,
    });
  }
});
test('Ultraviolet', async (t) => {
  for (const lang of ['en', 'de']) {
    await run(t, 'ultraviolet', {
      counts: [3], games: 4, human: next('show'), create: (r, players, random) => r.newGame({ players, lang, random }),
      note: (list) => `${lang}: ${mean(list, (s) => (s.parts / s.asked) * 100)} % of the parts right`,
    });
  }
});
for (const id of ['darkcards', 'memes']) {
  test(id, async (t) => {
    globalThis.navigator ??= { language: 'en' };
    const game = await import(`../${id}/game.js`);
    const rules = await import('./judge.js');
    const { think } = await import(`../${id}/bot.js`);
    const { botsPlay } = await import('./testplay.js');
    const { seeded } = await import('./random.js');
    for (const lang of ['en', 'de']) {
      const random = seeded(5);
      const ids = IDS.slice(0, 4);
      const state = game.create({ options: { lang, goal: 5, size: 7 }, players: ids });
      const end = botsPlay({ rules, bot: { think }, ids, random, human: next('show'), isOver: game.isOver, state });
      assert.equal(Math.max(...Object.values(end.state.points)), 5);
      t.diagnostic(`${id} ${lang}: ${end.state.round} rounds`);
    }
  });
}
