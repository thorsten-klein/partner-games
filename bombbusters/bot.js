// Bomb Busters: a computer player counts all ways the closed wires can lie.
// Wires are sorted, and it knows how many of each kind are left.
import { canCut, canPoint, canSolo, mayDetect, mayUseGear, mustHit, onlyReds, passCost, usable, whyNot } from './rules.js';
import { LIMITS, MISSIONS } from './missions.js';

const EPS = 1e-9;

// All choices of `count` out of a list. Some markers show one wire too many.
const choose = (list, count) => (count === 0 ? [[]] : list.flatMap((x, i) => choose(list.slice(i + 1), count - 1).map((r) => [x, ...r])));
const over = (n, k) => {
  let all = 1;
  for (let i = 0; i < k; i++) all = all * (n - i) / (i + 1);
  return all;
};
const isPublic = (w) => w.cut || w.known !== undefined;
const real = (w) => (w.cut ? w.value : w.known);

// Can this wire be of this kind? Tokens and answers tell something about it.
function fits(wire, kind) {
  if (isPublic(wire)) return real(wire) === kind.value && (!kind.size || !wire.size || wire.size === kind.size);
  if (wire.not?.includes(kind.value)) return false;
  const { info } = wire;
  if (!info) return true;
  if (typeof info === 'number' || info === 'yellow') return info === kind.value;
  if (info[0] === '!') return kind.value !== Number(info.slice(1)) && kind.value !== 'red';
  if (info === 'even' || info === 'odd') return typeof kind.value === 'number' && (kind.value % 2 === 0) === (info === 'even');
  return kind.value !== 'red'; // x1, x2, x3
}

// Can these wires of a stand, from a to b, be all wires of this kind there?
function block(stand, a, b, kind) {
  const part = stand.wires.slice(a, b);
  const token = part.find((w) => !w.cut && String(w.info ?? '').startsWith('x'));
  if (token && token.info !== `x${part.length}`) return false;
  for (const { value, ids } of stand.has ?? []) {
    // Somebody said yes, so one of those wires has this value.
    if (value === kind.value && !stand.wires.some((w) => ids.includes(w.id) && (part.includes(w)))) return false;
  }
  for (const { same, ids } of stand.labels ?? []) {
    const inside = part.filter((w) => ids.includes(w.id)).length;
    if (same ? inside === 1 : inside === 2) return false;
  }
  return true;
}

const EXTRA = { yellow: 0.1, red: 0.5 }; // where these wires are sorted
// All ways to pick the real wires of this color. They must fit to what I see.
const markersFor = ({ markers }, kind, seen) => choose(markers[kind].sizes, markers[kind].count).filter((list) => seen(kind).every((s) => list.includes(s)));

// Returns for each closed wire the chance of each value: Map(id -> { value: chance }).
export function chances(view, me) {
  const unsorted = (w) => w.x && !isPublic(w);
  const own = view.stands.filter((s) => s.owner === me).flatMap((s) => s.wires);
  const mine = own.filter((w) => w.value);
  const others = view.stands.filter((s) => s.owner !== me);
  // Known wires at the end of a stand do not need any place.
  const fixed = others.flatMap((s) => s.wires).filter((w) => w.x && isPublic(w)).map((w) => ({ value: real(w), kind: real(w) }));
  const stands = others.map((s) => ({ ...s, wires: s.wires.filter((w) => !w.x) }));
  // Unsorted wires can be anything. They are all alike for the count.
  const bag = [...others.flatMap((s) => s.wires).filter(unsorted), ...own.filter((w) => !w.value)];
  const blueBag = MISSIONS[view.mission - 1].rule === 'locked';
  const result = new Map([...stands.flatMap((s) => s.wires).filter((w) => !w.cut), ...bag].map((w) => [w.id, {}]));
  const seen = (kind) => mine.filter((w) => w.kind === kind).map((w) => w.size);
  const gone = (value) => mine.filter((w) => w.value === value).length + fixed.filter((w) => w.value === value).length;
  // All kinds of wires that are left, if these are the real yellow and red ones.
  const kindsFor = (markers) => Array.from({ length: view.blue }, (_, i) => i + 1).flatMap((n) => [
    { value: n, count: 4 - gone(n) },
    ...Object.entries(EXTRA).map(([kind, extra]) => ({ value: kind, count: 1, size: n + extra }))
      .filter(({ value, size }) => markers[value].includes(size) && !seen(value).includes(size)),
  ]);
  const run = (stands_) => {
    let all = 0;
    for (const yellow of markersFor(view, 'yellow', seen)) {
      for (const red of markersFor(view, 'red', seen)) all += countWays(stands_, bag, kindsFor({ yellow, red }), result, blueBag);
    }
    return all;
  };
  // If the hints do not fit together, forget the soft ones.
  const all = run(stands) || run(stands.map((s) => ({ ...s, has: [], labels: [] })))
    || run(stands.map((s) => ({ ...s, has: [], labels: [], wires: s.wires.map((w) => ({ ...w, not: [] })) })));
  for (const map of result.values()) for (const value of Object.keys(map)) map[value] /= all || 1;
  return result;
}

