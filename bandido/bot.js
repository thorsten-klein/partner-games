// Bandido: a computer player tries all places for all cards and rates the table after it.
import { canPlace, exitsOf, joined, key, mapOf, mostAway, placesFor, SUPER } from './rules.js';

const SIDES = [[-1, 0], [0, -1], [1, 0], [0, 1]];

// Low is good: open exits, and exits that are hard or impossible to close.
export const WEIGHTS = { exit: 10, hole: 90, tight: 3, meet: 5, wide: 0.15 };
export function rate(table, w = WEIGHTS) {
  const map = mapOf(table);
  const exits = exitsOf(table, map);
  const into = new Map(); // how many exits lead into a cell
  for (const e of exits) into.set(key(e.x, e.y), (into.get(key(e.x, e.y)) ?? 0) + 1);
  let value = exits.length * w.exit;
  const cells = [...new Map(exits.map((e) => [key(e.x, e.y), e])).values()];
  for (const { x, y } of cells) {
    const free = SIDES.filter(([dx, dy]) => !map.has(key(x + dx, y + dy)));
    if (!free.length) value += w.hole; // a card needs two cells, so nobody can close this
    else value += (3 - free.length) * w.tight;
    // One card can close two exits that lead into the same or the next cell.
    if (into.get(key(x, y)) > 1) value -= w.meet;
    if (free.some(([dx, dy]) => into.has(key(x + dx, y + dy)))) value -= w.meet;
  }
  const xs = table.map((c) => c.x);
  const ys = table.map((c) => c.y);
  return value + (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) * w.wide;
}

// The ladder must be on the table before all is closed.
const missing = (view) => ({ escape: ['ladder'], lovers: ['ladder', 'lover'] }[view.mode] ?? []).filter((kind) => !view.table.some((c) => c.kind === kind));

function valueOf(view, table, card) {
  const open = exitsOf(table).length;
  const need = missing(view).filter((kind) => kind !== card.kind).length;
  if (!open) return need ? 100000 : -100000;
  let value = rate(table);
  if (need && open <= need) value += (need + 1 - open) * 40;
  if (need) value -= Math.min(open, need + 1) * 6;
  const late = view.deck < 12; // at the end, each exit hurts more
  if (late) value += open * 6;
  const extra = { backpack: -6, dynamite: -5, tool: 8, map: open > 5 ? -4 : 8, bottle: 0, ladder: -60, lover: -25 }[card.kind] ?? 0;
  // Dead ends are good to keep for the moment when they close two things.
  return value + extra - (card.exits.length === 1 ? 0 : 1);
}

function tunnelWords(view, best, before, random) {
  if (view.quiet) return null;
  if (best.open === 0) return ['That was the last exit!'];
  if (best.open < before) return ['I close a tunnel. {0} exits are open.', best.open];
  if (random() < 0.2) return ['None of my cards closes a tunnel. Can you help?'];
  return null;
}

function drop(view, me) {
  if (view.dropped[me]) return null;
  const card = [...view.hand].filter((c) => !['ladder', 'lover'].includes(c.kind)).sort((a, b) => b.exits.length - a.exits.length)[0];
  return card ? { action: { t: 'drop', card: card.id } } : null;
}

// Takes away the cards with the most open exits.
function takeAway(view, random) {
  let { table } = view;
  const cards = [];
  for (let i = mostAway(view.table); i > 0; i--) {
    const best = table.filter((c) => !['super', 'ladder', 'lover'].includes(c.kind)).map((c) => ({ c, rest: table.filter((x) => x !== c) }))
      .filter(({ rest }) => joined(rest)).map((m) => ({ ...m, value: rate(m.rest) + random() * 0.01 })).sort((a, b) => a.value - b.value)[0];
    if (!best) break;
    cards.push(best.c.id);
    table = best.rest;
  }
  return { action: { t: 'take', cards } };
}

// All cards of the hand, as they can lie. The lover has two sides.
const shownCards = (hand) => hand.flatMap((card) => (card.kind === 'lover' ? [5, 6].map((side) => ({ card, side, shown: { ...card, exits: SUPER[side] } }))
  : [{ card, side: null, shown: card }]));

function bestPlace(view, random) {
  const map = mapOf(view.table);
  let best = null;
  for (const { card, side, shown } of shownCards(view.hand)) {
    for (const place of placesFor(shown, view.table, null, map)) {
      const table = [...view.table, { ...shown, ...place }];
      const value = valueOf(view, table, shown) + random() * 0.5;
      if (!best || value < best.value) best = { value, card, place, side, open: exitsOf(table).length };
    }
  }
  return best;
}

export function think(view, me, { random = Math.random } = {}) {
  if (view.phase === 'over' || !view.order.includes(me)) return null;
  if (view.phase === 'discard') return drop(view, me);
  if (view.order[view.turn] !== me) return null;
  if (view.phase === 'map') return takeAway(view, random);
  if (!canPlace(view, view.hand)) return { action: { t: 'swap' }, say: ['None of my cards fits.'] };
  const best = bestPlace(view, random);
  const say = tunnelWords(view, best, exitsOf(view.table).length, random);
  return { action: { t: 'place', card: best.card.id, ...best.place, ...(best.side ? { side: best.side } : {}) }, say };
}
export { cellsOf } from './rules.js';
