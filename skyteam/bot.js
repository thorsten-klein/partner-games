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

const otherSide = (me) => (me === 'p' ? 'c' : 'p');

// How good is it to put the value `v` there? `left`: how many dice I have.
function rate(view, me, { group, id }, v, left) {
  const flight = view.planes.length - 1 - view.position;
  const moved = view.placed['engine-p'] && view.placed['engine-c'];
  const now = {
    me, id, left, flight, moved,
    other: otherSide(me),
    roundsLeft: ROUNDS - view.round, // rounds that still move the plane, this one included
    // How should the axis lean? To fly on, or level for the landing.
    lean: !moved && flight > 0 ? view.turns[view.position] : null,
  };
  return (RATES[group] ?? switchRate)(view, v, now);
}

const switchRate = (view, v, { id }) => switchValue(view, id);

// The rating for each group of fields.
const RATES = {
  axis(view, v, { me, other, lean }) {
    const goal = lean ? [...lean].sort((a, b) => Math.abs(a) - Math.abs(b))[0] : 0;
    const o = view.placed[`axis-${other}`]?.value;
    if (!o) {
      // First on the axis: stay in the middle, and lean against the tilt.
      const want = 3.5 + (me === 'p' ? 1 : -1) * (goal - view.axis);
      return 13 - Math.abs(v - want) * 3;
    }
    const tilt = view.axis + (me === 'p' ? v - o : o - v);
    if (Math.abs(tilt) >= 3) return -100;
    return (view.round === ROUNDS && tilt ? -60 : 0) + (lean && !lean.includes(tilt) ? -25 : 0) + 14 - Math.abs(tilt - goal) * 7;
  },
  engine: engineRate,
  trainee: (view, v, { roundsLeft }) => (view.tokens.length > (roundsLeft - 1) * 2 ? 15 : 9),
  ice(view, v, { me, other, id }) {
    const pair = view.placed[`ice-${other}${id.at(-1)}`];
    // The other one needs dice left to answer. Early in the round is best.
    const answers = view.dice[me === 'p' ? 'copilot' : 'pilot'].filter((d) => !d.used).length;
    return radioValue(pair, answers);
  },
  radio(view, v, { moved }) {
    const n = view.planes[view.position + v - 1];
    if (!n) return -3;
    // A plane right here blocks the flight. The next space is soon in the way, too.
    return 13 - v + smallDieValue(v, moved, n);
  },
  fuel(view, v, { roundsLeft }) {
    // What is left after this round must be enough for the others, with a small die each.
    if (v > view.fuel) return -100;
    return (view.fuel < LEAK + roundsLeft * 2 ? 24 : 13) - v * 2.4;
  },
  coffee: (view, v, { left }) => coffeeValue(view, left),
  brakes: (view, v, { id }) => (view.switches[id] ? -5 : 8),
};

// Is it bad to fly `n` spaces now: a plane, the end of the way, or a wrong turn?
function isDanger(view, n) {
  const way = [view.position, view.position + n];
  if (way[1] > view.planes.length - 1 || view.planes.slice(...way).some(Boolean)) return true;
  const level = view.placed['axis-p'] && view.placed['axis-c']; // the axis is done for this round
  return Boolean(level) && view.turns.slice(...way).some((t) => t && !t.includes(view.axis));
}

