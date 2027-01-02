// The Gang: a computer player tries many possible cards of the others
// and counts how often its own hand is better.
import { shuffle } from '../shared/random.js';
import { SECRET, SUITS, bestHand, compareHands } from './rules.js';

const TRIES = 100;
const same = (a, b) => a.suit === b.suit && a.rank === b.rank;

function shareOfWin(result) {
  if (result > 0) return 1;
  if (result === 0) return 0.5;
  return 0;
}

// Share of other hands that are weaker than mine, from 0 to 1. `open`: cards of the other hand that I can see.
export function strength(own, table, random, open = []) {
  const known = [...own, ...table, ...open];
  const rest = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 2 })))
    .filter((card) => !known.some((k) => same(k, card)));
  let wins = 0;
  for (let i = 0; i < TRIES; i++) {
    const cards = shuffle(rest, random);
    const river = [...table, ...cards.slice(2, 7 - table.length)];
    const result = compareHands(bestHand([...own, ...river]), bestHand([...open, ...cards.slice(0, 2 - open.length), ...river]));
    wins += shareOfWin(result);
  }
  return wins / TRIES;
}

function chipWords(owner, chip, best) {
  if (owner(chip)) return ['I take chip {0}, although it was taken. I am quite sure about it.', chip];
  if (chip === best) return null;
  return ['Chip {0} would fit me better, but it is gone. So I take {1}.', best, chip];
}

function readyWords(view, percent, mine) {
  if (view.round === (view.challenge === 'short' ? 2 : 3)) return ['I beat about {0} of all hands, so chip {1} is right for me.', percent, mine];
  return null;
}

// The secret hand gets the last chip. If I am quite sure that it should be the other way round, we swap once a round.
function placeSecret(view, me, memory, random) {
  const { chips, seats } = view;
  const mine = chips[me];
  if (!seats.includes(SECRET) || !view.players.every((id) => chips[id])) return null;
  const secret = chips[SECRET];
  if (!secret) return { action: { t: 'take', secret: true, chip: seats.map((_, i) => i + 1).find((chip) => !Object.values(chips).includes(chip)) } };
  if (memory.swapped || Math.abs(mine - secret) !== 1) return null;
  memory.better ??= strength(view.hands[me], view.table, random, view.hands[SECRET].filter(Boolean));
  const wrong = mine > secret ? memory.better < 0.4 : memory.better > 0.6;
  if (!wrong) return null;
  memory.swapped = true;
  return { action: { t: 'take', chip: secret }, say: ['I swap with the secret hand. I think this order is better.'] };
}

export function think(view, me, { memory, random }) {
  if (view.phase !== 'chips' || !view.players.includes(me)) return null;
  const step = `${view.heist}/${view.round}`;
  if (memory.step !== step) Object.assign(memory, { step, power: strength(view.hands[me], view.table, random), swaps: 0, swapped: false, better: null });
  const { power } = memory;
  const n = view.seats.length;
  const want = 1 + power * (n - 1);
  const mine = view.chips[me];
  const all = Array.from({ length: n }, (_, i) => i + 1);
  const owner = (chip) => view.seats.find((id) => view.chips[id] === chip);
  const near = (list) => list.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
  const free = all.filter((chip) => !owner(chip));
  const best = near([...all]);
  const percent = `${Math.round(power * 100)} %`;

  if (!mine) {
    // Take a chip from someone at most once a round. Else it never ends.
    const sure = (power > 0.85 || power < 0.15) && view.challenge !== 'hold';
    const chip = !free.includes(best) && sure && memory.swaps < 1 ? best : near(free);
    if (owner(chip)) memory.swaps += 1;
    return {
      action: { t: 'take', chip },
      say: chipWords(owner, chip, best),
    };
  }
  const secret = placeSecret(view, me, memory, random);
  if (secret) return secret;
  // A better chip became free.
  if (free.length && Math.abs(near([...free]) - want) + 0.6 < Math.abs(mine - want)) return { action: { t: 'take', chip: near([...free]) } };
  if (view.seats.every((id) => view.chips[id]) && !view.ready.includes(me)) {
    return { action: { t: 'ready' }, say: readyWords(view, percent, mine) };
  }
  return null;
}
