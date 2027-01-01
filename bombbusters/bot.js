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
  const run = (stands_) => {
    let all = 0;
    for (const yellow of choose(view.markers.yellow.sizes, view.markers.yellow.count)) {
      for (const red of choose(view.markers.red.sizes, view.markers.red.count)) {
        if (seen('yellow').some((s) => !yellow.includes(s)) || seen('red').some((s) => !red.includes(s))) continue;
        const kinds = [];
        for (let n = 1; n <= view.blue; n++) {
          kinds.push({ value: n, count: 4 - gone(n) });
          for (const [list, kind, extra] of [[yellow, 'yellow', 0.1], [red, 'red', 0.5]]) {
            if (list.includes(n + extra) && !seen(kind).includes(n + extra)) kinds.push({ value: kind, count: 1, size: n + extra });
          }
        }
        all += countWays(stands_, bag, kinds, result, blueBag);
      }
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
function prepare(view, me, own, random) {
  const { rule, token } = MISSIONS[view.mission - 1];
  if (view.phase === 'limits') {
    if (view.players.find((p) => !view.limit[p]) !== me) return null;
    // Take the limit that fits most of my wires.
    const fit = (card) => blueOf(own).filter((w) => LIMITS[card].ok(w.value)).length;
    return { action: { t: 'limit', card: [...view.limits].sort((a, b) => fit(b) - fit(a))[0] } };
  }
  if (view.phase === 'info') {
    if (rule === 'arrow' && !view.arrow && view.captain === me) return { action: { t: 'arrow', side: random() < 0.5 ? 'left' : 'right' } };
    if (!view.todo[me]) return null;
    if (rule === 'missing') {
      const none = new Set(own.flatMap((s) => s.none));
      const values = Array.from({ length: 12 }, (_, i) => i + 1).concat('yellow')
        .filter((v) => !none.has(v) && !own.some((s) => s.wires.some((w) => w.value === v)));
      return { action: { t: 'none', value: values[Math.floor(values.length / 2)] } };
    }
    // Show a value that I have often. The others find its partners faster.
    const blue = blueOf(own).filter((w) => !w.info);
    const count = (w) => blue.filter((x) => x.value === w.value).length;
    const same = (w) => own.find((s) => s.wires.includes(w)).wires.filter((x) => x.value === w.value).length;
    const wire = blue.filter((w) => token !== 'count' || same(w) < 4)
      .sort((a, b) => count(b) - count(a) || Math.abs(a.value - 6) - Math.abs(b.value - 6))[0];
    if (rule === 'liar' && me === view.captain) {
      // Not this number: say the value next to the real one.
      return { action: { t: 'info', wire: wire.id, value: wire.value > 6 ? wire.value - 1 : wire.value + 1 } };
    }
    return { action: { t: 'info', wire: wire.id } };
  }
  if (view.phase === 'tokens') {
    if (view.queue[0] !== me) return null;
    const have = (v) => own.some((s) => s.wires.some((w) => !w.cut && w.value === v && !w.info));
    if (rule === 'tokens') return { action: { t: 'token', value: view.offer.find(have) ?? view.offer[0] } };
    // Give a number that is still in the game and not cut often.
    const open = Array.from({ length: 12 }, (_, i) => i + 1).filter((v) => !view.cut[v]);
    return { action: { t: 'token', value: open[Math.floor(random() * open.length)] ?? 'yellow' } };
  }
  if (view.phase === 'swap') {
    if (view.swap.to !== me) return null;
    const wires = own.flatMap((s) => s.wires).filter((w) => !w.cut && !w.x);
    const count = (w) => wires.filter((x) => x.value === w.value).length;
    // Give away a wire that has no partner on my side.
    return { action: { t: 'swap', wire: wires.sort((a, b) => (a.kind === 'red') - (b.kind === 'red') || count(a) - count(b))[0].id } };
  }
  return null;
}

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
function guesses(view, me, odds, values) {
  const ideas = [];
  const danger = mustHit(view, me) && !view.stable;
  const lifeCost = 1 / Math.max(1, view.lives - 0.5);
  const ready = (id) => view.gear.some((g) => g.id === id && g.open && !g.used) && mayUseGear(view, me, id);
  const add = (stand, wires, value, more = {}) => {
    const at = (w, v) => odds.get(w.id)?.[v] ?? 0;
    const list = [value, more.value2].filter((v) => v !== undefined);
    const hit = (w) => list.reduce((sum, v) => sum + at(w, v), 0);
    const p = Math.min(1, 1 - wires.reduce((all, w) => all * (1 - Math.min(1, hit(w))), 1));
    const red = view.stable ? 0 : wires.reduce((all, w) => all * (at(w, 'red') + (MISSIONS[view.mission - 1].rule === 'deadly' ? at(w, view.cards[0]) : 0)), 1);
    const cost = wireCost(more, wires) * (p > 0.999 ? 0.3 : 1);
    const miss = missCost(view, danger, lifeCost);
    ideas.push({ value, wires: wires.map((w) => w.id), p, red, good: p - (1 - p) * miss - red * 3 - cost, to: stand.owner, ...more });
  };
  for (const stand of view.stands.filter((s) => s.owner !== me)) {
    const closed = stand.wires.filter((w) => canPoint(view, me, stand, w));
    const plain = closed.filter((w) => !w.x);
    for (const value of values) {
      closed.forEach((wire) => add(stand, [wire], value));
      if (value === 'yellow') continue;
      if (mayDetect(view, me)) plain.forEach((wire, i) => plain[i + 1] && add(stand, [wire, plain[i + 1]], value));
      if (ready(3)) plain.forEach((wire, i) => plain[i + 2] && add(stand, plain.slice(i, i + 3), value, { gear: 3 }));
      if (ready(5) && plain.length) add(stand, plain, value, { gear: 5 });
    }
    if (ready(10)) values.forEach((v, i) => values.slice(i + 1).forEach((value2) => closed.filter((w) => !w.x).forEach((wire) => add(stand, [wire], v, { ray: true, value2 }))));
  }
  return ideas.sort((a, b) => b.good - a.good);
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
function gearNow(view, me, own, best) {
  const open = new Set(view.gear.filter((g) => g.open && !g.used && mayUseGear(view, me, g.id)).map((g) => g.id));
  const use = (id, more, ...say) => ({ action: { t: 'gear', id, ...more }, say });
  if (open.has(13) && view.boxes) return use(13, {}, 'I look for more equipment.');
  if (open.has(6) && view.lives < view.maxLives) return use(6, {}, 'I turn the clock back. We get a life.');
  if (open.has(7)) {
    const who = view.players.filter((p) => !view.detector.includes(p) && !(MISSIONS[view.mission - 1].rule === 'careless' && p === view.captain)).slice(0, 2);
    if (who.length) return use(7, { who }, 'New batteries for the detector.');
  }
  if (open.has(4) && !MISSIONS[view.mission - 1].token) {
    const wire = blueOf(own).find((w) => !w.info && view.cards[0] !== w.value);
    if (wire) return use(4, { wire: wire.id }, 'I show one more of my wires.');
  }
  for (const id of [12, 1]) {
    if (!open.has(id)) continue;
    for (const stand of own) {
      const at = stand.wires.findIndex((w, i) => {
        const n = stand.wires[i + 1];
        return n && !w.cut && !n.cut && !w.x && !n.x && !w.info && !n.info && (id === 12 ? w.kind === 'blue' && w.value === n.value : w.value !== n.value);
      });
      if (at >= 0) return use(id, { wires: [stand.wires[at].id, stand.wires[at + 1].id] }, 'I put a label on two of my wires.');
    }
  }
  if (!best || best.p > 0.75) return null;
  if (open.has(8)) {
    const value = best.value === 'yellow' ? usable(view, me).find((w) => w.value !== 'yellow')?.value : best.value;
    if (value && !(view.news?.type === 'radar' && view.news.value === value)) return use(8, { value }, 'I am not sure, so I ask the radar for {0}.', value);
  }
  if (open.has(9) && !view.stable && (best.red > 0.02 || best.p < 0.5)) return use(9, {}, 'This is risky, so I use the stabilizer.');
  return null;
}

function cutWords(gear, ray, percent, best, value, wires, other) {
  if (gear || ray) return ['With this tool the chance is {0} %.', percent];
  if (best.p > 1 - EPS) return ['This wire must be {0}. Nothing else is possible.', value];
  if (wires.length === 2) return ['I use my double detector for {0}. The chance is about {1} %.', value, percent];
  if (other && percent === 50) return ['I had to decide between two wires, and had a 50:50 chance.'];
  return ['I look for {0}. The chance is {1} %.', value, percent];
}

export function think(view, me, { memory, random, now }) {
  if (!view.players.includes(me) || view.phase === 'over') return null;
  const { rule } = MISSIONS[view.mission - 1];
  const own = view.stands.filter((s) => s.owner === me);
  if (view.phase !== 'play') return prepare(view, me, own, random);
  if (rule === 'arrow' && !view.arrow) return (view.chooser ?? view.captain) === me ? { action: { t: 'arrow', side: random() < 0.5 ? 'left' : 'right' } } : null;
  if (view.guess && !view.guess.card) {
    if (view.guess.by !== me) return null;
    // Play a number that the other one can hardly cut: cut before, or on my side.
    const rate = (n) => own.flatMap((s) => s.wires).filter((w) => w.value === n).length + (view.cut[n] ?? 0) + random() * 0.1;
    return { action: { t: 'guess', card: [...view.held[me]].sort((a, b) => rate(b) - rate(a))[0] } };
  }
  if (rule === 'bat' && !view.turn) {
    if (view.active !== me) return null;
    // Who can cut this number best? Somebody who has to have it, me first.
    const yes = view.stands.filter((s, i) => view.news?.answers?.[i]).map((s) => s.owner);
    const who = yes.includes(me) ? me : yes[Math.floor(random() * yes.length)];
    return { action: { t: 'cutter', who } };
  }
  const closed = own.flatMap((s) => s.wires).filter((w) => !w.cut);
  if (!closed.length) return null;
  const free = rule === 'snip' && !view.turn;
  if (free ? view.last === me : view.turn !== me) return null;

  const values = [...new Set(usable(view, me).map((w) => w.value))].filter((v) => !whyNot(view, me, v));
  const claim = (sure) => {
    if (!free) return null;
    // The one who is sure goes first. The others wait a little.
    const key = JSON.stringify(view.news) + view.last;
    if (memory.key !== key) Object.assign(memory, { key, since: now });
    const wait = memory.since + (sure ? 600 : 3500) - now;
    return wait > 0 ? { wait } : { action: { t: 'snip' } };
  };
  if (onlyReds(view, me)) {
    if (free) return claim(true);
    if (rule !== 'three') return { action: { t: 'reds' } };
  }
  // Cutting alone is always safe.
  const alone = values.find((v) => canSolo(view, me, v));
  if (alone !== undefined && !onlyReds(view, me)) return claim(true) ?? { action: { t: 'solo', value: alone }, say: ['I have all wires that are left of this value.'] };

  const odds = chances(view, me);
  const pass = passCost(view, me);
  if (rule === 'three' && !view.done) {
    const { wires, p } = wireSet(view, me, odds, 'red', 3);
    if (p > 1 - EPS || onlyReds(view, me)) return { action: { t: 'three', wires }, say: ['I know the red wires. The chance is {0} %.', Math.round(p * 100)] };
  }
  if (['four', 'noble'].includes(rule) && !view.done) {
    const { wires, p } = wireSet(view, me, odds, view.cards[0], 4);
    if (p > 0.97 || !values.length) return { action: { t: 'four', wires }, say: ['These are the four wires. The chance is {0} %.', Math.round(p * 100)] };
  }
  if (rule === 'trip') {
    // Yellow wires bring lives, so look for them early.
    const list = view.stands.filter((s) => s.owner !== me).flatMap((s) => s.wires).filter((w) => !w.cut)
      .map((w) => ({ id: w.id, p: odds.get(w.id)?.yellow ?? 0, red: odds.get(w.id)?.red ?? 0 })).sort((a, b) => b.p - b.red - a.p + a.red);
    const [top] = list;
    if (top?.p > 0.97 || (top && !values.length && pass === null)) return { action: { t: 'trip', wire: top.id }, say: ['This wire must be yellow.'] };
    memory.trip = top;
  }
  const ideas = guesses(view, me, odds, values);
  if (rule === 'flip' && view.captain === me) {
    const flip = closed.find((w) => w.flip);
    // I only cut the turned wire if I am sure about it and about the other wire.
    const [value, p] = Object.entries(odds.get(flip?.id) ?? {}).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (flip && (p > 1 - EPS || !ideas.length) && value !== 'red') {
      const v = value === 'yellow' ? value : Number(value);
      const same = usable(view, me).filter((w) => w.value === v).length;
      if (same + 1 === (v === 'yellow' ? view.markers.yellow.count : 4) - (view.cut[v] ?? 0)) return { action: { t: 'solo', value: v, flip: true } };
      const top = view.stands.filter((s) => s.owner !== me).flatMap((s) => s.wires.filter((w) => !w.cut)).sort((a, b) => (odds.get(b.id)?.[v] ?? 0) - (odds.get(a.id)?.[v] ?? 0))[0];
      if (top && ((odds.get(top.id)?.[v] ?? 0) > 1 - EPS || !ideas.length)) return { action: { t: 'cut', value: v, wires: [top.id], flip: true } };
    }
  }
  const best = ideas[0];
  if (free) return claim(best?.p > 1 - EPS);
  const help = gearNow(view, me, own, best);
  if (help) return help;
  if (rule === 'trip' && memory.trip && memory.trip.p - memory.trip.red * 3 > (best?.p ?? 0)) return { action: { t: 'trip', wire: memory.trip.id } };
  if (rule === 'prank' && view.captain === me && !view.changed && !view.stable && view.limits.length > 1 && (!best || best.p < 0.6)) return { action: { t: 'change' }, say: ['This limit does not help us. I take a new one.'] };
  if (!best || (pass !== null && !canCut(view, me))) return pass === null ? null : { action: { t: 'skip' } };

  const percent = Math.round(best.p * 100);
  const other = ideas.find((x) => x !== best && x.wires.length === 1 && Math.abs(x.p - best.p) < 0.02);
  const { value, wires, gear, ray, value2 } = best;
  return {
    action: { t: 'cut', value, wires, ...(gear && { gear }), ...(ray && { ray, value2 }) },
    say: cutWords(gear, ray, percent, best, value, wires, other),
  };
}