// Fills the stands from left to right, kind by kind. A state is the position on each stand.
// The last place of a state counts the unsorted wires that are used.
function countWays(stands, bag, kinds, result, blueBag) {
  const steps = [];
  const base = Math.max(bag.length, ...stands.map((s) => s.wires.length)) + 1;
  const size = stands.length + 1;
  const pack = (list) => list.reduce((sum, x) => sum * base + x, 0);
  const unpack = (key) => { const list = new Array(size); for (let i = size - 1; i >= 0; i--) { list[i] = key % base; key = Math.floor(key / base); } return list; };
  const start = pack(new Array(size).fill(0));
  const end = pack([...stands.map((s) => s.wires.length), bag.length]);
  let front = new Map([[start, 1]]);
  for (const kind of kinds) {
    // For each stand and position: how many wires of this kind can start there?
    const okay = stands.map((stand) => stand.wires.concat(null).map((_, at) => {
      const list = [];
      for (let n = 0; n <= kind.count && at + n <= stand.wires.length; n++) {
        if (n && !fits(stand.wires[at + n - 1], kind)) break;
        if (block(stand, at, at + n, kind)) list.push(n);
      }
      return list;
    }));
    const next = new Map();
    const moves = [];
    for (const [key, ways] of front) {
      const at = unpack(key);
      const spread = (i, left, now) => {
        if (i === stands.length) {
          const free = bag.length - at[i];
          if (left > free || (left && blueBag && typeof kind.value !== 'number')) return;
          const to = now * base + at[i] + left;
          const weight = over(free, left);
          next.set(to, (next.get(to) ?? 0) + ways * weight);
          moves.push([key, to, weight]);
          return;
        }
        for (const n of okay[i][at[i]]) if (n <= left) spread(i + 1, left - n, now * base + at[i] + n);
      };
      spread(0, kind.count, 0);
    }
    steps.push({ kind, front, moves });
    front = next;
  }
  const total = front.get(end) ?? 0;
  if (!total) return 0;
  // Back again: how many ways lead to the end.
  let back = new Map([[end, 1]]);
  for (const { kind, front: before, moves } of steps.reverse()) {
    const now = new Map();
    for (const [from, to, weight] of moves) {
      const rest = (back.get(to) ?? 0) * weight;
      if (!rest) continue;
      now.set(from, (now.get(from) ?? 0) + rest);
      const ways = before.get(from) * rest;
      const [a, b] = [unpack(from), unpack(to)];
      const add = (wire, part) => {
        const map = result.get(wire.id);
        if (map) map[kind.value] = (map[kind.value] ?? 0) + part;
      };
      stands.forEach((stand, i) => { for (let p = a[i]; p < b[i]; p++) add(stand.wires[p], ways); });
      const n = b.at(-1) - a.at(-1);
      if (n) bag.forEach((wire) => add(wire, ways * n / bag.length));
    }
    back = now;
  }
  return total;
}

const blueOf = (stands) => stands.flatMap((s) => s.wires).filter((w) => !w.cut && !w.x && w.kind === 'blue');

// Before the first turn, and between turns.
const randomSide = (random) => (random() < 0.5 ? 'left' : 'right');
const ONE_TO_12 = Array.from({ length: 12 }, (_, i) => i + 1);

