// Extra help: how strong the own hand is right now.
import { html } from '../shared/screen.js';
import { SUITS, bestHand, compareHands } from './rules.js';

function shareOfWin(order) {
  if (order > 0) return 1;
  if (order === 0) return 0.5;
  return 0;
}

// Share of all other pairs of cards that are weaker. Equal hands count half.
export function strength(hand, table) {
  const seen = new Set([...hand, ...table].map((c) => `${c.suit}${c.rank}`));
  const rest = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 2 }))).filter((c) => !seen.has(`${c.suit}${c.rank}`));
  const mine = bestHand([...hand, ...table]);
  let wins = 0;
  let all = 0;
  for (let i = 0; i < rest.length; i++) {
    for (let k = i + 1; k < rest.length; k++) {
      const order = compareHands(mine, bestHand([rest[i], rest[k], ...table]));
      wins += shareOfWin(order);
      all += 1;
    }
  }
  return wins / all;
}

export const extras = [{
  name: 'power', label: 'Show how strong my hand is', button: 'My strength',
  draw({ me, game }) {
    if (!game.hands[me]) return html`<p>You have no cards.</p>`;
    const share = Math.round(strength(game.hands[me], game.table) * 100);
    return html`<p>Now you have: <b>${game.mine}</b></p><p>You beat <b>${share} %</b> of all hands that others can have now.</p>
      <div class="to-21" role="img" aria-label="${share} %"><i style="width:${share}%"></i></div>
      <p class="hint">New cards on the table can change this.</p>`;
  },
}];
