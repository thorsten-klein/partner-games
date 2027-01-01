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

// A flight on the airport with this name, after the talk.
function fly(name, change = {}) {
  const airport = rules.AIRPORTS.findIndex((a) => a.name === name) + 1;
  const state = rules.newGame({ pilot: 'ana', copilot: 'ben', airport, random: seeded(1) });
  Object.assign(state, { planes: state.planes.map(() => 0) }, change);
  for (const id of ['ana', 'ben']) rules.act(state, id, { t: 'ready' }, seeded(1), 1000);
  return state;
}
const both = (state, name, p, c) => {
  set(state, 'pilot', [p, 1, 1, 1]);
  set(state, 'copilot', [c, 1, 1, 1]);
  state.turn = 'pilot';
  return [rules.act(state, 'ana', { t: 'place', die: 0, slot: `${name}-p` }, seeded(1), 1000), rules.act(state, 'ben', { t: 'place', die: 0, slot: `${name}-c` }, seeded(1), 1000)];
};

test('new planes come in at the start of a round', () => {
  const state = rules.newGame({ pilot: 'ana', copilot: 'ben', airport: 11, random: seeded(1) });
  assert.equal(state.arrivals.length, 2);
  assert.ok(state.arrivals.every((space) => space >= 1 && space <= 4));
});

test('a turn needs the right lean', () => {
  for (const [axis, reason] of [[1, null], [0, 'turn']]) {
    const state = fly('Storm Peak', { position: 1, axis });
    both(state, 'engine', 4, 4);
    assert.equal(state.reason, reason);
  }
  const state = fly('Storm Peak', { position: 1 });
  both(state, 'engine', 1, 1);
  assert.equal(state.phase, 'dice', 'who stays does not turn');
});

test('the wind follows the axis and changes the speed', () => {
  const state = fly('Windy Cape');
  assert.equal(rules.windOf(state), 3);
  both(state, 'axis', 4, 2);
  assert.equal(rules.windOf(state), 2);
  both(state, 'engine', 1, 1);
  assert.equal(state.speed, 4);
});

test('a leak costs the difference and one more', () => {
  const state = fly('Rusty Pier');
  both(state, 'engine', 5, 3);
  assert.equal(state.fuel, 17);
  assert.equal(rules.canPlace(state, 'pilot', 'fuel-1', 1), false);
});

test('ice brakes need the same number from both', () => {
  const state = fly('Ice Lake');
  assert.equal(rules.canPlace(state, 'pilot', 'brake-1', 2), false);
  assert.equal(rules.canPlace(state, 'pilot', 'ice-p2', 3), false);
  set(state, 'pilot', [2, 1, 1, 1]);
  set(state, 'copilot', [2, 1, 1, 1]);
  place(state, 'ana', 0, 'ice-p1');
  assert.equal(rules.brakeMark(state), 0);
  place(state, 'ben', 0, 'ice-c1');
  assert.equal(rules.brakeMark(state), 2);
  assert.equal(rules.canPlace(state, 'pilot', 'ice-p2', 3), true);
});

test('the trainee gives a token, and all must be gone', () => {
  const state = fly('Flight School', { tokens: [4, 2, 6] });
  set(state, 'pilot', [4, 5, 1, 1]);
  assert.ok(place(state, 'ana', 0, 'trainee-p'), 'the die must be different');
  assert.equal(place(state, 'ana', 1, 'trainee-p'), null);
  assert.deepEqual([state.tokens, state.held], [[2, 6], { role: 'pilot', value: 4 }]);
  assert.ok(place(state, 'ben', 0, 'coffee-1'), 'first the token');
  assert.ok(rules.act(state, 'ana', { t: 'extra', slot: 'coffee-1' }), 'no coffee for tokens');
  assert.equal(rules.act(state, 'ana', { t: 'extra', slot: 'gear-2' }), null);
  assert.deepEqual([state.switches['gear-2'], state.turn], [true, 'copilot']);
});