// Takes the limit that fits most of my wires.
function pickLimit(view, me, own) {
  if (view.players.find((p) => !view.limit[p]) !== me) return null;
  const fit = (card) => blueOf(own).filter((w) => LIMITS[card].ok(w.value)).length;
  return { action: { t: 'limit', card: [...view.limits].sort((a, b) => fit(b) - fit(a))[0] } };
}

function showMissing(own) {
  const none = new Set(own.flatMap((s) => s.none));
  const values = [...ONE_TO_12, 'yellow'].filter((v) => !none.has(v) && !own.some((s) => s.wires.some((w) => w.value === v)));
  return { action: { t: 'none', value: values[Math.floor(values.length / 2)] } };
}

// Shows a value that I have often. The others find its partners faster.
function showWire(view, me, own, { rule, token }) {
  const blue = blueOf(own).filter((w) => !w.info);
  const count = (w) => blue.filter((x) => x.value === w.value).length;
  const same = (w) => own.find((s) => s.wires.includes(w)).wires.filter((x) => x.value === w.value).length;
  const [wire] = blue.filter((w) => token !== 'count' || same(w) < 4)
    .sort((a, b) => count(b) - count(a) || Math.abs(a.value - 6) - Math.abs(b.value - 6));
  if (rule !== 'liar' || me !== view.captain) return { action: { t: 'info', wire: wire.id } };
  // Not this number: say the value next to the real one.
  return { action: { t: 'info', wire: wire.id, value: wire.value > 6 ? wire.value - 1 : wire.value + 1 } };
}

// The parts of the game before the first turn and between turns.
const PREPARE = {
  limits: pickLimit,
  info(view, me, own, random) {
    const plan = MISSIONS[view.mission - 1];
    if (plan.rule === 'arrow' && !view.arrow && view.captain === me) return { action: { t: 'arrow', side: randomSide(random) } };
    if (!view.todo[me]) return null;
    return plan.rule === 'missing' ? showMissing(own) : showWire(view, me, own, plan);
  },
  tokens(view, me, own, random) {
    if (view.queue[0] !== me) return null;
    const have = (v) => own.some((s) => s.wires.some((w) => !w.cut && w.value === v && !w.info));
    if (MISSIONS[view.mission - 1].rule === 'tokens') return { action: { t: 'token', value: view.offer.find(have) ?? view.offer[0] } };
    // Give a number that is still in the game and not cut often.
    const open = ONE_TO_12.filter((v) => !view.cut[v]);
    return { action: { t: 'token', value: open[Math.floor(random() * open.length)] ?? 'yellow' } };
  },
  swap(view, me, own) {
    if (view.swap.to !== me) return null;
    const wires = own.flatMap((s) => s.wires).filter((w) => !w.cut && !w.x);
    const count = (w) => wires.filter((x) => x.value === w.value).length;
    // Give away a wire that has no partner on my side.
    return { action: { t: 'swap', wire: wires.sort((a, b) => (a.kind === 'red') - (b.kind === 'red') || count(a) - count(b))[0].id } };
  },
};

function wireCost(more, wires) {
  if (more.gear || more.ray) return 0.12;
  if (wires.length === 2) return 0.25;
  return 0;
}

function missCost(view, danger, lifeCost) {
  if (view.stable) return 0;
  if (danger) return 4;
  return lifeCost;
}

// All things I can say about the closed wires, with their chances.
// Rates one way to cut: how likely it works, and how bad it would be if not.
function rateCut(view, me, odds, { stand, wires, value, more = {} }) {
  const at = (w, v) => odds.get(w.id)?.[v] ?? 0;
  const list = [value, more.value2].filter((v) => v !== undefined);
  const hit = (w) => list.reduce((sum, v) => sum + at(w, v), 0);
  const p = Math.min(1, 1 - wires.reduce((all, w) => all * (1 - Math.min(1, hit(w))), 1));
  const deadly = MISSIONS[view.mission - 1].rule === 'deadly';
  const red = view.stable ? 0 : wires.reduce((all, w) => all * (at(w, 'red') + (deadly ? at(w, view.cards[0]) : 0)), 1);
  const cost = wireCost(more, wires) * (p > 0.999 ? 0.3 : 1);
  const miss = missCost(view, mustHit(view, me) && !view.stable, 1 / Math.max(1, view.lives - 0.5));
  return { value, wires: wires.map((w) => w.id), p, red, good: p - (1 - p) * miss - red * 3 - cost, to: stand.owner, ...more };
}

