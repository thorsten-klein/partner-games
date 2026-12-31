// Lets computer players play many games, for the tests.
import { seeded } from './random.js';
import { botsPlay, report } from './testplay.js';

export const IDS = ['bot-a', 'bot-b', 'bot-c', 'bot-d', 'bot-e', 'bot-f'];

// Plays `games` games for each number of players and returns the end states.
export async function run(t, id, { counts, games = 20, create, human, note }) {
  const [rules, bot] = await Promise.all([import(`../${id}/rules.js`), import(`../${id}/bot.js`)]);
  const { isOver = (state) => state.phase === 'over' } = await import(`../${id}/game.js`).catch(() => ({}));
  const all = {};
  for (const n of counts) {
    all[n] = [];
    for (let i = 0; i < games; i++) {
      const random = seeded(i * 31 + n);
      const ids = IDS.slice(0, n);
      all[n].push(botsPlay({ rules, bot, ids, random, human, isOver, state: create(rules, ids, random) }).state);
    }
    report(t, `${id}, ${n} players: ${note(all[n])}`);
  }
  return all;
}
export const share = (list, test) => `${list.filter(test).length} of ${list.length}`;
export const mean = (list, get) => (list.reduce((sum, x) => sum + get(x), 0) / list.length).toFixed(1);
export const nextRound = (view, id) => (view.phase === 'reveal' && id === IDS[0] ? { action: { t: 'next' } } : null);
