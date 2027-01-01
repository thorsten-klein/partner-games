// Extra help: all cards that are still to come.
import { html } from '../shared/screen.js';

function cardClass(rest, n, game) {
  if (rest.includes(n)) {
    if (game.hand?.includes(n)) return 'own';
    return '';
  }
  return 'gone';
}

function numberSpan(rest, n, game) {
  return html`<span class="${cardClass(rest, n, game)}">${n}</span>`;
}

export const extras = [{
  name: 'rest', label: 'Show remaining cards', button: 'Open cards',
  data: (game) => [...game.deck, ...Object.values(game.hands).flat()].sort((a, b) => a - b),
  draw: ({ game }, rest) => html`<p>${rest.length} cards are not played yet. Yours have a frame.</p>
    <div class="x-numbers">${Array.from({ length: 98 }, (_, i) => i + 2).map((n) =>
    numberSpan(rest, n, game))}</div>`,
}];
