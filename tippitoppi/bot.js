// Tippi Toppi: a computer player tries all its moves. It counts the tasks that
// are done, and how many cards could finish a task next.
import { COLORS, fits, isDone } from './rules.js';

const TYPES = COLORS.flatMap((color) => [1, 2, 3, 4, 5, 6, 7].map((number) => ({ color, number })));
const put = (piles, i, card) => piles.map((top, k) => (k === i ? card : top));

// How likely the next card can finish an open task.
function outlook(piles, jobs) {
  return jobs.reduce((sum, job) => {
    let ways = 0;
    for (let i = 0; i < 4; i++) {
      for (const card of TYPES) if (fits(card, piles[i]) && isDone(job, put(piles, i, card))) ways += 1;
    }
    return sum + Math.min(1, ways / 14);
  }, 0);
}

function pileWords(best, equal) {
  if (best.done) return null;
  if (equal.length === 2) return ['I had to decide between two equal moves, a 50:50 chance.'];
  return ['No task done yet, but now more cards can finish one.'];
}

export function think(view, me, { random }) {
  if (view.over || !view.hand) return null;
  const moves = view.hand.flatMap((card) => view.piles.map((top, pile) => ({ card, pile })).filter(({ pile }) => fits(card, view.piles[pile])));
  const doneBy = ({ card, pile }) => view.jobs.filter((job) => job && isDone(job, put(view.piles, pile, card))).length;
  if (view.players[view.turn] !== me) {
    if (view.hints[me]) return null;
    const ready = moves.find((move) => doneBy(move));
    return ready ? { action: { t: 'hint', pile: ready.pile, good: true }, say: ['Pile {0} is good for me. Please keep it.', ready.pile + 1] } : null;
  }
  const kept = new Set(Object.entries(view.hints).filter(([id]) => id !== me).map(([, hint]) => hint.pile));
  const rated = moves.map((move) => {
    const piles = put(view.piles, move.pile, move.card);
    const done = doneBy(move);
    const left = view.jobs.filter((job) => job && !isDone(job, piles));
    // Cards that fit on many piles are worth keeping.
    const rest = view.hand.filter((c) => c !== move.card);
    const open = rest.filter((c) => piles.some((top) => fits(c, top))).length;
    return { ...move, done, value: done * 5 + outlook(piles, left) + open * 0.3 - (kept.has(move.pile) ? 1.2 : 0) };
  }).sort((a, b) => b.value - a.value);
  if (!rated.length) return null;
  const equal = rated.filter((m) => m.value > rated[0].value - 0.001);
  const best = equal[Math.floor(random() * equal.length)];
  return {
    action: { t: 'play', card: best.card.id, pile: best.pile },
    say: pileWords(best, equal),
  };
}