function engineRate(view, v, { other, roundsLeft, flight, lean }) {
  const o = view.placed[`engine-${other}`]?.value;
  const wind = windOf(view);
  const level = view.placed['axis-p'] && view.placed['axis-c'];
  // A leak: both engines should be the same.
  const leak = leakCost(view, o, v);
  if (view.round === ROUNDS) return lastRoundValue(o, v, wind, view, leak);
  const need = Math.max(0, flight) / Math.max(1, roundsLeft);
  const value = (n) => speedValue((x) => isDanger(view, x), n, need, roundsLeft, flight);
  if (o) {
    const early = !level && (lean || view.turns[view.position + 1]) ? 9 : 0; // first the axis
    return value(steps(view, v + o + wind)) - leak - early;
  }
  // The other one has some dice left and picks a good one.
  const best = [1, 2, 3, 4, 5, 6].map((x) => value(steps(view, v + x + wind))).sort((a, b) => b - a);
  return (best[0] + best[1] + best[2]) / 3 - (best.filter((x) => x < -50).length) * 1.5 - leak;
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

const byGood = (a, b) => b.good - a.good;
const openDice = (view, role) => view.dice[role].filter((d) => !d.used);

function talk(view, role) {
  if (view.ready.includes(role)) return null;
  const id = view.round === 1 && role === 'pilot' && !view.ready.length ? pickSkills(view) : null;
  return { action: id ? { t: 'choose', id } : { t: 'ready' } };
}

// All ways to place one of these dice, the best one first. Coffee changes a die.
function movesFor({ view, role, me, must, random }, list) {
  return list.flatMap((d) => SLOTS.flatMap((slot) => [0, -1, 1, -2, 2, -3, 3].map((change) => ({ d, slot, change, v: d.value + change }))))
    .filter(({ slot, change, v }) => Math.abs(change) <= view.coffee && v > 0 && v < 7 && canPlace(view, role, slot.id, v))
    .filter(({ slot }) => list.length > must.length || must.includes(slot.id))
    .map((m) => ({ ...m, good: rate(view, me, m.slot, m.v, list.length) - Math.abs(m.change) * 2.5 + random() * 0.1 }))
    .sort(byGood);
}

const useOf = (seat, d) => movesFor(seat, [d, d, d]).find((m) => m.d === d)?.good ?? -99;

// Keeps dice that have a good field.
function rollAgain(seat) {
  const { view, dice } = seat;
  if (view.reroll.mine) return null;
  const bad = dice.filter((d) => useOf(seat, d) < 9);
  return { action: { t: 'pick', dice: (bad.length ? bad : dice).map((d) => d.id) } };
}

// Gives the die with the smallest use.
function trade(seat) {
  if (seat.view.trade.role === seat.role) return null;
  return { action: { t: 'trade', die: [...seat.dice].sort((a, b) => useOf(seat, a) - useOf(seat, b))[0].id } };
}

function placeExtra({ view, role, me }) {
  const extra = view.held ? 'token' : 'bonus';
  const value = view.held?.value ?? view.bonus;
  const [best] = SLOTS.filter((s) => canPlace(view, role, s.id, value, extra))
    .map((s) => ({ s, good: rate(view, s.role ? s.role[0] : me, s, value, 3) })).sort(byGood);
  return { action: { t: 'extra', slot: best && best.good > -10 ? best.s.id : null }, quick: true };
}

// Never waste a die that the axis or the engines need.
function careful({ view, me, must, dice }, m) {
  if (must.includes(m.slot.id) || !must.length) return m;
  const rest = dice.filter((d) => d !== m.d);
  const lost = must.reduce((sum, id) => {
    const slot = SLOTS.find((s) => s.id === id);
    const best = (list) => Math.max(...list.map((d) => rate(view, me, slot, d.value, 2)));
    return sum + Math.max(0, best(dice) - best(rest));
  }, 0);
  return { ...m, good: m.good - lost };
}

// Turns a die to its other side, if that helps.
function turnDie(seat, best) {
  const { view, role, dice } = seat;
  if (!view.skills.includes('flip') || view.spent.includes(`flip-${role}`)) return null;
  const flipped = (d) => dice.map((x) => (x === d ? { ...x, value: 7 - x.value } : x));
  const [turned] = dice.map((d) => ({ d, good: Math.max(...movesFor(seat, flipped(d)).map((m) => m.good)) })).sort(byGood);
  return turned.good > best.good + 10 ? { action: { t: 'skill', id: 'flip', die: turned.d.id }, say: ['I turn a die to its other side.'] } : null;
}

function askSwap({ view, role }, best) {
  const other = role === 'pilot' ? 'copilot' : 'pilot';
  const can = view.skills.includes('swap') && !view.used.includes('swap') && openDice(view, other).length > 0;
  return can ? { action: { t: 'skill', id: 'swap', die: best.d.id }, say: ['My dice do not fit. Let us swap one.'] } : null;
}

// No die fits well: is there help?
function getHelp(seat, best) {
  if (best.good >= 0) return null;
  const help = turnDie(seat, best) ?? askSwap(seat, best);
  if (help || best.good >= -40 || !seat.view.rerolls) return help;
  return { action: { t: 'reroll' }, say: ['My dice do not fit at all. Let us roll again.'] };
}

function placeDie(seat) {
  const moves = movesFor(seat, seat.dice).map((m) => careful(seat, m)).sort(byGood);
  const [best] = moves;
  if (!best) return null;
  const help = getHelp(seat, best);
  if (help) return help;
  const second = moves.find((m) => m.slot.group !== best.slot.group);
  return {
    action: { t: 'place', die: best.d.id, slot: best.slot.id, change: best.change },
    say: dieWords(second, best),
  };
}

export function think(view, player, { random }) {
  const { role } = view;
  if (!role || view.phase === 'over') return null;
  if (view.phase === 'talk') return talk(view, role);
  const me = role === 'pilot' ? 'p' : 'c';
  const seat = { view, role, me, random, dice: openDice(view, role), must: [`axis-${me}`, `engine-${me}`].filter((s) => !view.placed[s]) };
  if (view.reroll) return rollAgain(seat);
  if (view.trade) return trade(seat);
  if (toAct(view) !== role) return null;
  return view.held || view.bonus ? placeExtra(seat) : placeDie(seat);
}
