// Extra help: the own cards that are left today, and the risk of the next one.
import { html } from '../shared/screen.js';
import { isBust, total } from './rules.js';

export const extras = [{
  name: 'rest', label: 'Show my remaining cards', button: 'My cards',
  data: (game, id) => [...(game.decks[id] ?? [])].sort((a, b) => a - b),
  draw({ me, game }, rest) {
    const now = game.turn?.id === me && game.turn.mission !== null ? game.tries[me][game.turn.mission] : null;
    const bad = now && rest.filter((c) => isBust([...now, c])).length;
    return html`<p>${rest.length} cards are left in your deck for today.</p>
      <div class="x-cards">${rest.map((c) => html`<span class="card ${now && isBust([...now, c]) ? 'gone' : ''}">${c === 0.5 ? '½' : c === 1 ? '1/11' : c}</span>`)}</div>
      ${now && rest.length > 0 && html`<p>You have <b>${total(now)}</b>. The next card is too much in <b>${Math.round((bad / rest.length) * 100)} %</b> of all cases.</p>`}`;
  },
}];
