// The history of a game: computer players play, and each event must have a good text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS } from './bots-helper.js';
import { seeded } from './random.js';
import { keepStory } from './story.js';
import { botsPlay } from './testplay.js';
import { lookOf as dixit } from '../dixit/themes/index.js';
import { lookOf as mysterium } from '../mysterium/themes/index.js';
import { WORDS } from './words.js';
import { CARDS } from '../darkcards/cards.js';
import { PAINTINGS } from '../belratti/paintings.js';

const two = IDS.slice(0, 2);
const three = IDS.slice(0, 3);
const words = WORDS.en;
export const SETUP = {
  hanabi: [two], bombbusters: [two, { mission: 5 }], duet: [two, { words }], thegame: [three], tippitoppi: [three], gang: [three],
  skyteam: [two, { pilot: IDS[0], copilot: IDS[1], airport: 1 }], targi: [two], kompromat: [two], paleo: [two], adventure: [two], bandido: [two], bandida: [three, { mode: 'escape' }],
  justone: [three, { words }], sokleever: [three, { words }],
  dixit: [three, { theme: 'dreamland', pictures: dixit({ theme: 'dreamland' }).count }],
  mysterium: [three, { ghost: IDS[0], theme: 'manor', sizes: mysterium({ theme: 'manor' }).sizes, pictures: mysterium({ theme: 'manor' }).visions, extra: 2 }],
  belratti: [three, { pictures: PAINTINGS }], darkcards: [three, { ...CARDS.en }], ultraviolet: [three, { lang: 'en' }],
};
// Buttons that only people press.
export const human = (view, id) => {
  if (id !== IDS[0]) return null;
  if (['reveal', 'result', 'show', 'morning'].includes(view.phase)) return { action: { t: 'next' } };
  if (view.phase === 'night' && view.bills) {
    const i = view.bills.findIndex((b) => b.paid === null);
    return { action: i < 0 ? { t: 'morning' } : { t: 'bill', i, pay: false } };
  }
  return null;
};

for (const [name, [ids, more]] of Object.entries(SETUP)) {
  test(name, async () => {
    const [rules, bot, game] = await Promise.all(['rules', 'bot', 'game'].map((part) => import(`../${name}/${part}.js`)
      .catch((error) => { if (part !== 'rules') throw error; return import('./judge.js'); })));
    const random = seeded(3);
    const withStory = { ...rules, act(state, ...rest) { const error = rules.act(state, ...rest); if (!error) keepStory(game, state); return error; } };
    const { state } = botsPlay({ rules: withStory, bot, ids, random, human, isOver: game.isOver, state: rules.newGame({ players: ids, random, ...more }) });
    assert.ok(state.story?.length > 0, 'something happened');
    const players = ids.map((id) => ({ id, name: id.toUpperCase() }));
    for (const entry of state.story) {
      const { text } = game.tell(entry, players, IDS[0]);
      assert.ok(text.replace(/<[^>]*>/g, '').trim() && !/undefined|NaN|Someone|\[object/.test(text), `${JSON.stringify(entry)}: ${text}`);
    }
  });
}

test('an event with the same id is replaced, and nothing comes twice', () => {
  const game = {};
  let next = { id: 1, a: 1 };
  const module = { story: () => next };
  keepStory(module, game);
  keepStory(module, game);
  next = { id: 1, a: 2 };
  keepStory(module, game);
  next = { id: 2 };
  keepStory(module, game);
  assert.deepEqual(game.story, [{ id: 1, a: 2 }, { id: 2 }]);
});
