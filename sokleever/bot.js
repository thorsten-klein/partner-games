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

// Tries many ways to lay the cards and returns the best: place -> { id, turn }.
function solve(view, memory, random) {
  const edges = edgesOf(view.size);
  const cards = [...view.places.filter(Boolean), ...view.loose];
  const count = view.size;
  const face = (seat, side) => seat.card.words[(side - seat.turn + 4) % 4];
  const value = (seats) => edges.reduce((n, { places: [a, b], side }, e) => n + joint(view.clues[e], face(seats[a], side), face(seats[b], side)), 0)
    - seats.slice(0, count).filter((s, p) => memory.wrong?.includes(`${p}/${s.card.id}/${face(s, 0)}`)).length * 5;
  let best = null;
  for (let round = 0; round < 50; round++) {
    const locked = (p) => view.locked.includes(p);
    const pool = cards.filter((c) => !view.locked.some((p) => view.places[p].id === c.id)).sort(() => random() - 0.5);
    const seats = Array.from({ length: cards.length }, (_, p) => (p < count && locked(p) ? { card: view.places[p], turn: 0 } : { card: pool.pop(), turn: Math.floor(random() * 4) }));
    let now = value(seats);
    for (let better = true; better;) {
      better = false;
      for (let p = 0; p < count; p++) {
        if (locked(p)) continue;
        for (let q = p; q < seats.length; q++) {
          if (q < count && locked(q)) continue;
          // Swap two cards (or none) and turn both as needed.
          const [old, other] = [seats[p], seats[q]];
          let top = null;
          for (let t = 0; t < 4; t++) {
            for (let u = 0; u < (q === p || q >= count ? 1 : 4); u++) {
              if (q === p) seats[p] = { card: old.card, turn: t };
              else { seats[p] = { card: other.card, turn: t }; seats[q] = { card: old.card, turn: u }; }
              const v = value(seats);
              if (v > now + 1e-9 && (!top || v > top.v)) top = { v, a: seats[p], b: seats[q] };
            }
          }
          [seats[p], seats[q]] = q === p ? [old, old] : [old, other];
          if (top) {
            seats[p] = top.a;
            if (q !== p) seats[q] = top.b;
            now = top.v;
            better = true;
          }
        }
      }
    }
    if (!best || now > best.now) best = { now, seats: seats.slice(0, count).map((s) => ({ id: s.card.id, top: face(s, 0) })) };
  }
  return best.seats;
}

export function think(view, me, { memory, random }) {
  if (!view.players.includes(me)) return null;
  if (view.phase === 'write') {
    if (!view.mine || view.mine.clues) return null;
    return { action: { t: 'clues', ...Object.fromEntries(writeClues(view.mine.cards, random).map((clue, i) => [`clue${i}`, clue])) } };
  }
  if (view.phase !== 'build' || me === view.owner) return null;
  const builders = view.players.filter((id) => id !== view.owner);
  const key = `${view.owner}/${view.tries}`;
  if (memory.key !== key) {
    // The cards that were wrong are off the clover now. Never lay them the same way again.
    if (memory.owner !== view.owner) memory.wrong = [];
    else memory.wrong.push(...memory.plan.map((s, p) => [s, p]).filter(([, p]) => !view.locked.includes(p)).map(([s, p]) => `${p}/${s.id}/${s.top}`));
    Object.assign(memory, { key, owner: view.owner, plan: solve(view, memory, random), told: false });
  }
  const { plan } = memory;
  if (!leads(me, builders)) {
    // People build. I only say what I think.
    if (memory.told || builders.find(isBot) !== me) return null;
    memory.told = true;
    const card = (p) => [...view.places.filter(Boolean), ...view.loose].find((c) => c.id === plan[p].id);
    const word = (p, side) => { const { words } = card(p); return words[(side + words.indexOf(plan[p].top)) % 4]; };
    const [e, { places: [a, b], side }] = edgesOf(view.size).map((x, i) => [i, x])
      .sort(([i, x], [j, y]) => joint(view.clues[j], word(y.places[0], y.side), word(y.places[1], y.side)) - joint(view.clues[i], word(x.places[0], x.side), word(x.places[1], x.side)))[0];
    return { say: ['I think “{0}” joins {1} and {2}.', asIs(view.clues[e]), asIs(word(a, side)), asIs(word(b, side))], wait: 60000 };
  }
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