test('the clock ends the round', () => {
  const state = fly('Sky Fortress');
  assert.equal(rules.act(state, 'ana', { t: 'time' }, seeded(1), 5000), null);
  assert.equal(state.phase, 'dice');
  assert.equal(rules.viewFor(state, 'ana', 31000).left, 30000);
  rules.act(state, 'ana', { t: 'time' }, seeded(1), 61000);
  assert.equal(state.reason, 'missing');
});

test('skills', () => {
  const use = (state, id, name, die) => rules.act(state, id, { t: 'skill', id: name, die }, seeded(3), 1000);
  const level = fly('Rusty Pier', { skills: ['level', 'power'] });
  both(level, 'axis', 3, 3);
  assert.equal(level.coffee, 1);
  level.rerolls = 0;
  both(level, 'engine', 2, 2);
  assert.equal(level.rerolls, 1);

  const flip = fly('Rusty Pier', { skills: ['flip', 'swap'] });
  set(flip, 'pilot', [2, 3, 1, 1]);
  set(flip, 'copilot', [6, 1, 1, 1]);
  assert.equal(use(flip, 'ana', 'flip', 0), null);
  assert.equal(flip.dice.pilot[0].value, 5);
  assert.ok(use(flip, 'ana', 'flip', 0), 'only once');
  assert.equal(use(flip, 'ana', 'swap', 0), null);
  assert.ok(place(flip, 'ana', 1, 'axis-p'), 'first the swap');
  assert.equal(rules.act(flip, 'ben', { t: 'trade', die: 0 }), null);
  assert.deepEqual([flip.dice.pilot[0].value, flip.dice.copilot[0].value], [6, 5]);

  const extra = fly('Rusty Pier', { skills: ['extra', 'first'] });
  assert.equal(use(extra, 'ana', 'first', 0), null);
  assert.ok(use(extra, 'ana', 'first', 0));
  set(extra, 'pilot', [1, 1, 1, 1]);
  set(extra, 'copilot', [1, 1, 1, 1]);
  place(extra, 'ana', 0, 'gear-1');
  place(extra, 'ben', 0, 'flap-1');
  assert.ok(extra.bonus >= 2 && rules.toAct(extra) === 'copilot');
  assert.equal(rules.act(extra, 'ben', { t: 'extra', slot: 'axis-p' }), null, 'any field');
  assert.equal(extra.turn, 'pilot');
});

function stepsFor(sum, view) {
  if (sum <= view.marks.low) return 0;
  if (sum <= view.marks.high) return 1;
  return 2;
}

function tiltAfter(o, view, me, v) {
  if (o) return view.axis + (me === 'p' ? v - o : o - v);
  return null;
}

function axisValue(o, tilt, v, me, view) {
  if (o) return 12 - Math.abs(tilt) * 7;
  return 13 - Math.abs(v - 3.5 + (me === 'p' ? 1 : -1) * Math.sign(view.axis)) * 3;
}

function speedGoal(view, last) {
  if (view.position >= last) return 2;
  if (view.position < view.round - 1) return (view.marks.high + 13) / 2;
  return (view.marks.low + 1 + view.marks.high) / 2;
}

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
        const steps = (sum) => stepsFor(sum, view);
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
                const tilt = tiltAfter(o, view, me, v);
                good += axisValue(o, tilt, v, me, view);
              } else if (group === 'engine') {
                const o = view.placed[`engine-${other}`]?.value;
                // The first die is about half of the speed that is needed.
                const goal = speedGoal(view, last);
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

test('the flight plan shows if the plane is too far away or too close', () => {
  const planes = Array(7).fill(0); // the airport is 6 spaces away
  const at = (round, position, speed = null) => rules.flightPlan({ round, position, speed, planes });
  assert.deepEqual(at(1, 0), { height: 6000, distance: 6, planHeight: 6000, planDistance: 6, state: 'good' });
  assert.deepEqual(at(3, 1), { height: 4000, distance: 5, planHeight: 5000, planDistance: 4, state: 'late' });
  assert.equal(at(3, 3).state, 'early');
  assert.equal(at(3, 3, 7).state, 'good'); // after the engines the next round counts
  assert.deepEqual(at(7, 6, 5), { height: 0, distance: 0, planHeight: 0, planDistance: 0, state: 'good' });
});
