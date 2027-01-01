// Extra help: which cards you do not see.
import { html } from '../shared/screen.js';
import { SIGNS } from './game.js';
import { COPIES } from './rules.js';

function copyDot(k, n) {
  return html`<i class="${k < n ? 'on' : ''}"></i>`;
}

function cardSpan(c, n, i) {
  return html`<span class="card ${c} ${n ? '' : 'gone'}" aria-label="${c} ${i + 1}: ${n}">${i + 1}<small>${Array.from({ length: COPIES[i + 1] }, (__, k) => copyDot(k, n))}</small></span>`;
}

function colorRow(c, counts) {
  return html`<div><span class="pip ${c}">${SIGNS[c]}</span>${counts.map((n, i) =>
    cardSpan(c, n, i))}</div>`;
}

export const extras = [{
  name: 'rest', label: 'Show remaining cards', button: 'Open cards', title: 'Cards you do not see',
  // The deck and the own hand. People who only watch see no hand.
  data(game, id) {
    const hidden = [...game.deck, ...(game.hands[id] ?? Object.values(game.hands).flat())];
    return Object.fromEntries(game.colors.map((c) => [c, [1, 2, 3, 4, 5].map((n) => hidden.filter((k) => k.color === c && k.number === n).length)]));
  },
  draw: (_, rest) => html`<p>They are in the deck or in your hand. Each dot is one card.</p>
    <div class="x-grid">${Object.entries(rest).map(([c, counts]) => colorRow(c, counts))}</div>`,
}];
