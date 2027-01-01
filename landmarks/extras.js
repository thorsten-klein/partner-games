// Extra help: what the signs on the map do, and how many are found.
import { html, raw } from '../shared/screen.js';
import { EFFECTS } from './game.js';
import { NAMES, icon } from './board.js';
import { MODES } from './rules.js';

export const extras = [{
  name: 'signs', label: 'Explain the map signs', button: 'Map signs',
  draw: ({ game }) => html`<ul class="x-list">${Object.entries(EFFECTS).map(([type, text]) =>
    html`<li><span>${raw(icon(type).outerHTML)}</span><div><b>${NAMES[type]}</b> ${type !== 'exit' && html`<small>${`${game.found[type] ?? 0} of ${MODES[game.mode][type]}`}</small>`}<p>${text}</p></div></li>`)}</ul>`,
}];
