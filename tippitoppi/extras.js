// Extra help: all cards that are still to come.
import { html } from '../shared/screen.js';
import { SIGNS } from './game.js';
import { COLORS } from './rules.js';

function copyDot(k, n) {
  return html`<i class="${k < n ? 'on' : ''}"></i>`;
}

function cardSpan(c, n, i) {
  return html`<span class="card tt ${c} ${n ? '' : 'gone'}" aria-label="${c} ${i + 1}: ${n}">${i + 1}<small>${[0, 1].map((k) => copyDot(k, n))}</small></span>`;
}

function colorRow(c, counts) {
  return html`<div><span>${SIGNS[c]}</span>${counts.map((n, i) =>
    cardSpan(c, n, i))}</div>`;
}

export const extras = [{
  name: 'rest', label: 'Show remaining cards', button: 'Open cards',
  data(game) {
    const cards = [...game.deck, ...Object.values(game.hands).flat()];
    return Object.fromEntries(COLORS.map((c) => [c, [1, 2, 3, 4, 5, 6, 7].map((n) => cards.filter((k) => k.color === c && k.number === n).length)]));
  },
  draw: (_, rest) => html`<p>These cards are not played yet, yours too. Each dot is one card.</p>
    <div class="x-grid">${Object.entries(rest).map(([c, counts]) => colorRow(c, counts))}</div>`,
}];
