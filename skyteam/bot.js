// Sky Team: a computer pilot tries all its dice on all fields and rates them.
// It cannot see the dice of the other one.
import { LEAK, ROUNDS, SLOTS, canPlace, has, toAct, windOf } from './rules.js';

const FIELD = { axis: 'the axis', engine: 'the engines', gear: 'the landing gear', flaps: 'the flaps', brakes: 'the brakes', radio: 'the radio', coffee: 'coffee', fuel: 'the fuel', ice: 'the ice brakes', trainee: 'the trainee' };

function stepsFor(sum, view) {
  if (sum <= view.marks.low) return 0;
  if (sum <= view.marks.high) return 1;
  return 2;
}

const steps = (view, sum) => stepsFor(sum, view);

function leakCost(view, o, v) {
  if (has(view, 'leak')) {
    if (o) return Math.abs(v - o) * (view.fuel < 8 ? 4 : 2) + (Math.abs(v - o) + 1 > view.fuel ? 100 : 0);
    return Math.abs(v - 3.5);
  }
  return 0;
}

function lastRoundValue(o, v, wind, view, leak) {
  if (o) return (v + o + wind <= view.marks.brake ? 14 : -60) - leak;
  return 14 - v * 2.5;
}

function speedValue(danger, n, need, roundsLeft, flight) {
  if (danger(n)) return -100;
  return 12 - Math.abs(n - need) * 6 - (roundsLeft === 1 && n < flight ? 90 : 0) - (flight - n > (roundsLeft - 1) * 2 ? 90 : 0);
}

function radioValue(pair, answers) {
  if (pair) return 30;
  if (answers > 2) return 15;
  if (answers > 1) return 9;
  return -4;
}

function smallDieValue(v, moved, n) {
  if (v === 1 && !moved) return 9 + n * 2;
  if (v <= 2) return 3 + n;
  return n;
}

function coffeeValue(view, left) {
  if (view.coffee < 3) return (has(view, 'ice') ? 8 : 3) + (left > 2 ? 1 : 0);
  return -6;
}

function switchValue(view, id) {
  if (view.switches[id]) return -5;
  return 10 + (view.round > 4 ? 3 : 0);
}

function rate(view, me, { group, id }, v, left) {
  const other = me === 'p' ? 'c' : 'p';
  const last = view.planes.length - 1;
  const roundsLeft = ROUNDS - view.round; // rounds that still move the plane, this one included
  const flight = last - view.position;
  const wind = windOf(view);
  const level = view.placed['axis-p'] && view.placed['axis-c']; // the axis is done for this round
  const moved = view.placed['engine-p'] && view.placed['engine-c'];
  // How should the axis lean? To fly on, or level for the landing.
  const lean = !moved && flight > 0 ? view.turns[view.position] : null;
  const goal = lean ? [...lean].sort((a, b) => Math.abs(a) - Math.abs(b))[0] : 0;
  if (group === 'axis') {
    const o = view.placed[`axis-${other}`]?.value;
    if (o) {
      const tilt = view.axis + (me === 'p' ? v - o : o - v);
      if (Math.abs(tilt) >= 3) return -100;
      return (view.round === ROUNDS && tilt ? -60 : 0) + (lean && !lean.includes(tilt) ? -25 : 0) + 14 - Math.abs(tilt - goal) * 7;
    }
    // First on the axis: stay in the middle, and lean against the tilt.
    const want = 3.5 + (me === 'p' ? 1 : -1) * (goal - view.axis);
    return 13 - Math.abs(v - want) * 3;
  }
  if (group === 'engine') {
    const o = view.placed[`engine-${other}`]?.value;
    const danger = (n) => view.planes.slice(view.position, view.position + n).some(Boolean) || view.position + n > last
      || (level && view.turns.slice(view.position, view.position + n).some((t) => t && !t.includes(view.axis)));
    // A leak: both engines should be the same.
    const leak = leakCost(view, o, v);
    const early = o && !level && (lean || view.turns[view.position + 1]) ? 9 : 0; // first the axis
    const need = Math.max(0, flight) / Math.max(1, roundsLeft);
    if (view.round === ROUNDS) return lastRoundValue(o, v, wind, view, leak);
    const value = (n) => speedValue(danger, n, need, roundsLeft, flight);
    if (o) return value(steps(view, v + o + wind)) - leak - early;
    // The other one has some dice left and picks a good one.
    const best = [1, 2, 3, 4, 5, 6].map((x) => value(steps(view, v + x + wind))).sort((a, b) => b - a);
    return (best[0] + best[1] + best[2]) / 3 - (best.filter((x) => x < -50).length) * 1.5 - leak;
  }
  if (group === 'trainee') return view.tokens.length > (roundsLeft - 1) * 2 ? 15 : 9;
  if (group === 'ice') {
    const pair = view.placed[`ice-${other}${id.at(-1)}`];
    // The other one needs dice left to answer. Early in the round is best.
    const answers = view.dice[me === 'p' ? 'copilot' : 'pilot'].filter((d) => !d.used).length;
    return radioValue(pair, answers);
  }
  if (group === 'radio') {
    const n = view.planes[view.position + v - 1];
    if (!n) return -3;
    // A plane right here blocks the flight. The next space is soon in the way, too.
    return 13 - v + smallDieValue(v, moved, n);
  }
  if (group === 'fuel') {
    // What is left after this round must be enough for the others, with a small die each.
    if (v > view.fuel) return -100;
    return (view.fuel < LEAK + roundsLeft * 2 ? 24 : 13) - v * 2.4;
  }
  if (group === 'coffee') return coffeeValue(view, left);
  if (group === 'brakes') return view.switches[id] ? -5 : 8;
  return switchValue(view, id);
}

