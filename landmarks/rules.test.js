import test from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, MODES, act, isSolvable, makeMap, neighbors, newGame, viewFor } from './rules.js';
import { WORDS } from './words.js';

// A fixed game: starts in the middle, and a chosen type at 1,0.
function gameWith(type, extra = {}) {
  const game = newGame({ mode: 'standard', lang: 'en', guide: 'g', words: ['Film', 'Swamp', 'Guitar'] });
  game.words = { '0,0': 'Film', '0,1': 'Swamp', '-1,1': 'Guitar' };
  game.map = type ? { '1,0': type } : {};
  return Object.assign(game, extra);
}
function explore(game, key = '1,0', word = 'Video') {
  assert.equal(act(game, 'g', { t: 'clue', word }), null);
  assert.equal(act(game, 'p', { t: 'mark', key }), null);
  assert.equal(act(game, 'p', { t: 'explore', key }), null);
  return game;
}

test('the island has 37 cells', () => {
  assert.equal(CELLS.length, 37);
  assert.equal(neighbors('0,0').length, 6);
  assert.equal(neighbors('3,0').length, 3);
});

test('maps have the right contents and can be won', () => {
  for (const mode of ['standard', 'hard']) {
    for (let i = 0; i < 100; i++) {
      const { map, starts } = makeMap(mode);
      const counts = {};
      for (const type of Object.values(map)) counts[type] = (counts[type] ?? 0) + 1;
      assert.deepEqual(counts, { ...MODES[mode] });
      assert.equal(new Set(starts).size, 3);
      assert.ok(starts.every((k) => !map[k]));
      assert.ok(isSolvable(map, starts));
    }
  }
});

test('a clue costs one tile', () => {
  const game = explore(gameWith(null));
  assert.equal(game.tiles, 6);
  assert.equal(game.words['1,0'], 'Video');
  assert.equal(game.phase, 'clue');
});

test('a trap costs one more tile and lowers the limit', () => {
  const game = explore(gameWith('trap'));
  assert.deepEqual([game.tiles, game.limit], [5, 6]);
});

test('water refills up to the limit, even with the last tile', () => {
  const game = explore(gameWith('water', { tiles: 1, limit: 5 }));
  assert.deepEqual([game.tiles, game.phase], [5, 'clue']);
});

test('no tiles left means a loss', () => {
  assert.equal(explore(gameWith(null, { tiles: 1 })).result.reason, 'thirst');
  assert.equal(explore(gameWith('trap', { tiles: 2 })).result.reason, 'thirst');
});

test('the exit counts even with the last tile', () => {
  const game = gameWith('exit', { tiles: 1 });
  game.found.treasure = 1;
  assert.deepEqual(explore(game).result, { won: true, reason: 'escaped' });
});

test('the exit needs a treasure and no open curse', () => {
  assert.equal(explore(gameWith('exit')).result.reason, 'empty-handed');
  const cursed = gameWith('exit');
  Object.assign(cursed.found, { treasure: 1, curse: 1 });
  assert.equal(explore(cursed).result.reason, 'cursed');
  const cured = gameWith('exit');
  Object.assign(cured.found, { treasure: 1, curse: 1, amulet: 1 });
  assert.equal(explore(cured).result.won, true);
});

test('the second curse always loses', () => {
  const game = gameWith('curse');
  Object.assign(game.found, { curse: 1, amulet: 1 });
  assert.equal(explore(game).result.reason, 'curses');
});

test('bad clues are refused', () => {
  const game = gameWith(null);
  for (const word of ['', 'two words', 'film', 'Filmstar', 'wam', 'x'.repeat(21), 5]) {
    assert.ok(act(game, 'g', { t: 'clue', word }), String(word));
  }
  assert.equal(act(game, 'g', { t: 'clue', word: 'Müllabfuhr' }), null);
});

test('players can only do their own part', () => {
  const game = gameWith(null);
  assert.ok(act(game, 'p', { t: 'clue', word: 'Video' }));
  act(game, 'g', { t: 'clue', word: 'Video' });
  assert.ok(act(game, 'g', { t: 'mark', key: '1,0' }));
  assert.ok(act(game, 'p', { t: 'mark', key: '3,0' }), 'too far');
  assert.ok(act(game, 'p', { t: 'mark', key: '0,0' }), 'taken');
  assert.ok(act(game, 'p', { t: 'mark', key: '9,9' }), 'off the island');
  assert.ok(act(game, 'p', { t: 'explore', key: '1,0' }), 'not marked');
});

test('only the guide sees the map until the end', () => {
  const game = gameWith('trap');
  assert.equal(viewFor(game, 'g').map['1,0'], 'trap');
  assert.equal('1,0' in viewFor(game, 'p').map, false);
  game.phase = 'over';
  assert.equal(viewFor(game, 'p').map['1,0'], 'trap');
});

test('word lists have no repeats', () => {
  for (const list of Object.values(WORDS)) assert.equal(new Set(list).size, list.length);
});
