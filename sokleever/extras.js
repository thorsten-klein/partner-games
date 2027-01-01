// Extra help: the points of each clover.
import { ranking } from '../shared/extras.js';
import { html } from '../shared/screen.js';

function emptyNote() {
  return html`<p>No clover is done yet.</p>`;
}

function perfectText(game) {
  return `A perfect clover gives ${game.size + 2} points.`;
}

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw: ({ players, game }) => html`${Object.keys(game.scores).length ? ranking(game.scores, players) : emptyNote()}
    <p class="hint">${perfectText(game)}</p>`,
}];
