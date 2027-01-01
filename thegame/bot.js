// The Game: a computer player looks for the smallest steps, and for jumps back by ten.
import { PILES, fits, jumps, need } from './rules.js';

const BACK = -12; // a jump back is worth more than any step

function pileCost(step, kept, i) {
  if (step < 0) return BACK;
  return step + (kept.includes(i) ? 9 : 0);
}

// Costs of one card. Piles that others want to keep are expensive.
function cost(piles, i, card, kept) {
  const step = PILES[i].up ? card - piles[i] : piles[i] - card;
  return pileCost(step, kept, i);
}

// The cheapest way to play `count` cards.
function plan(hand, piles, count, kept) {
  if (!count || !hand.length) return { sum: 0, moves: [] };
  let best = null;
  for (const card of hand) {
    for (let i = 0; i < 4; i++) {
      if (!fits(piles, i, card)) continue;
      const price = cost(piles, i, card, kept);
      const rest = plan(hand.filter((c) => c !== card), piles.map((top, k) => (k === i ? card : top)), count - 1, kept);
      if (!rest) continue;
      const sum = price + rest.sum;
      if (!best || sum < best.sum) best = { sum, moves: [{ card, pile: i, price }, ...rest.moves] };
    }
  }
  return best;
}

// Signs come before the next card. Else they are too late.
export const early = (view, me) => view.players[view.turn] !== me;

function pileWords(price, card, kept, pile) {
  if (price === BACK) return ['{0} goes back by ten. That saves us a lot of room.', card];
  if (kept.includes(pile)) return ['Sorry, I know that this pile was wanted. All others were worse for me.'];
  if (price > 12) return ['A step of {0} hurts. I had nothing smaller.', price];
  return null;
}

export function think(view, me) {
  if (view.over || !view.hand) return null;
  const kept = [view.hints, view.jumps].flatMap((signs) => Object.entries(signs).filter(([id]) => id !== me).flatMap(([, piles]) => piles));
  if (view.players[view.turn] !== me) {
    // Tell the others where I can jump back.
    const jump = [0, 1, 2, 3].find((i) => jumps(view.piles, i, view.hand) && !view.jumps[me]?.includes(i));
    if (jump !== undefined) return { action: { t: 'jump', pile: jump }, quick: true };
    // Tell the others about a pile that is very good for me.
    if (view.hints[me] !== undefined || !view.hand.length) return null;
    const best = plan(view.hand, view.piles, 1, [])?.moves[0];
    return best && best.price <= 1 ? { action: { t: 'hint', pile: best.pile }, quick: true } : null;
  }
  const must = need(view) - view.played;
  // Look one card further, so a jump back is found too.
  const base = plan(view.hand, view.piles, Math.max(must, 1), kept) ?? plan(view.hand, view.piles, 1, kept);
  const more = plan(view.hand, view.piles, Math.max(must, 1) + 1, kept);
  const best = more && base && more.sum < base.sum + 3 ? more : base;
  const good = best && (best.sum <= 3 || best.moves[0].price <= 2);
  if (must <= 0 && !(good && best.moves[0])) return { action: { t: 'end' } };
  if (!best) return { action: { t: 'end' } };
  const { card, pile, price } = best.moves[0];
  return {
    action: { t: 'play', card, pile },
    say: pileWords(price, card, kept, pile),
  };
}
