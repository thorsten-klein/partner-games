// Roll for Adventure: a computer player tries its moves on a copy of the table and rates what comes out.
import { seeded } from '../shared/random.js';
import { CHAINS, FOES, HEROES, LANDS, LINES, THORNS, TRACK, act, places, whyNot } from './rules.js';

// Much faster than structuredClone, and a turn needs hundreds of copies.
function copyOf(x) {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) {
    const list = new Array(x.length);
    for (let i = 0; i < x.length; i++) list[i] = copyOf(x[i]);
    return list;
  }
  const copy = {};
  for (const key in x) copy[key] = key === 'lastNews' || key === 'story' ? [] : copyOf(x[key]);
  return copy;
}
const combos = (list, n) => (n === 0 ? [[]] : list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map((rest) => [x, ...rest])));

function partDone(side, at) {
  if (side === 'A') {
    if (at.stones < THORNS.length) return at.path.length / THORNS[at.stones];
    return 0;
  }
  return (at.left.length + at.right.length) / 8;
}

// How far a land is on the way to its next stone, from 0 to 1.
function progress(view, land) {
  const at = view.lands[land];
  const side = view.sides[land];
  if (land === 'desert') return side === 'A' ? (at.one.length + 3 * at.two.length) / 9
    : (at.done.length * 2 + CHAINS.reduce((n, chain, i) => n + (at.done.includes(i) ? 0 : (chain.filter((c) => at.cells[c]).length / chain.length) ** 1.5), 0)) / 10;
  if (land === 'fortress') {
    if (side === 'A') return (at.open.length * 4 + [2, 3, 4].reduce((n, v) => n + at.parts[v].length, 0)) / 12;
    const all = [2, 3, 4].map((v) => ([0, 3, 7][at.level[v]] + at.parts[v].length) / 12);
    return Math.max(...all) + all.reduce((a, b) => a + b, 0) * 0.25;
  }
  if (land === 'forest') return partDone(side, at);
  return side === 'A' ? at.row.length / 6 : LINES.reduce((n, [line]) => n + (line.filter((c) => at.cells[c]).length / line.length) ** 2, 0) / 5;
}
const guards = (view, land) => {
  const at = view.lands[land];
  const count = (list) => list.filter(Boolean).length;
  if (land === 'desert') return view.sides.desert === 'A' ? at.one.length : count(at.cells);
  if (land === 'fortress') return [2, 3, 4].reduce((n, v) => n + at.parts[v].length, 0);
  if (land === 'forest') return (at.path ?? [...at.left, ...at.right]).length;
  return at.row ? at.row.length : count(at.cells);
};

// What counts how much. Found by letting many games play.
export const WEIGHTS = { stone: 105, task: 64, cave: 20, curve: 1.5, damage: 130, edge: 70, empty: 5, threat: 7, guarded: 3, low: 22, middle: 20, high: 18, hit: 1.1, free: 7, rolled: 9, lost: 3.2, counter: 2.2, few: 12 };

function edgeBonus(left, w) {
  if (left === 1) return w.edge;
  if (left === 2) return w.edge / 3;
  return 0;
}

export function rate(view, w = WEIGHTS) {
  if (view.phase === 'over') return view.won ? 10000 : -10000;
  let value = view.stones.length * w.stone;
  for (const land of LANDS) {
    value += (land === 'cave' ? w.cave : w.task) * progress(view, land) ** w.curve;
    const limit = TRACK - view.lost[land];
    const left = limit - view.damage[land];
    const near = view.damage[land] / limit;
    value -= w.damage * near ** 2 + edgeBonus(left, w);
    // An empty land gets hurt by each attack.
    const foes = view.foes.filter((f) => FOES[f.kind][1] === land || f.kind === 'phantom').length;
    if (!guards(view, land)) value -= (w.empty + w.threat * foes) * (1 + near * 2);
    else value -= w.guarded * foes;
  }
  for (const foe of view.foes) {
    value -= [0, w.low, w.middle, w.high][FOES[foe.kind][2]];
    value += Math.min(5, foe.dice.reduce((n, d) => n + d.value, 0)) * w.hit;
  }
  const free = Object.values(view.pool).reduce((n, list) => n + list.length, 0);
  value += free * w.free + view.rolled.length * w.rolled - view.vortex.length * w.lost;
  value += Math.min(9, view.counter.reduce((n, d) => n + d.value, 0)) * (view.vortex.length > 3 ? w.counter : w.counter / 3);
  const few = 5 - free - view.rolled.length;
  return few > 0 ? value - few * w.few : value;
}

