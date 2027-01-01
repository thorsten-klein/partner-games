// So Kleever: finds a word between two words. As a builder it tries which cards fit to the clues.
import { closeness, languageOf, vocabulary } from '../shared/ideas.js';
import { asIs, isBot, leads } from '../shared/bot-team.js';
import { edgesOf, pairsOf } from './rules.js';

const low = (text) => text.toLocaleLowerCase();
// Both words count. One strong match alone is only half as good.
const joint = (clue, a, b) => { const [x, y] = [closeness(clue, a), closeness(clue, b)]; return Math.min(x, y) * 2 + Math.max(x, y) * 0.5; };

function writeClues(cards, random) {
  const words = cards.flat();
  const free = vocabulary(languageOf(words)).filter((clue) => !words.some((w) => low(clue).includes(low(w)) || low(w).includes(low(clue))));
  const used = new Set();
  return pairsOf(cards).map(([a, b]) => {
    const best = free.filter((c) => !used.has(c)).map((clue) => ({ clue, value: joint(clue, a, b) + random() * 0.02 })).sort((x, y) => y.value - x.value)[0];
    used.add(best.clue);
    return best.clue;
  });
}

// The word that a card shows on one side. `seat` is a card and how often it is turned.
const face = (seat, side) => seat.card.words[(side - seat.turn + 4) % 4];

// How good the cards fit to the clues. Ways that were wrong before count less.
function ratingOf(view, memory) {
  const edges = edgesOf(view.size);
  return (seats) => edges.reduce((n, { places: [a, b], side }, e) => n + joint(view.clues[e], face(seats[a], side), face(seats[b], side)), 0)
    - seats.slice(0, view.size).filter((s, p) => memory.wrong?.includes(`${p}/${s.card.id}/${face(s, 0)}`)).length * 5;
}

// All pairs of seats that may swap. Seats after the last place are for loose cards.
function swapsOf(view, seats) {
  const fixed = (p) => p < view.size && view.locked.includes(p);
  const pairs = [];
  for (let p = 0; p < view.size; p++) {
    for (let q = p; q < seats; q++) if (!fixed(p) && !fixed(q)) pairs.push({ p, q, loose: q >= view.size });
  }
  return pairs;
}

// Right cards stay, the others are laid by chance.
function layOut(view, cards, random) {
  const pool = cards.filter((c) => !view.locked.some((p) => view.places[p].id === c.id)).sort(() => random() - 0.5);
  return Array.from({ length: cards.length }, (_, p) => (p < view.size && view.locked.includes(p)
    ? { card: view.places[p], turn: 0 } : { card: pool.pop(), turn: Math.floor(random() * 4) }));
}

// All ways to lay two cards after a swap. With p and q the same, the card only turns.
function waysFor(old, other, { p, q, loose }) {
  const turns = [0, 1, 2, 3];
  if (p === q) return turns.map((turn) => { const seat = { card: old.card, turn }; return [seat, seat]; });
  return turns.flatMap((turn) => (loose ? [0] : turns).map((second) => [{ card: other.card, turn }, { card: old.card, turn: second }]));
}

// The best way to swap two cards (or none) and turn both, or null if nothing gets better.
function bestSwap(seats, pair, value, now) {
  const { p, q } = pair;
  const [old, other] = [seats[p], seats[q]];
  let top = null;
  for (const [a, b] of waysFor(old, other, pair)) {
    seats[q] = b;
    seats[p] = a;
    const v = value(seats);
    if (v > now + 1e-9 && (!top || v > top.v)) top = { v, a, b };
  }
  [seats[p], seats[q]] = [old, other];
  return top;
}

// Swaps and turns until nothing gets better. Returns the value.
function improve(seats, pairs, value) {
  let now = value(seats);
  for (let better = true; better;) {
    better = false;
    for (const pair of pairs) {
      const top = bestSwap(seats, pair, value, now);
      if (!top) continue;
      seats[pair.q] = top.b;
      seats[pair.p] = top.a;
      now = top.v;
      better = true;
    }
  }
  return now;
}

// Tries many ways to lay the cards and returns the best: place -> { id, turn }.
function solve(view, memory, random) {
  const cards = [...view.places.filter(Boolean), ...view.loose];
  const value = ratingOf(view, memory);
  const pairs = swapsOf(view, cards.length);
  let best = null;
  for (let round = 0; round < 50; round++) {
    const seats = layOut(view, cards, random);
    const now = improve(seats, pairs, value);
    if (!best || now > best.now) best = { now, seats: seats.slice(0, view.size).map((s) => ({ id: s.card.id, top: face(s, 0) })) };
  }
  return best.seats;
}

function write(view, random) {
  if (!view.mine || view.mine.clues) return null;
  return { action: { t: 'clues', ...Object.fromEntries(writeClues(view.mine.cards, random).map((clue, i) => [`clue${i}`, clue])) } };
}

// Makes a plan for each clover, and a new one after a wrong try.
function keepPlan(view, memory, random) {
  const key = `${view.owner}/${view.tries}`;
  if (memory.key === key) return;
  // The cards that were wrong are off the clover now. Never lay them the same way again.
  if (memory.owner !== view.owner) memory.wrong = [];
  else memory.wrong.push(...memory.plan.map((s, p) => [s, p]).filter(([, p]) => !view.locked.includes(p)).map(([s, p]) => `${p}/${s.id}/${s.top}`));
  Object.assign(memory, { key, owner: view.owner, plan: solve(view, memory, random), told: false });
}

// People build. I only say what I think.
function adviseOn(view, plan) {
  const card = (p) => [...view.places.filter(Boolean), ...view.loose].find((c) => c.id === plan[p].id);
  const word = (p, side) => { const { words } = card(p); return words[(side + words.indexOf(plan[p].top)) % 4]; };
  const fit = ([i, { places: [a, b], side }]) => joint(view.clues[i], word(a, side), word(b, side));
  const [e, { places: [a, b], side }] = edgesOf(view.size).map((x, i) => [i, x]).sort((x, y) => fit(y) - fit(x))[0];
  return { say: ['I think “{0}” joins {1} and {2}.', asIs(view.clues[e]), asIs(word(a, side)), asIs(word(b, side))], wait: 60000 };
}

// The next small step to the plan.
function build(view, plan) {
  for (let p = 0; p < view.size; p++) {
    if (view.locked.includes(p)) continue;
    const { id, top } = plan[p];
    if (view.places[p]?.id !== id) {
      const from = view.places.findIndex((c) => c?.id === id);
      return { action: from >= 0 ? { t: 'swap', place: p, with: from } : { t: 'put', card: id, place: p }, quick: true };
    }
    if (view.places[p].words[0] !== top) return { action: { t: 'turn', place: p }, quick: true };
  }
  return { action: { t: 'check' }, say: view.tries ? ['My second try.'] : ['This is my best idea for the clover.'] };
}

export function think(view, me, { memory, random }) {
  if (!view.players.includes(me)) return null;
  if (view.phase === 'write') return write(view, random);
  if (view.phase !== 'build' || me === view.owner) return null;
  const builders = view.players.filter((id) => id !== view.owner);
  keepPlan(view, memory, random);
  if (leads(me, builders)) return build(view, memory.plan);
  if (memory.told || builders.find(isBot) !== me) return null;
  memory.told = true;
  return adviseOn(view, memory.plan);
}
