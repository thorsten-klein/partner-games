import test from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, MODES, act, isOpenCell, isSolvable, makeMap, neighbors, missing, newGame, viewFor } from './rules.js';
import { WORDS } from '../shared/words.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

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

function isGoodGuess(view, k, mode) {
  if (view.found.treasure >= 2) return view.map[k] === 'exit';
  return view.map[k] === (view.tiles <= 3 && view.found.water < MODES[mode].water ? 'water' : 'treasure');
}

test('people can play it: the group finds the right space four of five times', (t) => {
  for (const mode of ['standard', 'hard']) {
    let wins = 0;
    let treasures = 0;
    for (let seed = 0; seed < 80; seed++) {
      const random = seeded(seed);
      let target = null; // the space the guide thinks of
      const think = (view, id) => {
        if (view.phase === 'clue') {
          if (id !== view.guide) return null;
          // The guide wants treasure, water when it gets low, then the exit.
          const open = CELLS.filter((k) => isOpenCell(view.words, k));
          const goals = CELLS.filter((k) => !view.words[k] && (
            isGoodGuess(view, k, mode)));
          const steps = (a, b) => {
            const [[q, r], [s, u]] = [a, b].map((k) => k.split(',').map(Number));
            return Math.max(Math.abs(q - s), Math.abs(r - u), Math.abs(q + r - s - u));
          };
          const cost = (k) => Math.min(...goals.map((g) => steps(k, g)))
            + ({ trap: 4, curse: 9 }[view.map[k]] ?? 0) + (view.map[k] === 'exit' && !goals.includes(k) ? 20 : 0);
          target = open.sort((a, b) => cost(a) - cost(b))[0];
          return { t: 'clue', word: `${String.fromCharCode(97 + Object.keys(view.words).length)}qx` };
        }
        if (id === view.guide) return null;
        const first = Object.values(view.marks)[0];
        if (first && view.marks[id] === first) return missing(view, first).length ? null : { t: 'explore', key: first };
        if (first) return { t: 'mark', key: first };
        const open = CELLS.filter((k) => isOpenCell(view.words, k));
        return { t: 'mark', key: random() < 0.8 ? target : open[Math.floor(random() * open.length)] };
      };
      const state = newGame({ players: PEOPLE.slice(0, 4), mode, lang: 'en', guide: 'ana', words: WORDS.en, random });
      const end = playOut({
        rules: { act, viewFor }, ids: PEOPLE.slice(0, 4), random, think, state, isOver: (s) => s.phase === 'over',
      });
      wins += end.result.won;
      treasures += end.found.treasure;
    }
    report(t, `${mode}: ${wins} of 80 won, ${(treasures / 80).toFixed(1)} treasures on average`);
    assert.ok(wins > 10 && wins < 80);
  }
});

test('all must agree, or the host names one who decides', () => {
  const game = newGame({ players: ['host', 'a', 'b'], mode: 'standard', lang: 'en', guide: 'host', words: ['Film', 'Swamp', 'Guitar'] });
  act(game, 'host', { t: 'clue', word: 'Video' });
  const [one, two] = CELLS.filter((k) => isOpenCell(game.words, k));
  act(game, 'a', { t: 'mark', key: one });
  act(game, 'b', { t: 'mark', key: two });
  assert.match(act(game, 'a', { t: 'explore', key: one }), /same space/);
  assert.match(act(game, 'a', { t: 'decider', id: 'a' }), /host/);
  assert.equal(act(game, 'host', { t: 'decider', id: 'b' }), null);
  assert.match(act(game, 'a', { t: 'explore', key: one }), /Another player/);
  assert.equal(act(game, 'b', { t: 'explore', key: two }), null);
  assert.equal(game.decider, null);
});
