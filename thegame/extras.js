// Extra help: all cards that are still to come.
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'rest', label: 'Show remaining cards', button: 'Open cards',
  data: (game) => [...game.deck, ...Object.values(game.hands).flat()].sort((a, b) => a - b),
  draw: ({ game }, rest) => html`<p>${rest.length} cards are not played yet. Yours have a frame.</p>
    <div class="x-numbers">${Array.from({ length: 98 }, (_, i) => i + 2).map((n) =>
    html`<span class="${rest.includes(n) ? (game.hand?.includes(n) ? 'own' : '') : 'gone'}">${n}</span>`)}</div>`,
}];