// All ways to cut this value on this stand: one wire, or more with a tool.
function waysToCut(view, me, { stand, closed, plain, value, ready }) {
  const ways = closed.map((wire) => ({ wires: [wire] }));
  if (value !== 'yellow') {
    if (mayDetect(view, me)) plain.slice(1).forEach((wire, i) => ways.push({ wires: [plain[i], wire] }));
    if (ready(3)) plain.slice(2).forEach((_, i) => ways.push({ wires: plain.slice(i, i + 3), more: { gear: 3 } }));
    if (ready(5) && plain.length) ways.push({ wires: plain, more: { gear: 5 } });
  }
  return ways.map((way) => ({ stand, value, ...way }));
}

// The X-ray looks for two values at once.
const raysFor = (stand, plain, values) => values.flatMap((value, i) => values.slice(i + 1).flatMap((value2) =>
  plain.map((wire) => ({ stand, wires: [wire], value, more: { ray: true, value2 } }))));

function guesses(view, me, odds, values) {
  const ready = (id) => view.gear.some((g) => g.id === id && g.open && !g.used) && mayUseGear(view, me, id);
  const ways = view.stands.filter((s) => s.owner !== me).flatMap((stand) => {
    const closed = stand.wires.filter((w) => canPoint(view, me, stand, w));
    const plain = closed.filter((w) => !w.x);
    return [...values.flatMap((value) => waysToCut(view, me, { stand, closed, plain, value, ready })), ...(ready(10) ? raysFor(stand, plain, values) : [])];
  });
  return ways.map((way) => rateCut(view, me, odds, way)).sort((a, b) => b.good - a.good);
}

// The three red wires, or the four equal ones: the most likely set.
function wireSet(view, me, odds, value, count) {
  const own = view.stands.filter((s) => s.owner === me).flatMap((s) => s.wires).filter((w) => !w.cut && w.value === value).map((w) => ({ id: w.id, p: 1 }));
  const rest = view.stands.filter((s) => s.owner !== me).flatMap((s) => s.wires).filter((w) => !w.cut)
    .map((w) => ({ id: w.id, p: odds.get(w.id)?.[value] ?? 0 })).sort((a, b) => b.p - a.p);
  const set = [...own, ...rest].slice(0, count);
  return { wires: set.map((w) => w.id), p: set.length === count ? set.reduce((all, w) => all * w.p, 1) : 0 };
}

// Equipment that helps at once.
const useGear = (id, more, ...say) => ({ action: { t: 'gear', id, ...more }, say });

// Two wires side by side for a label: equal blue ones, or different ones.
function labelPair(own, same) {
  const free = (w) => w && !w.cut && !w.x && !w.info;
  const fit = (w, n) => free(w) && free(n) && (same ? w.kind === 'blue' && w.value === n.value : w.value !== n.value);
  for (const { wires } of own) {
    const at = wires.findIndex((w, i) => fit(w, wires[i + 1]));
    if (at >= 0) return [wires[at].id, wires[at + 1].id];
  }
  return null;
}

function label(own, id) {
  const wires = labelPair(own, id === 12);
  return wires && useGear(id, { wires }, 'I put a label on two of my wires.');
}

// Equipment that is good at any time, the best one first. Each returns a move or null.
const GOOD_GEAR = [
  [13, (view) => view.boxes && useGear(13, {}, 'I look for more equipment.')],
  [6, (view) => view.lives < view.maxLives && useGear(6, {}, 'I turn the clock back. We get a life.')],
  [7, (view) => {
    const careless = MISSIONS[view.mission - 1].rule === 'careless';
    const who = view.players.filter((p) => !view.detector.includes(p) && !(careless && p === view.captain)).slice(0, 2);
    return who.length > 0 && useGear(7, { who }, 'New batteries for the detector.');
  }],
  [4, (view, own) => {
    const wire = !MISSIONS[view.mission - 1].token && blueOf(own).find((w) => !w.info && view.cards[0] !== w.value);
    return wire && useGear(4, { wire: wire.id }, 'I show one more of my wires.');
  }],
  [12, (view, own) => label(own, 12)],
  [1, (view, own) => label(own, 1)],
];

