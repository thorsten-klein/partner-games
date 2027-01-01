import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doneLevels, keepLevels } from './levels.js';

const store = new Map();
globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };

test('a won level is done, a lost or open one is not', async () => {
  const setups = { crew: { mission: 3 }, deepsea: { mission: 3 }, bandido: { exits: 6 }, bandida: { mode: 'escape' }, bombbusters: { mission: 3 }, skyteam: { airport: 3 }, tippitoppi: { tasks: '18' }, paleo: { packs: 'valley,nextstep' }, adventure: { goal: 6 } };
  for (const [gameId, rules] of Object.entries(setups)) {
    const module = await import(`../${gameId}/game.js`);
    const option = module.options.find((o) => o.finished);
    const players = gameId === 'skyteam' ? ['a', 'b'] : ['a', 'b', 'c'];
    const options = { ...rules, ...(gameId === 'skyteam' && { roles: { a: 'pilot', b: 'copilot' } }) };
    const game = module.create({ options, players });
    const view = () => ({ gameId, game: module.viewFor(game, 'b'), rules: options }); // what a guest gets
    keepLevels(module, view());
    assert.deepEqual(doneLevels(module, gameId), [], gameId);
    game.won = true;
    keepLevels(module, view());
    keepLevels(module, view());
    const done = doneLevels(module, gameId);
    assert.deepEqual(done, Object.values(rules)[0].toString().split(','), gameId);
    for (const level of done) assert.ok(option.choices.some(([value]) => String(value) === level), `${gameId}: ${level}`);
  }
});

test('won games in the history count, too', async () => {
  const module = await import('../crew/game.js');
  store.clear();
  const saved = [{ gameId: 'crew', game: { won: true, mission: 5 }, options: {} }, { gameId: 'crew', game: { won: false, mission: 6 } }, { gameId: 'skyteam', game: { won: true, airport: 7 } }];
  assert.deepEqual(doneLevels(module, 'crew', saved), ['5']);
});
