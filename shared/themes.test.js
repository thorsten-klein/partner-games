// Each theme: pictures, texts and the list of the cards must fit together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { markOf, readCard } from '../tools/words.js';
import { lookOf } from '../mysterium/themes/index.js';
import { lookOf as dixitLook } from '../dixit/themes/index.js';

const root = new URL('..', import.meta.url).pathname;
const folders = (dir) => readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

for (const game of ['dixit', 'mysterium']) {
  for (const theme of folders(`${root}${game}/themes`)) {
    test(`${game}, ${theme}`, async () => {
      const dir = `${root}${game}/themes/${theme}/`;
      const { default: cards, marks } = await import(`${dir}cards.js`);
      assert.deepEqual(Object.keys(cards).sort(), folders(dir).sort());
      for (const [kind, list] of Object.entries(cards)) {
        assert.equal(readdirSync(dir + kind).length, list.length * 2, `${kind}: a picture and a text for each card`);
        list.forEach((card, i) => {
          const file = `${dir}${kind}/${String(i + 1).padStart(3, '0')}`;
          const text = readFileSync(`${file}.txt`, 'utf8');
          assert.deepEqual(card, readCard(text), `${file}: run tools/cards.js again`);
          assert.ok(existsSync(`${file}.webp`) && statSync(`${file}.webp`).size < 700_000, file);
          assert.equal(marks[kind][i], markOf(readFileSync(`${file}.webp`)), `${file}: run tools/cards.js again`);
          assert.ok(card.seen.length && card.colors.length, `${file}: computer players see nothing`);
          assert.ok(!/\/home\/|[A-Z]:\\/.test(text), `${file}: no folders of a computer`);
          if (['character', 'location', 'object'].includes(kind)) assert.ok(card.name && card.de, `${file}: needs a name`);
        });
      }
    });
  }
}
test('old saved games still have their pictures', () => {
  assert.match(lookOf({ own: false }).picture(3).text, /<svg/);
  assert.match(lookOf({ own: true }).picture(3).text, /data-picture="3"/);
  assert.match(dixitLook({}).picture(3).text, /<svg/);
});
test('a painted card shows its picture and its name', () => {
  const { text } = lookOf({ theme: 'manor' }).face(2, 0);
  assert.match(text, /src="mysterium\/themes\/manor\/object\/001\.webp\?[0-9a-f]{10}"/);
  assert.match(text, /Poison/);
});