function skillOrder(view) {
  if (has(view, 'ice')) return ['swap', 'extra'];
  if (has(view, 'leak')) return ['swap', 'power'];
  return ['extra', 'swap'];
}

// Skills that fit to the flight.
function pickSkills(view) {
  const order = skillOrder(view);
  return order.slice(0, view.skills.length).find((id) => !view.skills.includes(id));
}

function dieWords(second, best) {
  if (second && best.good - second.good < 1) return ['I had to decide between {0} and {1}. It was close.', FIELD[best.slot.group], FIELD[second.slot.group]];
  if (best.change) return ['Thanks to the coffee I could change my die by {0}.', Math.abs(best.change)];
  return null;
}

export function think(view, player, { random }) {
  const { role } = view;
  if (!role || view.phase === 'over') return null;
  if (view.phase === 'talk') {
    if (view.ready.includes(role)) return null;
    const id = view.round === 1 && role === 'pilot' && !view.ready.length ? pickSkills(view) : null;
    return { action: id ? { t: 'choose', id } : { t: 'ready' } };
  }
  const dice = view.dice[role].filter((d) => !d.used);
  const me = role === 'pilot' ? 'p' : 'c';
  const must = [`axis-${me}`, `engine-${me}`].filter((s) => !view.placed[s]);
  const all = (list) => list.flatMap((d) => SLOTS.flatMap((slot) => [0, -1, 1, -2, 2, -3, 3].map((change) => ({ d, slot, change, v: d.value + change }))))
    .filter(({ slot, change, v }) => Math.abs(change) <= view.coffee && v > 0 && v < 7 && canPlace(view, role, slot.id, v))
    .filter(({ slot }) => list.length > must.length || must.includes(slot.id))
    .map((m) => ({ ...m, good: rate(view, me, m.slot, m.v, list.length) - Math.abs(m.change) * 2.5 + random() * 0.1 }))
    .sort((a, b) => b.good - a.good);
  if (view.reroll) {
    if (view.reroll.mine) return null;
    // Keep dice that have a good field.
    const bad = dice.filter((d) => (all([d, d, d]).find((m) => m.d === d)?.good ?? -99) < 9);
    return { action: { t: 'pick', dice: (bad.length ? bad : dice).map((d) => d.id) } };
  }
  if (view.trade) {
    if (view.trade.role === role) return null;
    // Give the die with the smallest use.
    const use = (d) => all([d, d, d]).find((m) => m.d === d)?.good ?? -99;
    return { action: { t: 'trade', die: [...dice].sort((a, b) => use(a) - use(b))[0].id } };
  }
  if (toAct(view) !== role) return null;
  if (view.held || view.bonus) {
    const extra = view.held ? 'token' : 'bonus';
    const value = view.held?.value ?? view.bonus;
    const [best] = SLOTS.filter((s) => canPlace(view, role, s.id, value, extra))
      .map((s) => ({ s, good: rate(view, s.role ? s.role[0] : me, s, value, 3) })).sort((a, b) => b.good - a.good);
    return { action: { t: 'extra', slot: best && best.good > -10 ? best.s.id : null }, quick: true };
  }
  // Never waste a die that the axis or the engines need.
  const moves = all(dice);
  const careful = moves.map((m) => {
    if (must.includes(m.slot.id) || !must.length) return m;
    const rest = dice.filter((d) => d !== m.d);
    const lost = must.reduce((sum, id) => {
      const slot = SLOTS.find((s) => s.id === id);
      const best = (list) => Math.max(...list.map((d) => rate(view, me, slot, d.value, 2)));
      return sum + Math.max(0, best(dice) - best(rest));
    }, 0);
    return { ...m, good: m.good - lost };
  }).sort((a, b) => b.good - a.good);
  const [best] = careful;
  if (!best) return null;
  if (best.good < 0 && view.skills.includes('flip') && !view.spent.includes(`flip-${role}`)) {
    // Turn a die to its other side, if that helps.
    const turned = dice.map((d) => ({ d, good: Math.max(...all(dice.map((x) => (x === d ? { ...x, value: 7 - x.value } : x))).map((m) => m.good)) })).sort((a, b) => b.good - a.good)[0];
    if (turned.good > best.good + 10) return { action: { t: 'skill', id: 'flip', die: turned.d.id }, say: ['I turn a die to its other side.'] };
  }
  if (best.good < 0 && view.skills.includes('swap') && !view.used.includes('swap') && view.dice[role === 'pilot' ? 'copilot' : 'pilot'].some((d) => !d.used)) {
    return { action: { t: 'skill', id: 'swap', die: best.d.id }, say: ['My dice do not fit. Let us swap one.'] };
  }
  if (best.good < -40 && view.rerolls) return { action: { t: 'reroll' }, say: ['My dice do not fit at all. Let us roll again.'] };
  const second = careful.find((m) => m.slot.group !== best.slot.group);
  return {
    action: { t: 'place', die: best.d.id, slot: best.slot.id, change: best.change },
    say: dieWords(second, best),
  };
}
