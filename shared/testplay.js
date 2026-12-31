// Lets test players play a whole game. They only get their own view,
// like people at the table. `think(view, id)` gives an action or null.
import assert from 'node:assert/strict';
import { shuffle } from './random.js';

export function playOut({ rules, state, ids, think, isOver, random, maxSteps = 2000 }) {
  let current = state;
  for (let step = 0; step < maxSteps; step++) {
    if (isOver(current)) return current;
    // The state must survive saving, because a refresh loads it again.
    current = JSON.parse(JSON.stringify(current));
    let moved = false;
    for (const id of shuffle(ids, random)) {
      const action = think(rules.viewFor(current, id), id);
      if (!action) continue;
      const error = rules.act(current, id, action, random);
      assert.equal(error, null, `${id} ${JSON.stringify(action)}: ${error}`);
      moved = true;
      break;
    }
    assert.ok(moved, `nobody can move: ${JSON.stringify(current).slice(0, 600)}`);
  }
  assert.fail('the game does not end');
}

export const PEOPLE = ['ana', 'ben', 'cem', 'dia', 'eva', 'finn', 'gil'];

// Prints how the games went, so odd difficulty is easy to see.
export const report = (t, text) => t.diagnostic(text);
