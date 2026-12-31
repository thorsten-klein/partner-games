// Computer players in the word games.
import test from 'node:test';
import { IDS, mean, run, share } from './bots-helper.js';
import { WORDS } from './words.js';

const next = (phase) => (view, id) => (view.phase === phase && id === IDS[0] ? { action: { t: 'next' } } : null);

test('Landmarks', async (t) => {
  for (const [lang, mode] of [['en', 'standard'], ['de', 'hard']]) {
    await run(t, 'landmarks', {
      counts: [2, 4], games: 12, create: (r, players, random) => r.newGame({ players, guide: players[0], mode, lang, words: WORDS[lang], random }),
      note: (list) => `${lang} ${mode}: ${share(list, (s) => s.result.won)} won, ${mean(list, (s) => s.found.treasure)} treasures`,
    });
  }
});
test('Codenames Duet', async (t) => {
  for (const lang of ['en', 'big']) {
    await run(t, 'duet', {
      counts: [2, 4], games: 12, create: (r, players, random) => r.newGame({ players, words: WORDS[lang], random }),
      note: (list) => `${lang}: ${share(list, (s) => s.won)} won, ${mean(list, (s) => s.found.filter(Boolean).length)} of 15 agents`,
    });
  }
});
test('Just One', async (t) => {
  for (const lang of ['en', 'de']) {
    await run(t, 'justone', {
      counts: [3, 5], games: 8, human: next('result'), create: (r, players, random) => r.newGame({ players, words: WORDS[lang], random }),
      note: (list) => `${lang}: ${mean(list, (s) => s.score)} of 13 points`,
    });
  }
});
test('So Kleever', async (t) => {
  for (const [lang, size] of [['en', 4], ['big', 6]]) {
    await run(t, 'sokleever', {
      counts: [3], games: 4, human: next('show'), create: (r, players, random) => r.newGame({ players, size, words: WORDS[lang], random }),
      note: (list) => `${lang}, ${size} cards: ${mean(list, (s) => s.score / 3)} of ${size + 2} points per clover`,
    });
  }
});
test('Belratti', (t) => run(t, 'belratti', {
  counts: [3, 4, 6], games: 12, human: next('show'), create: (r, players, random) => r.newGame({ players, pictures: 192, random }),
  note: (list) => `${mean(list, (s) => s.team)} pictures, ${share(list, (s) => s.team >= 15)} won, ${mean(list, (s) => s.round)} rounds`,
}));
