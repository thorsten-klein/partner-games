// Extra help: which cards are still to come. Nobody sees who has them.
import { html } from '../shared/screen.js';

function exitRowText(i) {
  return `Cards with ${i + 1} exits`;
}

function exitRow(i, n) {
  return html`<li>${i ? exitRowText(i) : 'Dead ends'}: <b>${n}</b></li>`;
}

export const extras = [{
  name: 'rest', label: 'Show which cards are left', button: 'Cards left',
  data(game) {
    const cards = [...game.deck, ...Object.values(game.hands).flat()].filter((c) => c.exits);
    return [1, 2, 3, 4, 5, 6].map((n) => cards.filter((c) => c.exits.length === n).length);
  },
  draw: (_, rest) => html`<p>In the pile and in all hands:</p><ul class="x-lines">${rest.map((n, i) => exitRow(i, n))}</ul>`,
}];
