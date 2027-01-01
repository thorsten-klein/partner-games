// Extra help: the points so far.
import { ranking } from '../shared/extras.js';
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw: ({ players, game }) => (game.team ? html`<p>You are one team. <b>${game.parts} of ${game.asked}</b> parts were right.</p>` : ranking(game.points, players)),
}];
