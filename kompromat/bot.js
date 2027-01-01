// Kompromat: a computer player knows which cards are left in its own deck
// and works out how likely the next card is too much.
import { LIMIT, MISSIONS, isBust, points, total } from './rules.js';

const DECK = [0.5, 1, 1, 2, 3, 4, 5, 6, 7, 7, 7, 8, 9, 10];

function cardsLeft(view, me) {
  const left = [...DECK];
  for (const card of [...view.tries[me].flat(), view.turn?.card]) {
    const i = left.indexOf(card);
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

function trapCost(trap, view, me) {
  if (trap === null) return 0;
  return MISSIONS[trap].marks * (view.fame[me] > 4 ? 3 : 0.7);
}

// What a mission is worth. Sets grow with each card.
function worth(view, me, m) {
  const { card, trap } = view.row[m];
  const now = points(view.won[me], 0);
  const mission = MISSIONS[card];
  const value = points([...view.won[me], card], 0) - now + (mission.kind === 'item' ? 1 : 0) + (['document', 'code'].includes(mission.kind) ? 1 : 0);
  return value - trapCost(trap, view, me);
}
// The chance to win with this total, if the other agent plays like most people.
const chance = (sum) => (sum > LIMIT ? 0 : Math.max(0.08, Math.min(0.95, (sum - 11) / 10.5)));

function strengthOf(card) {
  if (card === 1 || card >= 8) return 1;
  if (card >= 4) return 0;
  return 0.5;
}

function fearOf(view, me) {
  if (view.fame[me] >= 8) return 40;
  if (view.fame[me] >= 6) return 3;
  return 1;
}

export function think(view, me) {
  if (view.phase === 'reveal') return view.reveal.perfect.includes(me) && view.fame[me] ? { action: { t: 'calm' }, say: ['Exactly 21! I give back one notoriety.'] } : null;
  if (view.phase !== 'play') return null;
  const item = (use) => view.won[me].find((c) => MISSIONS[c].use === use && !view.used.includes(c));
  const enemy = view.players.find((id) => id !== me);
  if (item('calm') !== undefined && view.fame[me] >= 5) return { action: { t: 'item', card: item('calm') } };
  if (item('leak') !== undefined && view.fame[enemy] >= 8) return { action: { t: 'item', card: item('leak') }, say: ['One more notoriety, and you are done.'] };
  if (view.turn.id !== me) return null;
  const { mission } = view.turn;

  if (mission === null) {
    const { card } = view.turn;
    const free = view.row.map((_, m) => m).filter((m) => !view.tries[me][m].length);
    // Strong first cards go where it pays most.
    const strong = strengthOf(card);
    const rate = (m) => worth(view, me, m) * (1 + strong) - (view.tries[enemy][m].length ? 0.4 : 0);
    const sorted = free.sort((a, b) => rate(b) - rate(a));
    const [a, b] = sorted;
    return {
      action: { t: 'go', mission: a },
      say: b !== undefined && rate(a) - rate(b) < 0.3
        ? ['I had to decide between {0} and {1}. Both looked equally good. I go for {0}.', MISSIONS[view.row[a].card].name, MISSIONS[view.row[b].card].name] : null,
    };
  }

  const mine = view.tries[me][mission];
  const sum = total(mine);
  const left = cardsLeft(view, me);
  if (isBust(mine)) {
    if (item('undo') !== undefined && mine.length > 1) return { action: { t: 'item', card: item('undo') }, say: ['That card was a mistake. I use Second Thoughts.'] };
    return { action: { t: 'stop' } };
  }
  if (!view.decks[me]) return { action: { t: 'stop' } };
  const next = view.peeked[0] !== undefined ? [view.peeked[0]] : left;
  // The other agent may have shown everything through a wiretap.
  const theirs = view.tries[enemy][mission];
  const known = theirs.length && theirs.every((c) => c !== null) && view.tapped?.includes?.(mission) ? total(theirs) : null;
  const value = Math.max(1, worth(view, me, mission));
  const fear = fearOf(view, me);
  const win = (n) => (known === null ? chance(n) : Number(n <= LIMIT && n > known));
  const draw = next.reduce((n, c) => {
    const t = total([...mine, c]);
    return n + (t > LIMIT ? -0.8 * fear : win(t) * value);
  }, 0) / next.length;
  const bust = next.filter((c) => total([...mine, c]) > LIMIT).length / next.length;
  // The other agent reads the chat too, so I do not tell my numbers.
  if (draw > win(sum) * value) return { action: { t: 'draw' }, say: bust >= 0.35 ? ['No risk, no fun.'] : null };
  return { action: { t: 'stop' }, say: bust > 0.4 ? ['That is enough for me.'] : null };
}
