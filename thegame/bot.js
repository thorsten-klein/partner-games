// The Game: a computer player looks for the smallest steps, and for jumps back by ten.
import { FIRE, PILES, fits, jumps, need } from './rules.js';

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

// A fire card on top is a risk for the next player.
const HEAT = 8;
const heat = (piles, { fire, safe = [] }) => (fire ? piles.filter((top, i) => FIRE.includes(top) && !safe.includes(i)).length * HEAT : 0);

// The cheapest way to play `count` cards. All piles in `due` must be covered.
function plan(hand, piles, count, kept, { due = [], ...hot } = {}) {
  if (count <= 0 || !hand.length) return due.length ? null : { sum: heat(piles, hot), moves: [] };
  let best = null;
  for (const card of hand) {
    for (let i = 0; i < 4; i++) {
      if (!fits(piles, i, card)) continue;
      const price = cost(piles, i, card, kept);
      const rest = plan(hand.filter((c) => c !== card), piles.map((top, k) => (k === i ? card : top)), count - 1, kept, { ...hot, safe: hot.safe?.filter((k) => k !== i), due: due.filter((k) => k !== i) });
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

// Can I jump back there, or cover a fire with a small step?
function canSave(view, i) {
  if (jumps(view.piles, i, view.hand)) return true;
  return Boolean(view.fire) && FIRE.includes(view.piles[i]) && view.hand.some((card) => fits(view.piles, i, card) && Math.abs(card - view.piles[i]) <= HEAT);
}

// Is there a sign to give or to take back?
function nextSign(view, me) {
  const best = plan(view.hand, view.piles, 1, [])?.moves[0];
  const save = [0, 1, 2, 3].find((i) => canSave(view, i) !== Boolean(view.saves[me]?.includes(i)));
  if (save !== undefined) return { action: { t: 'save', pile: save }, quick: true };
  const wants = (i) => best?.pile === i && best.price <= 1 && !canSave(view, i); // very good for me
  // An old stop is taken back first, then given again with the new number.
  const stop = [0, 1, 2, 3].find((i) => view.stops[me]?.[i] !== (wants(i) ? view.piles[i] : undefined));
  return stop === undefined ? null : { action: { t: 'stop', pile: stop }, quick: true };
}

export function think(view, me) {
  if (view.over || !view.hand) return null;
  // Signs of the others. A stop counts only for the number it was given for.
  const fromOthers = (signs) => Object.entries(signs).filter(([id]) => id !== me).map(([, said]) => said);
  const kept = [...fromOthers(view.saves).flat(), ...fromOthers(view.stops).flatMap((said) => [0, 1, 2, 3].filter((i) => said[i] === view.piles[i]))];
  if (view.players[view.turn] !== me) {
    return view.save ? nextSign(view, me) : null;
  }
  const due = view.due ?? [];
  const must = Math.max(need(view) - view.played, due.length);
  // The next player says that a fire there is no problem.
  const safe = view.saves[view.players[(view.turn + 1) % view.players.length]] ?? [];
  const fire = { fire: view.fire, safe, due };
  // Look one card further, so a jump back is found too.
  const base = plan(view.hand, view.piles, Math.max(must, 1), kept, fire) ?? plan(view.hand, view.piles, Math.max(due.length, 1), kept, { due });
  const more = plan(view.hand, view.piles, Math.max(must, 1) + 1, kept, fire);
  const best = more && base && more.sum < base.sum + 3 ? more : base;
  const risk = heat(view.piles, fire);
  const coverIt = risk > 0 && best?.sum < risk; // better than to hope for the next player
  const good = best && (coverIt || best.sum <= 3 || best.moves[0].price <= 2);
  if (must <= 0 && !(good && best.moves[0])) return { action: { t: 'end' } };
  if (!best) return { action: { t: 'end' } };
  const { card, pile, price } = best.moves[0];
  return {
    action: { t: 'play', card, pile },
    say: pileWords(price, card, kept, pile),
  };
}
