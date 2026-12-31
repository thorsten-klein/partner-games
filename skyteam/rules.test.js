import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules.js';
import { seeded } from '../shared/random.js';
import { PEOPLE, playOut, report } from '../shared/testplay.js';

function start() {
  const state = rules.newGame({ pilot: 'ana', copilot: 'ben', random: seeded(1) });
  for (const id of ['ana', 'ben']) rules.act(state, id, { t: 'ready' });
  return state;
}
const set = (state, role, values) => values.forEach((v, i) => { state.dice[role][i] = { id: i, value: v, used: false }; });
const place = (state, id, die, slot, change) => rules.act(state, id, { t: 'place', die, slot, change });

test('dice stay secret, and are only rolled after the talk', () => {
  const state = rules.newGame({ pilot: 'ana', copilot: 'ben', random: seeded(1) });
  assert.ok(rules.viewFor(state, 'ana').dice.pilot.every((d) => d.value === undefined));
  assert.ok(place(state, 'ana', 0, 'axis-p'));
  for (const id of ['ana', 'ben']) rules.act(state, id, { t: 'ready' });
  const { dice } = rules.viewFor(state, 'ana');
  assert.ok(dice.pilot[0].value > 0 && dice.copilot.every((d) => d.value === undefined));
});

test('the axis tilts by the difference, and three is a crash', () => {
  for (const [p, c, axis, phase] of [[4, 2, 2, 'dice'], [1, 4, -3, 'over']]) {
    const state = start();
    set(state, 'pilot', [p, 1, 1, 1]);
    set(state, 'copilot', [c, 1, 1, 1]);
    place(state, 'ana', 0, 'axis-p');
    place(state, 'ben', 0, 'axis-c');
    assert.deepEqual([state.axis, state.phase], [axis, phase]);
  }
});

test('the engines move the plane, but not into other planes', () => {
  for (const [sum, position] of [[[2, 2], 0], [[4, 4], 1], [[5, 4], 2]]) {
    const state = start();
    state.planes = [0, 0, 1, 0, 0, 0, 0];
    set(state, 'pilot', [sum[0], 1, 1, 1]);
    set(state, 'copilot', [sum[1], 1, 1, 1]);
    place(state, 'ana', 0, 'engine-p');
    place(state, 'ben', 0, 'engine-c');
    assert.deepEqual([state.position, state.phase], [position, 'dice']);
  }
  const state = start();
  state.planes[0] = 1;
  set(state, 'pilot', [4, 1, 1, 1]);
  set(state, 'copilot', [4, 1, 1, 1]);
  place(state, 'ana', 0, 'engine-p');
  place(state, 'ben', 0, 'engine-c');
  assert.equal(state.reason, 'collision');
});

test('flaps go in order, and coffee changes a die', () => {
  const state = start();
  set(state, 'pilot', [3, 3, 3, 3]);
  set(state, 'copilot', [2, 2, 5, 5]);
  place(state, 'ana', 0, 'coffee-1');
  assert.ok(place(state, 'ben', 0, 'flap-2'));
  assert.equal(place(state, 'ben', 0, 'flap-1'), null);
  assert.ok(place(state, 'ana', 1, 'brake-1', -2), 'only one coffee');
  assert.equal(place(state, 'ana', 1, 'brake-1', -1), null);
  assert.deepEqual([state.coffee, rules.brakeMark(state), rules.highMark(state)], [0, 2, 9]);
});

test('missing dice on axis or engines end the flight', () => {
  const state = start();
  set(state, 'pilot', [3, 3, 3, 3]);
  set(state, 'copilot', [3, 3, 3, 3]);
  const slots = [['axis-p', 'axis-c'], ['radio-p', 'radio-c1'], ['coffee-1', 'radio-c2'], ['coffee-2', 'coffee-3']];
  slots.forEach(([p, c], i) => { place(state, 'ana', i, p); place(state, 'ben', i, c); });
  assert.equal(state.reason, 'missing');
});

