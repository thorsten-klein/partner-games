// Extra help: the points of both tribes right now.
import { html, nameOf } from '../shared/screen.js';
import { score } from './rules.js';

const PARTS = [['Points taken', 'tokens'], ['Tribe cards', 'cards'], ['Extra points', 'powers'], ['Full rows', 'rows'], ['Total', 'total']];

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw({ players, game }) {
    const scores = game.players.map((id) => score(game.rows[id], game.box[id]));
    return html`<table class="x-table"><tr><th></th>${game.players.map((id) => html`<th>${nameOf(players, id)}</th>`)}</tr>${PARTS.map(([name, part]) =>
      html`<tr><th>${name}</th>${scores.map((s) => html`<td>${s[part]}</td>`)}</tr>`)}</table>
      <p class="hint">A full row gives 4 points for four equal signs, or 2 points for four different signs.</p>`;
  },
}];
