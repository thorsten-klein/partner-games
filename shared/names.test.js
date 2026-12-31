import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST, MAX_NAME, SECOND, randomName } from './names.js';

test('every made-up name fits', () => {
  const longest = (list) => Math.max(...list.map((word) => word.length));
  assert.ok(longest(FIRST) + 1 + longest(SECOND) <= MAX_NAME);
  assert.equal(new Set([...FIRST, ...SECOND]).size, FIRST.length + SECOND.length);
  assert.match(randomName(), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  for (let i = 0; i < 200; i++) {
    const name = randomName(Math.random, 'de');
    assert.match(name, /^\p{Lu}\p{Ll}+(er|e|es) \p{Lu}\p{Ll}+$/u);
    assert.ok(name.length <= MAX_NAME, name);
  }
});