function askRadar(view, me, best) {
  const value = best.value === 'yellow' ? usable(view, me).find((w) => w.value !== 'yellow')?.value : best.value;
  const known = view.news?.type === 'radar' && view.news.value === value;
  return value && !known ? useGear(8, { value }, 'I am not sure, so I ask the radar for {0}.', value) : null;
}

function gearNow(view, me, own, best) {
  const open = new Set(view.gear.filter((g) => g.open && !g.used && mayUseGear(view, me, g.id)).map((g) => g.id));
  for (const [id, job] of GOOD_GEAR) {
    const move = open.has(id) && job(view, own);
    if (move) return move;
  }
  if (!best || best.p > 0.75) return null;
  const radar = open.has(8) ? askRadar(view, me, best) : null;
  if (radar) return radar;
  const risky = !view.stable && (best.red > 0.02 || best.p < 0.5);
  return open.has(9) && risky ? useGear(9, {}, 'This is risky, so I use the stabilizer.') : null;
}

function cutWords(gear, ray, percent, best, value, wires, other) {
  if (gear || ray) return ['With this tool the chance is {0} %.', percent];
  if (best.p > 1 - EPS) return ['This wire must be {0}. Nothing else is possible.', value];
  if (wires.length === 2) return ['I use my double detector for {0}. The chance is about {1} %.', value, percent];
  if (other && percent === 50) return ['I had to decide between two wires, and had a 50:50 chance.'];
  return ['I look for {0}. The chance is {1} %.', value, percent];
}

// Plays a number that the other one can hardly cut: cut before, or on my side.
function hideCard(view, me, own, random) {
  if (view.guess.by !== me) return null;
  const rate = (n) => own.flatMap((s) => s.wires).filter((w) => w.value === n).length + (view.cut[n] ?? 0) + random() * 0.1;
  return { action: { t: 'guess', card: [...view.held[me]].sort((a, b) => rate(b) - rate(a))[0] } };
}

// Who can cut this number best? Somebody who has to have it, me first.
function pickCutter(view, me, random) {
  if (view.active !== me) return null;
  const yes = view.stands.filter((s, i) => view.news?.answers?.[i]).map((s) => s.owner);
  const who = yes.includes(me) ? me : yes[Math.floor(random() * yes.length)];
  return { action: { t: 'cutter', who } };
}

// Anybody may go next. The one who is sure goes first. The others wait a little.
function claim({ view, memory, now }, sure) {
  const key = JSON.stringify(view.news) + view.last;
  if (memory.key !== key) Object.assign(memory, { key, since: now });
  const wait = memory.since + (sure ? 600 : 3500) - now;
  return wait > 0 ? { wait } : { action: { t: 'snip' } };
}

// Moves without any risk.
function safeMove(seat) {
  const { view, me, rule, free, values } = seat;
  const reds = onlyReds(view, me);
  if (reds && free) return claim(seat, true);
  if (reds) return rule === 'three' ? null : { action: { t: 'reds' } };
  const alone = values.find((v) => canSolo(view, me, v));
  if (alone === undefined) return null;
  return free ? claim(seat, true) : { action: { t: 'solo', value: alone }, say: ['I have all wires that are left of this value.'] };
}

function cutFour({ view, me, values }, odds) {
  if (view.done) return null;
  const { wires, p } = wireSet(view, me, odds, view.cards[0], 4);
  return p > 0.97 || !values.length ? { action: { t: 'four', wires }, say: ['These are the four wires. The chance is {0} %.', Math.round(p * 100)] } : null;
}

// The special jobs of the single missions.
const JOBS = {
  three({ view, me }, odds) {
    if (view.done) return null;
    const { wires, p } = wireSet(view, me, odds, 'red', 3);
    return p > 1 - EPS || onlyReds(view, me) ? { action: { t: 'three', wires }, say: ['I know the red wires. The chance is {0} %.', Math.round(p * 100)] } : null;
  },
  four: cutFour,
  noble: cutFour,
  // Yellow wires bring lives, so look for them early.
  trip({ view, me, values, memory }, odds) {
    const [top] = view.stands.filter((s) => s.owner !== me).flatMap((s) => s.wires).filter((w) => !w.cut)
      .map((w) => ({ id: w.id, p: odds.get(w.id)?.yellow ?? 0, red: odds.get(w.id)?.red ?? 0 })).sort((a, b) => b.p - b.red - a.p + a.red);
    if (top?.p > 0.97 || (top && !values.length && passCost(view, me) === null)) return { action: { t: 'trip', wire: top.id }, say: ['This wire must be yellow.'] };
    memory.trip = top;
    return null;
  },
};

