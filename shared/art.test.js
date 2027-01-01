import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { art, artNames, hasArt, withArt, withoutArt } from './art.js';

const root = new URL('../', import.meta.url);
const files = readdirSync(root, { recursive: true }).filter((f) => /\.(js|css|html)$/.test(f)
  && !/node_modules|vendor|^\.|tests\//.test(f));

test('every picture draws without errors', () => {
  for (const name of artNames()) assert.doesNotMatch(art(name), /undefined|NaN|""/, name);
});
test('names in texts become pictures', () => {
  assert.match(withArt('2 :meat:, at 12:30'), /^2 <svg.*<\/svg>, at 12:30$/);
  assert.equal(withArt(':nothere:'), ':nothere:');
  assert.equal(withoutArt('Take :meat: now'), 'Take now');
  assert.match(withArt('1 :pafood:'), /^1 <img [^>]*icon-food\.webp"[^>]*>$/);
  assert.equal(withoutArt('1 :pafood:'), '1');
});
test('the code has no emojis, and only known pictures', () => {
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(text, /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]/u, file);
    if (file.endsWith('.js') && !/test|art/.test(file)) {
      for (const [, name] of text.matchAll(/:([a-z]+):/g)) if (!file.includes('node')) assert.ok(hasArt(name), `${file}: ${name}`);
    }
  }
});
