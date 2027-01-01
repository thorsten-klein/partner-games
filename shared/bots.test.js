import test from 'node:test';
import assert from 'node:assert/strict';
import { PAUSE, createBots } from './bots.js';

function table(pause) {
  const moves = [];
  const bots = createBots({ seats: () => ['bot'], viewOf: () => ({}), nameOf: () => 'Bot', move: () => { moves.push(1); }, talk() {}, ...pause });
  bots.start({ think: () => ({ action: { t: 'play' } }) });
  return { bots, moves };
}

test('computer players wait before they move, and the time can change', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 5000;
  const { bots, moves } = table({ pause: () => time });
  bots.wake();
  t.mock.timers.tick(4999);
  assert.equal(moves.length, 0);
  t.mock.timers.tick(1);
  assert.equal(moves.length, 1);
  time = 300; // changed during the game
  bots.wake();
  t.mock.timers.tick(300);
  assert.equal(moves.length, 2);
});

test('without a setting they take the normal time', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { bots, moves } = table();
  bots.wake();
  t.mock.timers.tick(PAUSE - 1);
  assert.equal(moves.length, 0);
  t.mock.timers.tick(1);
  assert.equal(moves.length, 1);
});
