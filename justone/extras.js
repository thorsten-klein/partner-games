// Extra help: what the team can still reach.
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw({ game }) {
    const left = game.left + (['result', 'over'].includes(game.phase) ? 0 : 1);
    return html`<p>You have <b>${game.score}</b> points. You can still reach <b>${game.score + left}</b>.</p>
      <ul class="x-list"><li><div><b>Right</b><p>1 point.</p></div></li><li><div><b>Passed</b><p>This card is lost.</p></div></li><li><div><b>Wrong</b><p>This card and the next one are lost.</p></div></li></ul>`;
  },
}];