// Some dice can lie on many fields. Only those that fill a chain or a line best are worth a closer look.
function bestSpots(view, land, all) {
  const { cells, done } = view.lands[land];
  const open = land === 'desert' ? CHAINS.filter((_, i) => !done.includes(i)) : LINES.map(([line]) => line);
  const value = (spots) => open.reduce((n, line) => n + (line.filter((c) => cells[c] || spots.includes(c)).length / line.length) ** 2, 0);
  return all.map((spots) => [value(spots), spots]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, spots]) => spots);
}

// All sensible ways to place dice.
function placements(view, me) {
  const moves = [];
  const hero = view.heroes[me];
  for (const v of new Set(view.rolled.map((d) => d.value))) {
    const same = view.rolled.filter((d) => d.value === v).sort((a, b) => (a.owner === 'bonus') - (b.owner === 'bonus')).reverse(); // bonus dice first
    for (let n = same.length; n > 0; n--) {
      const picked = same.slice(0, n);
      const dice = picked.map((d) => d.id);
      for (const land of LANDS) {
        const spotty = view.sides[land] === 'B' && (land === 'desert' || land === 'cave');
        if (!spotty) {
          if (!whyNot(view, land, picked)) moves.push({ t: 'place', dice, to: land });
          continue;
        }
        if (land === 'cave' ? n > 1 : v !== 1) continue;
        const free = view.lands[land].cells.flatMap((d, i) => (d ? [] : [i]));
        if (n > free.length) continue;
        for (const spots of bestSpots(view, land, combos(free, n).filter((s) => !whyNot(view, land, picked, s)))) moves.push({ t: 'place', dice, to: land, spots });
      }
      for (const foe of view.foes) moves.push({ t: 'place', dice, to: 'foe', foe: foe.id });
      moves.push({ t: 'place', dice, to: 'counter' });
    }
  }
  if (hero === 'warrior' && !view.used) {
    for (const [a, b] of combos(view.rolled, 2)) {
      if (a.value === b.value) continue;
      for (const land of ['fortress', 'forest']) if (!whyNot(view, land, [a, b])) moves.push({ t: 'place', dice: [a.id, b.id], to: land });
      for (const foe of view.foes) moves.push({ t: 'place', dice: [a.id, b.id], to: 'foe', foe: foe.id });
      moves.push({ t: 'place', dice: [a.id, b.id], to: 'counter' });
    }
  }
  if (hero === 'frostrunner' && !view.used) {
    for (const ice of (view.lands.cave.row ?? view.lands.cave.cells).filter(Boolean)) {
      for (const die of view.rolled) for (const land of ['fortress', 'forest', ...(view.sides.desert === 'A' ? ['desert'] : [])]) if (!whyNot(view, land, [die, ice])) moves.push({ t: 'place', dice: [die.id], to: land, frost: ice.id });
    }
  }
  return moves;
}

function answers(view) {
  const ask = view.ask[0];
  const say = (rest) => ({ t: 'answer', ...rest });
  const at = view.lands.desert;
  if (ask.t === 'cave') return [say({ take: true }), say({ take: false })];
  if (ask.t === 'pass') return at[ask.from].map((d) => say({ die: d.id }));
  if (ask.t === 'chain') {
    const dice = ask.cells.map((c) => at.cells[c]).filter(Boolean);
    return [say({ dice: dice.map((d) => d.id) }), say({ dice: [] }), ...dice.map((d) => say({ dice: dice.filter((x) => x !== d).map((x) => x.id) }))];
  }
  if (ask.t === 'without') return ask.players.map((player) => say({ player }));
  if (ask.t === 'kill') return view.foes.map((f) => say({ foe: f.id }));
  if (ask.t === 'heal') return LANDS.filter((land) => view.damage[land]).map((land) => say({ land }));
  if (ask.t === 'free') return view.vortex.map((d) => say({ die: d.id }));
  if (ask.t === 'steal') return [say({ dice: ask.dice.slice(0, 2) }), say({ dice: [] })];
  return [say({}), ...ask.dice.flatMap((d) => LANDS.flatMap((land) => places(view, land, d).map((spots) => say({ die: d.id, to: land, spots }))))];
}

// The value of a move. The dice that are rolled again have no number yet, so only their count matters.
function tryOut(view, me, action, depth = 0) {
  const copy = copyOf(view);
  if (act(copy, me, action, () => 0.5)) return -Infinity;
  if (copy.ask.length && depth < 2) return Math.max(...answers(copy).map((next) => tryOut(copy, me, next, depth + 1)));
  return rate(copy);
}
const best = (view, me, moves, random) => moves.map((action) => ({ action, value: tryOut(view, me, action) + random() * 0.01 }))
  .filter((m) => m.value > -Infinity).sort((a, b) => b.value - a.value)[0];

// Plays the rest of the turn and the next enemy a few times. So the computer player sees what a move leads to.
// It stops after `ms`, so a slow phone does not freeze.
export const LOOK = { moves: 6, times: 8, ms: 150 };
const CARDS = Object.keys(FOES).slice(0, 12);

