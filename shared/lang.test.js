// Every text of the page needs a German one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { GAMES } from '../games.js';
import { DE } from './de/index.js';
import { eachText, translateParts } from './lang.js';
import { textsOf } from './texts.js';

const root = new URL('..', import.meta.url).pathname;
// Not for people: code, styles, addresses, names of games.
const CODE = /^(\.\/|\.[a-z-]+( [.>]|\[)|[MmLl]\d|data-|grid-|be-to|chip away|key-|clue\{|rocket-|(icon|foe|hero|goal)-|axis-|flip-|ice-|any bar |lane |goods \{|tribe \{|engine-|modal|zoom-|options-|bot-|img\[|src=|moved-|earth-|transform=|left:|--cols:|\{0\};--turn|tiny blank|rocket-|unknown task|game-card|\[data|o=|m=|c=|a=|\{0\}(::|\{|px|Deck|Pile|From|-\{1\}\.json|\.local)|[a-z]+( [a-z]+){9,}$)/;
const NAMES = new Set([...GAMES.map((g) => g.name), 'PeerJS did not load', 'Bad address in code', 'Bad code', 'Bad ticket', 'ECDSA', 'AbortError', 'NFD', 'AB', 'Unknown game', 'localhost:8000', 'Partner Games</strong>', ':hand: {0}', ':thumb:', ':coffee:', '{0} :cross:', ':tick:</b>', '<b>&nbsp;</b>', '(free place)', 'count {0}', 'body > :not(script)']);

const files = ['index.html', 'main.js', 'games.js', ...GAMES.flatMap(({ id }) => readdirSync(root + id).filter((f) => /^(game|rules|bot|extras|table)\.js$/.test(f)).map((f) => `${id}/${f}`)),
  'targi/cards.js', 'paleo/cards.js', 'dixit/themes/index.js', 'mysterium/themes/index.js', ...['ui', 'pairing', 'decider', 'agree', 'saves', 'chat', 'story', 'notes', 'clock', 'extras', 'device', 'viewer', 'tips', 'screen', 'pack', 'judge', 'judge-screen', 'judge-bot', 'roles'].map((f) => `shared/${f}.js`)];

test('all texts have a German one', () => {
  const missing = files.flatMap((file) => [...textsOf(root + file)]
    .filter((key) => !DE.has(key) && !CODE.test(key) && !NAMES.has(key) && /\p{L}{2}/u.test(key.replace(/\{\d\}|<[^>]*>|:[a-z]+:/g, ''))).map((key) => `${file}: ${key}`));
  assert.deepEqual(missing, []);
});
test('German texts have the same gaps', () => {
  const gaps = (text) => [...new Set(text.match(/\{\d\}/g) ?? [])].sort().join();
  for (const [en, de] of DE) assert.equal(gaps(de), gaps(en), en);
});
test('no English text is there twice with different words', () => {
  const seen = new Map();
  for (const file of ['page', 'games-a', 'games-b', 'games-c', 'games-d']) {
    for (const line of readFileSync(`${root}shared/de/${file}.js`, 'utf8').split('\n').filter((l) => l.includes(' => '))) {
      const [en, de] = line.split(' => ').map((p) => p.trim());
      assert.ok(!seen.has(en) || seen.get(en) === de, line);
      seen.set(en, de);
    }
  }
});
test('gaps may change places', () => {
  assert.equal(eachText('<p class="x">Hi \uE0000\uE000 and \uE0001\uE000!</p>', (key) => (key === 'Hi {0} and {1}!' ? '{1} und {0}' : undefined)), '<p class="x">\uE0001\uE000 und \uE0000\uE000</p>');
  assert.deepEqual(translateParts(['<b title="', '">', '</b>']), ['<b title="', 0, '">', 1, '</b>']);
});
test('choices like "3, short" have a German text', () => {
  const ends = [...DE.keys()].filter((key) => key.startsWith('{0}')).map((key) => key.slice(3));
  for (const { id } of GAMES) {
    for (const [, text] of readFileSync(`${root}${id}/game.js`, 'utf8').matchAll(/\[\d+, '(\d+[^']*\p{L}{2}[^']*)'\]/gu)) {
      assert.ok(DE.has(text) || ends.includes(text.replace(/^\d+/, '')), `${id}: ${text}`);
    }
  }
});
