// Extra help: who leads, and how points count.
import { ranking } from '../shared/extras.js';
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'points', label: 'Explain the points', button: 'Points so far',
  draw: ({ players, game }) => (game.race ? html`<ul class="x-list">
    <li><div><b>Both find the picture of the other one</b><p>Your team gets 3 points.</p></div></li>
    <li><div><b>One of you is wrong</b><p>The ghost rabbit gets 3 points.</p></div></li></ul>` : html`${ranking(game.points, players, game.goal)}<ul class="x-list">
    <li><div><b>Some find the picture</b><p>The teller and the finders get 3 points.</p></div></li>
    <li><div><b>All or nobody find it</b><p>The teller gets nothing. All others get 2 points.</p></div></li>
    <li><div><b>A vote for your picture</b><p>You get 1 point for each vote, but not as the teller.</p></div></li></ul>`),
}];