function playOn(view, me, action, random) {
  const copy = copyOf(view);
  // The next card is a secret, so any enemy can come.
  copy.deck = Array.from({ length: 2 }, (_, i) => ({ id: 1000 + i, kind: random() < 0.06 ? 'master' : CARDS[Math.floor(random() * CARDS.length)] }));
  if (act(copy, me, action, random)) return -Infinity;
  const turn = copy.turn;
  for (let i = 0; i < 25 && copy.phase === 'place'; i++) {
    const next = best(copy, me, copy.ask.length ? answers(copy) : placements(copy, me), random);
    if (!next || act(copy, me, next.action, random)) break;
  }
  if (copy.phase === 'enemy' && copy.turn === turn) act(copy, me, { t: 'enemy' }, random);
  return rate(copy);
}

function lookAhead(view, me, moves, random) {
  const top = moves.map((action) => ({ action, value: tryOut(view, me, action) + random() * 0.01 }))
    .filter((m) => m.value > -Infinity).sort((a, b) => b.value - a.value).slice(0, LOOK.moves);
  if (top.length < 2) return top[0];
  for (const move of top) move.value = 0;
  const end = Date.now() + LOOK.ms;
  for (let i = 0; i < LOOK.times && (i === 0 || Date.now() < end); i++) {
    // All moves get the same luck, so the comparison is fair.
    const seed = Math.floor(random() * 1e9);
    for (const move of top) move.value += Math.max(-2000, playOn(view, me, move.action, seeded(seed)));
  }
  return top.sort((a, b) => b.value - a.value)[0];
}

// Is it good to use the power before placing?
function powerMoves(view, me) {
  if (view.used || !view.rolled.length) return [];
  const hero = view.heroes[me];
  const numbers = [1, 2, 3, 4, 5, 6];
  if (hero === 'healer') {
    return LANDS.filter((land) => view.damage[land] >= 2).map((land) => ({ t: 'power', die: view.rolled.find((d) => d.owner !== 'bonus')?.id, land }));
  }
  if (hero === 'protector') return view.vortex.filter((d) => d.owner !== me && d.owner in view.pool).slice(0, 1).map((d) => ({ t: 'power', die: d.id }));
  const change = (die, rest) => numbers.filter((v) => v !== die.value).map((value) => ({ ...rest, value }));
  if (hero === 'summoner') return view.rolled.filter((d) => d.owner === 'bonus').slice(0, 1).flatMap((d) => change(d, { t: 'power', die: d.id }));
  if (hero === 'sorcerer' && view.rolled.length > 2) return combos(view.rolled, 2).flatMap(([a, b]) => change(b, { t: 'power', die: a.id, other: b.id }));
  return [];
}

const WORDS = {
  desert: 'I place my dice in the desert.', fortress: 'I work on the fortress.', forest: 'I go deeper into the forest.',
  cave: 'The ice cave gives us help soon.', counter: 'We need our dice back. So I use the counter vortex.', foe: 'This enemy must go.',
};
export function think(view, me, { random = Math.random } = {}) {
  if (view.phase === 'over' || !view.order.includes(me)) return null;
  if (view.phase === 'heroes') {
    if (view.heroes[me]) return null;
    const free = Object.keys(HEROES).filter((hero) => !Object.values(view.heroes).includes(hero));
    return { action: { t: 'hero', hero: free[Math.floor(random() * free.length)] } };
  }
  if (view.order[view.turn] !== me) return null;
  if (view.phase === 'start' && view.pool[me].length) return { action: { t: 'roll' } };
  if (view.phase !== 'place') return { action: { t: 'enemy' } };
  if (view.ask.length) return { action: lookAhead(view, me, answers(view), random).action, quick: true };

  const top = best(view, me, placements(view, me), random);
  const now = rate(view);
  // A poor roll: the adventurer rolls again.
  if (view.heroes[me] === 'adventurer' && !view.used && top.value < now - 1) return { action: { t: 'power' }, say: ['That roll does not help us. I roll again.'] };
  const powers = powerMoves(view, me).map((action) => {
    const copy = copyOf(view);
    if (act(copy, me, action, () => 0.5)) return { action, value: -Infinity };
    return { action, value: copy.rolled.length && copy.phase === 'place' ? Math.max(rate(copy), best(copy, me, placements(copy, me), random).value) : rate(copy) };
  }).sort((a, b) => b.value - a.value);
  if (powers[0]?.value > top.value + 2) return { action: powers[0].action, say: ['I use my power.'] };
  const { action } = lookAhead(view, me, placements(view, me), random);
  const { to } = action;
  return { action, say: random() < 0.35 || to === 'counter' ? [WORDS[to]] : null };
}
