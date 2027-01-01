// Extra help: all tricks so far. The real rules only allow a look at the last trick.
import { extras as crew } from '../crew/extras.js';
import { html } from '../shared/screen.js';
import { SIGNS } from './game.js';
import { DECK, rankOf, suitOf } from './rules.js';

function suitCard(suit, rest, card, game) {
  return html`<span class="card ${suit} ${rest.includes(card) ? '' : 'gone'} ${game.hand.includes(card) ? 'own' : ''}">${rankOf(card)}</span>`;
}

function suitRow(suit, rest, game) {
  return html`<div><span>${SIGNS[suit]}</span>${DECK.filter((c) => suitOf(c) === suit).sort((a, b) => rankOf(a) - rankOf(b)).map((card) =>
    suitCard(suit, rest, card, game))}</div>`;
}

export const extras = [{
  ...crew[0],
  data(game) {
    const gone = new Set([...game.log.flatMap((t) => t.cards), ...game.trick.map((p) => p.card)]);
    return DECK.filter((card) => !gone.has(card));
  },
  draw: ({ game }, rest) => html`<p>Pale cards are played. Yours have a frame.</p>
    <div class="x-grid">${[...new Set(DECK.map(suitOf))].map((suit) => suitRow(suit, rest, game))}</div>`,
}];
