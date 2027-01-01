// Extra help: the points of each clover.
import { ranking } from '../shared/extras.js';
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw: ({ players, game }) => html`${Object.keys(game.scores).length ? ranking(game.scores, players) : html`<p>No clover is done yet.</p>`}
    <p class="hint">${`A perfect clover gives ${game.size + 2} points.`}</p>`,
}];
