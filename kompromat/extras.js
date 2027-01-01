// Extra help: the own cards that are left today, and the risk of the next one.
import { html } from '../shared/screen.js';
import { isBust, total } from './rules.js';

function cardText(c) {
  if (c === 0.5) return '½';
  if (c === 1) return '1/11';
  return c;
}

function bustChance(now, bad, rest) {
  return html`<p>You have <b>${total(now)}</b>. The next card is too much in <b>${Math.round((bad / rest.length) * 100)} %</b> of all cases.</p>`;
}

export const extras = [{
  name: 'rest', label: 'Show my remaining cards', button: 'My cards',
  data: (game, id) => [...(game.decks[id] ?? [])].sort((a, b) => a - b),
  draw({ me, game }, rest) {
    const now = game.turn?.id === me && game.turn.mission !== null ? game.tries[me][game.turn.mission] : null;
    const bad = now && rest.filter((c) => isBust([...now, c])).length;
    return html`<p>${rest.length} cards are left in your deck for today.</p>
      <div class="x-cards">${rest.map((c) => html`<span class="card ${now && isBust([...now, c]) ? 'gone' : ''}">${cardText(c)}</span>`)}</div>
      ${now && rest.length > 0 && bustChance(now, bad, rest)}`;
  },
}];