// The captain only cuts the turned wire if it is sure, and the other wire too.
function cutTurned({ view, me, rule, closed }, odds, ideas) {
  const flip = rule === 'flip' && view.captain === me && closed.find((w) => w.flip);
  if (!flip) return null;
  const [value, p = 0] = Object.entries(odds.get(flip.id) ?? {}).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (value === 'red' || (ideas.length && p <= 1 - EPS)) return null;
  const v = value === 'yellow' ? value : Number(value);
  const same = usable(view, me).filter((w) => w.value === v).length;
  const all = v === 'yellow' ? view.markers.yellow.count : 4;
  if (same + 1 === all - (view.cut[v] ?? 0)) return { action: { t: 'solo', value: v, flip: true } };
  const chance = (w) => odds.get(w.id)?.[v] ?? 0;
  const [top] = view.stands.filter((s) => s.owner !== me).flatMap((s) => s.wires.filter((w) => !w.cut)).sort((a, b) => chance(b) - chance(a));
  return top && (chance(top) > 1 - EPS || !ideas.length) ? { action: { t: 'cut', value: v, wires: [top.id], flip: true } } : null;
}

// Other moves that are better than a bad cut.
function insteadOf({ view, me, rule, memory }, best) {
  const p = best?.p ?? 0;
  if (rule === 'trip' && memory.trip && memory.trip.p - memory.trip.red * 3 > p) return { action: { t: 'trip', wire: memory.trip.id } };
  const canChange = rule === 'prank' && view.captain === me && !view.changed && !view.stable && view.limits.length > 1;
  return canChange && p < 0.6 ? { action: { t: 'change' }, say: ['This limit does not help us. I take a new one.'] } : null;
}

function cutBest(best, ideas) {
  const percent = Math.round(best.p * 100);
  const other = ideas.find((x) => x !== best && x.wires.length === 1 && Math.abs(x.p - best.p) < 0.02);
  const { value, wires, gear, ray, value2 } = best;
  return {
    action: { t: 'cut', value, wires, ...(gear && { gear }), ...(ray && { ray, value2 }) },
    say: cutWords(gear, ray, percent, best, value, wires, other),
  };
}

function cutSomething(seat) {
  const { view, me, rule, own, free, values } = seat;
  const odds = chances(view, me);
  const job = JOBS[rule]?.(seat, odds);
  if (job) return job;
  const ideas = guesses(view, me, odds, values);
  const turned = cutTurned(seat, odds, ideas);
  if (turned) return turned;
  const [best] = ideas;
  if (free) return claim(seat, best?.p > 1 - EPS);
  const help = gearNow(view, me, own, best) ?? insteadOf(seat, best);
  if (help) return help;
  const pass = passCost(view, me);
  if (best && (pass === null || canCut(view, me))) return cutBest(best, ideas);
  return pass === null ? null : { action: { t: 'skip' } };
}

export function think(view, me, { memory, random, now }) {
  if (!view.players.includes(me) || view.phase === 'over') return null;
  const { rule } = MISSIONS[view.mission - 1];
  const own = view.stands.filter((s) => s.owner === me);
  if (view.phase !== 'play') return PREPARE[view.phase]?.(view, me, own, random) ?? null;
  if (rule === 'arrow' && !view.arrow) return (view.chooser ?? view.captain) === me ? { action: { t: 'arrow', side: randomSide(random) } } : null;
  if (view.guess && !view.guess.card) return hideCard(view, me, own, random);
  if (rule === 'bat' && !view.turn) return pickCutter(view, me, random);
  const closed = own.flatMap((s) => s.wires).filter((w) => !w.cut);
  const free = rule === 'snip' && !view.turn;
  const myTurn = free ? view.last !== me : view.turn === me;
  if (!closed.length || !myTurn) return null;
  const values = [...new Set(usable(view, me).map((w) => w.value))].filter((v) => !whyNot(view, me, v));
  const seat = { view, me, memory, now, rule, own, closed, free, values };
  return safeMove(seat) ?? cutSomething(seat);
}
