// Extra help: which persons, places and items are still possible. Each belongs to one case only.
import { html, nameOf } from '../shared/screen.js';
import { lookOf } from './themes/index.js';
import { KINDS } from './rules.js';

export const extras = [{
  name: 'left', label: 'Show what is already found', button: 'Found cards',
  draw: ({ players, game }) => html`<p>Each card belongs to one case only. Pale cards are found.</p>${game.rows.map((row, k) => html`<p><b>${KINDS[k]}</b></p>
    <div class="x-faces">${row.map((n) => { const by = game.cases.find((c) => c.step > k && c.answer[k] === n)?.by; return html`<div class="${by ? 'gone' : ''}">${lookOf(game).face(k, n)}${by && html`<small>${nameOf(players, by)}</small>`}</div>`; })}</div>`)}`,
}];
