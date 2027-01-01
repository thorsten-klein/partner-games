// Extra help: the points of both tribes right now.
import { html, nameOf } from '../shared/screen.js';
import { score } from './rules.js';

const PARTS = [['Points taken', 'tokens'], ['Tribe cards', 'cards'], ['Extra points', 'powers'], ['Full rows', 'rows'], ['Total', 'total']];

function playerHead(players, id) {
  return html`<th>${nameOf(players, id)}</th>`;
}

function scoreCell(s, part) {
  return html`<td>${s[part]}</td>`;
}

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw({ players, game }) {
    const scores = game.players.map((id) => score(game.rows[id], game.box[id]));
    return html`<table class="x-table"><tr><th></th>${game.players.map((id) => playerHead(players, id))}</tr>${PARTS.map(([name, part]) =>
      html`<tr><th>${name}</th>${scores.map((s) => scoreCell(s, part))}</tr>`)}</table>
      <p class="hint">A full row gives 4 points for four equal signs, or 2 points for four different signs.</p>`;
  },
}];
