// Sky Team: a computer pilot tries all its dice on all fields and rates them.
// It cannot see the dice of the other one.
import { LEAK, ROUNDS, SLOTS, canPlace } from './rules.js';

const FIELD = { axis: 'the axis', engine: 'the engines', gear: 'the landing gear', flaps: 'the flaps', brakes: 'the brakes', radio: 'the radio', coffee: 'coffee', fuel: 'the fuel' };
const steps = (view, sum) => (sum <= view.marks.low ? 0 : sum <= view.marks.high ? 1 : 2);

function rate(view, me, { group, id }, v, left) {
  const other = me === 'p' ? 'c' : 'p';
  const last = view.planes.length - 1;
  const roundsLeft = ROUNDS - view.round; // rounds that still move the plane, this one included
  const flight = last - view.position;
  if (group === 'axis') {
    const o = view.placed[`axis-${other}`]?.value;
    if (o) {
      const tilt = view.axis + (me === 'p' ? v - o : o - v);
      if (Math.abs(tilt) >= 3) return -100;
      return (view.round === ROUNDS && tilt ? -60 : 0) + 14 - Math.abs(tilt) * 7;
    }
    // First on the axis: stay in the middle, and lean against the tilt.
    const want = 3.5 - (me === 'p' ? 1 : -1) * view.axis;
    return 13 - Math.abs(v - want) * 3;
  }
  if (group === 'engine') {
    const o = view.placed[`engine-${other}`]?.value;
    const danger = (n) => view.planes.slice(view.position, view.position + n).some(Boolean) || view.position + n > last;
    const need = Math.max(0, flight) / Math.max(1, roundsLeft);
    if (view.round === ROUNDS) return o ? (v + o <= view.marks.brake ? 14 : -60) : 14 - v * 2.5;
    const value = (n) => (danger(n) ? -100 : 12 - Math.abs(n - need) * 6 - (roundsLeft === 1 && n < flight ? 90 : 0) - (flight - n > (roundsLeft - 1) * 2 ? 90 : 0));
    if (o) return value(steps(view, v + o));
    // The other one has some dice left and picks a good one.
    const best = [1, 2, 3, 4, 5, 6].map((x) => value(steps(view, v + x))).sort((a, b) => b - a);
    return (best[0] + best[1] + best[2]) / 3 - (best.filter((x) => x < -50).length) * 1.5;
  }
  if (group === 'radio') return view.planes[view.position + v - 1] ? 13 - v + (v <= 2 ? 3 : 0) : -3;
  if (group === 'fuel') {
    // What is left after this round must be enough for the others, with a small die each.
    if (v > view.fuel) return -100;
    return (view.fuel < LEAK + roundsLeft * 2 ? 24 : 13) - v * 2.4;
  }
  if (group === 'coffee') return view.coffee < 3 ? 3 + (left > 2 ? 1 : 0) : -6;
  if (group === 'brakes') return view.switches[id] ? -5 : 8;
  return view.switches[id] ? -5 : 10 + (view.round > 4 ? 3 : 0);
}

export function think(view, player, { random }) {
  const { role } = view;
  if (!role || view.phase === 'over') return null;
  if (view.phase === 'talk') return view.ready.includes(role) ? null : { action: { t: 'ready' } };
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
  if (view.turn !== role) return null;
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
  if (best.good < -40 && view.rerolls) return { action: { t: 'reroll' }, say: ['My dice do not fit at all. Let us roll again.'] };
  const second = careful.find((m) => m.slot.group !== best.slot.group);
  return {
    action: { t: 'place', die: best.d.id, slot: best.slot.id, change: best.change },
    say: second && best.good - second.good < 1 ? ['I had to decide between {0} and {1}. It was close.', FIELD[best.slot.group], FIELD[second.slot.group]]
      : best.change ? ['Thanks to the coffee I could change my die by {0}.', Math.abs(best.change)] : null,
  };
}