test('landing needs all at once', () => {
  const land = (change) => {
    const state = start();
    Object.assign(state, { round: rules.ROUNDS, planes: [0, 0, 0, 0, 0, 0, 0], position: 6, axis: 0 }, change);
    for (const s of rules.SLOTS) if (['gear', 'flaps', 'brakes'].includes(s.group)) state.switches[s.id] = true;
    set(state, 'pilot', [3, 3, 1, 1]);
    set(state, 'copilot', [3, 3, 1, 1]);
    const slots = [['axis-p', 'axis-c'], ['engine-p', 'engine-c'], ['radio-p', 'radio-c1'], ['coffee-1', 'coffee-2']];
    slots.forEach(([p, c], i) => { place(state, 'ana', i, p); place(state, 'ben', i, c); });
    return state.won ? 'won' : state.reason;
  };
  assert.equal(land({}), 'won');
  assert.equal(land({ axis: 1 }), 'tilted');
  assert.equal(land({ planes: [0, 0, 0, 0, 0, 0, 3] }), 'traffic');
});

// A careful crew: first what is needed now, then switches, then radio.
test('people can play it', (t) => {
  for (const airport of [1, 4]) {
    let wins = 0;
    const reasons = {};
    for (let game = 0; game < 60; game++) {
      const random = seeded(game + airport * 1000);
      const think = (view) => {
        const { role } = view;
        if (view.phase === 'talk') return view.ready.includes(role) ? null : { t: 'ready' };
        if (view.reroll) return view.reroll.mine ? null : { t: 'pick', dice: view.dice[role].filter((d) => !d.used).map((d) => d.id) };
        if (view.turn !== role) return null;
        const me = role[0];
        const other = me === 'p' ? 'c' : 'p';
        const dice = view.dice[role].filter((d) => !d.used);
        const must = [`axis-${me}`, `engine-${me}`].filter((s) => !view.placed[s]);
        const last = view.planes.length - 1;
        const steps = (sum) => (sum <= view.marks.low ? 0 : sum <= view.marks.high ? 1 : 2);
        const moves = [];
        for (const d of dice) {
          for (const { id: slot, group } of rules.SLOTS) {
            for (const change of [0, -1, 1]) {
              const v = d.value + change;
              if (Math.abs(change) > view.coffee || v < 1 || v > 6 || !rules.canPlace(view, role, slot, v)) continue;
              if (dice.length <= must.length && !must.includes(slot)) continue;
              let good = -Math.abs(change) * 2;
              if (group === 'axis') {
                const o = view.placed[`axis-${other}`]?.value;
                const tilt = o ? view.axis + (me === 'p' ? v - o : o - v) : null;
                good += o ? 12 - Math.abs(tilt) * 7 : 13 - Math.abs(v - 3.5 + (me === 'p' ? 1 : -1) * Math.sign(view.axis)) * 3;
              } else if (group === 'engine') {
                const o = view.placed[`engine-${other}`]?.value;
                // The first die is about half of the speed that is needed.
                const goal = view.position >= last ? 2 : view.position < view.round - 1 ? (view.marks.high + 13) / 2 : (view.marks.low + 1 + view.marks.high) / 2;
                if (!o) good += 14 - (view.round === 7 ? v * 2 : Math.abs(v - goal / 2) * 3);
                else if (view.round === 7) good += v + o <= view.marks.brake ? 12 : -9;
                else {
                  const n = steps(v + o);
                  const to = view.position + n;
                  const hit = view.planes.slice(view.position, to).some(Boolean) || to > last;
                  const plan = Math.min(last, view.round);
                  good += hit ? -40 : 12 - Math.abs(to - plan) * 5;
                }
              } else if (['gear', 'flaps', 'brakes'].includes(group)) good += view.switches[slot] ? -5 : 9;
              else if (group === 'radio') good += view.planes[view.position + v - 1] ? 10 - v : -4;
              else good += view.coffee < 3 ? 3 : -3;
              moves.push({ t: 'place', die: d.id, slot, change, good });
            }
          }
        }
        const { good, ...move } = moves.sort((a, b) => b.good - a.good)[0];
        return good < -5 && view.rerolls ? { t: 'reroll' } : move;
      };
      const state = rules.newGame({ pilot: 'ana', copilot: 'ben', airport, rerolls: 1, random });
      const end = playOut({ rules, state, ids: ['ana', 'ben'], random, think, isOver: (s) => s.phase === 'over' });
      wins += end.won;
      reasons[end.reason] = (reasons[end.reason] ?? 0) + 1;
    }
    report(t, `airport ${airport}: ${wins} of 60 landed ${JSON.stringify(reasons)}`);
  }
});
