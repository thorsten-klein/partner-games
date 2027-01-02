// Computer players in the picture games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, mean, run, share } from './bots-helper.js';
import { hasArt } from './art.js';
import { lookOf as dixit } from '../dixit/themes/index.js';
import { lookOf as mysterium } from '../mysterium/themes/index.js';

const next = (phase) => (view, id) => (view.phase === phase && id === IDS[0] ? { action: { t: 'next' } } : null);

for (const theme of ['drawn', 'dreamland']) {
  test(`Dixit, ${theme}`, async (t) => {
    let [found, votes] = [0, 0];
    const human = (view, id) => {
      if (view.phase === 'show' && id === IDS[0]) {
        const right = view.table.findIndex((c) => c.by === view.teller);
        for (const vote of Object.values(view.votes)) { votes += 1; found += vote === right; }
      }
      return next('show')(view, id);
    };
    await run(t, 'dixit', {
      counts: [3, 5], games: 12, human, create: (r, players, random) => r.newGame({ players, theme, pictures: dixit({ theme }).count, random }),
      note: (list) => `${theme}: ${mean(list, (s) => s.round)} rounds, winner ${mean(list, (s) => Math.max(...Object.values(s.points)))} points`,
    });
    t.diagnostic(`${theme}: ${found} of ${votes} votes are right`);
    assert.ok(found / votes > 0.4, 'better than guessing');
  });
}
for (const theme of ['drawn', 'dreamland']) {
  test(`Dixit with two players, ${theme}`, async (t) => {
    const all = await run(t, 'dixit', {
      counts: [2], games: 20, human: next('show'), create: (r, players, random) => r.newGame({ players, theme, pictures: dixit({ theme }).count, random }),
      note: (list) => `${theme}: ${share(list, (s) => s.won)} won, ${mean(list, (s) => s.race.team)} to ${mean(list, (s) => s.race.ghost)} points`,
    });
    const won = all[2].filter((s) => s.won).length;
    assert.ok(won > 3 && won < 19, 'not too hard, and not too easy');
  });
}
for (const theme of ['drawn', 'manor']) {
  for (const extra of [1, 4]) {
    test(`Mysterium, ${theme}, ${extra} more cards`, async (t) => {
      const { sizes, visions } = mysterium({ theme });
      const all = await run(t, 'mysterium', {
        counts: [2, 4], games: 12, human: next('morning'), create: (r, players, random) => r.newGame({ ghost: players[0], players, theme, sizes, pictures: visions, extra, random }),
        note: (list) => `${theme}, ${extra} more cards: ${share(list, (s) => s.won)} won, ${share(list, (s) => s.reason === 'time')} out of time`,
      });
      if (extra === 1) assert.ok(Object.values(all).every((list) => list.filter((s) => s.won).length >= 5), 'they win often enough');
    });
  }
}
test('Ultraviolet', async (t) => {
  for (const lang of ['en', 'de']) {
    await run(t, 'ultraviolet', {
      counts: [3], games: 4, human: next('show'), create: (r, players, random) => r.newGame({ players, lang, random }),
      note: (list) => `${lang}: ${mean(list, (s) => (s.parts / s.asked) * 100)} % of the parts right`,
    });
  }
});
for (const id of ['darkcards']) {
  test(id, async (t) => {
    globalThis.navigator ??= { language: 'en' };
    const game = await import(`../${id}/game.js`);
    const rules = await import('./judge.js');
    const { CARDS } = await import(`../${id}/cards.js`);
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
      // Two players with Mr. Random. Computer players do not know what is funny, so he wins often.
      const two = Array.from({ length: 40 }, (_, i) => botsPlay({ rules, bot: { think }, ids: IDS.slice(0, 2), random: seeded(i), human: next('show'), isOver: game.isOver,
        state: rules.newGame({ ...CARDS[lang], players: IDS.slice(0, 2), random: seeded(i) }) }).state);
      const lost = two.filter((s) => s.points.random === 10).length;
      t.diagnostic(`${id} ${lang}, 2 players: Mr. Random wins ${lost} of 40 games, ${mean(two, (s) => s.points.random)} points`);
      assert.ok(lost > 2 && lost < 38);
    }
  });
}
