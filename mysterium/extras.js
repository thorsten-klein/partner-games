// Extra help: which persons, places and items are still possible. Each belongs to one case only.
import { html, nameOf } from '../shared/screen.js';
import { lookOf } from './themes/index.js';
import { KINDS } from './rules.js';

function solvedBy(players, by) {
  return html`<small>${nameOf(players, by)}</small>`;
}

function caseFace(by, game, k, n, players) {
  return html`<div class="${by ? 'gone' : ''}">${lookOf(game).face(k, n)}${by && solvedBy(players, by)}</div>`;
}

function kindRow(k, row, game, players) {
  return html`<p><b>${KINDS[k]}</b></p>
    <div class="x-faces">${row.map((n) => { const by = game.cases.find((c) => c.step > k && c.answer[k] === n)?.by; return caseFace(by, game, k, n, players); })}</div>`;
}

export const extras = [{
  name: 'left', label: 'Show what is already found', button: 'Found cards',
  draw: ({ players, game }) => html`<p>Each card belongs to one case only. Pale cards are found.</p>${game.rows.map((row, k) => kindRow(k, row, game, players))}`,
}];
