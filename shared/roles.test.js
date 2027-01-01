import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seeded } from './random.js';
import { cleanRoles, dealRoles, holder, pickRole } from './roles.js';

const GUIDE = [{ id: 'guide', max: 1, min: 1 }, { id: 'explorer', max: 2 }];
const TEAM = ['a', 'b', 'c'];

test('a role can be taken, given back, and is never given twice', () => {
  const picks = {};
  assert.equal(pickRole(picks, GUIDE, 'a', 'guide'), null);
  assert.equal(pickRole(picks, GUIDE, 'b', 'guide'), 'This role is taken.');
  assert.equal(pickRole(picks, GUIDE, 'b', 'king'), 'Pick a role.');
  assert.equal(pickRole(picks, GUIDE, 'b', 'explorer'), null);
  assert.deepEqual(picks, { a: 'guide', b: 'explorer' });
  assert.equal(pickRole(picks, GUIDE, 'a', 'explorer'), null, 'a change');
  assert.equal(pickRole(picks, GUIDE, 'b', 'explorer'), null, 'given back');
  assert.deepEqual(picks, { a: 'explorer' });
  assert.equal(holder(picks, 'explorer'), 'a');
});

test('picks of players who left are dropped, and too many as well', () => {
  assert.deepEqual(cleanRoles({ a: 'guide', x: 'explorer', b: 'king' }, GUIDE, TEAM), { a: 'guide' });
  assert.deepEqual(cleanRoles({ a: 'guide', b: 'guide' }, GUIDE, TEAM), { a: 'guide' });
  assert.deepEqual(cleanRoles(undefined, GUIDE, TEAM), {});
});

test('who has no role gets a free one, and needed roles are always there', () => {
  const sides = [{ id: 'a', max: 2, min: 1 }, { id: 'b', max: 2, min: 1 }];
  const heroes = Array.from({ length: 10 }, (_, i) => ({ id: `hero${i}`, max: 1 }));
  for (let seed = 1; seed < 60; seed++) {
    const guide = dealRoles({ b: 'explorer' }, GUIDE, TEAM, seeded(seed));
    assert.equal(guide.b, 'explorer');
    assert.equal(Object.values(guide).filter((r) => r === 'guide').length, 1);
    const both = Object.values(dealRoles({ a: 'a' }, sides, TEAM, seeded(seed)));
    assert.ok(both.length === 3 && both.every(Boolean) && both.includes('a') && both.includes('b'));
    const drawn = dealRoles({ c: 'hero3' }, heroes, TEAM, seeded(seed));
    assert.equal(new Set(Object.values(drawn)).size, 3);
  }
});
