// Lets test players play a whole game. They only get their own view,
// like people at the table. `think(view, id)` gives an action or null.
import assert from 'node:assert/strict';
import { shuffle } from './random.js';

export function playOut({ rules, state, ids, think, isOver, random, maxSteps = 2000 }) {
  let current = state;
  for (let step = 0; step < maxSteps; step++) {
    if (isOver(current)) return current;
    // The state must survive saving, because a refresh loads it again.
    const saved = JSON.stringify(current); // like a real saved game
    current = JSON.parse(saved);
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

// Asks the players in a random order, until one of them moves. Gives the idea that was played,
// or how long all want to wait.
function nextMove({ rules, bot, ids, random, human, memories, said }, current, now) {
  let wait = Infinity;
  for (const id of shuffle(ids, random)) {
    const view = structuredClone(rules.viewFor(current, id));
    const idea = human(view, id) ?? bot.think(view, id, { memory: memories[id], random, nameOf: (x) => x, now });
    if (idea?.wait) wait = Math.min(wait, idea.wait);
    if (idea?.say) said.push([id, idea.say]);
    if (!idea?.action) continue;
    const error = rules.act(current, id, idea.action, random);
    assert.equal(error ?? null, null, `${id} ${JSON.stringify(idea.action)}: ${error}`);
    return { idea };
  }
  assert.ok(wait < Infinity, `no computer player can move: ${JSON.stringify(current).slice(0, 600)}`);
  return { wait };
}

// Lets computer players play a whole game, with a clock that jumps ahead.
// `human(view, id)` can press buttons that only people press, like "Next round".
export function botsPlay({ rules, bot, state, ids, isOver, random, human = () => null, maxSteps = 3000 }) {
  let current = state;
  let now = 1000;
  const memories = Object.fromEntries(ids.map((id) => [id, {}]));
  const said = [];
  const table = { rules, bot, ids, random, human, memories, said };
  let pause = 1300; // like in bots.js
  const watch = () => { for (const id of ids) bot.watch?.(rules.viewFor(current, id), id, memories[id], now); };
  watch();
  for (let step = 0; step < maxSteps; step++) {
    if (isOver(current)) return { state: current, said, steps: step };
    const saved = JSON.stringify(current); // like a real saved game
    current = JSON.parse(saved);
    now += pause;
    let move = nextMove(table, current, now);
    while (!move.idea) {
      now += move.wait;
      move = nextMove(table, current, now);
    }
    pause = move.idea.quick ? 350 : 1300;
    watch();
  }
  assert.fail('the game does not end');
}
