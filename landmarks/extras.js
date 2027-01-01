// Extra help: what the signs on the map do, and how many are found.
import { html, raw } from '../shared/screen.js';
import { EFFECTS } from './game.js';
import { NAMES, icon } from './board.js';
import { MODES } from './rules.js';

function foundText(game, type) {
  return `${game.found[type] ?? 0} of ${MODES[game.mode][type]}`;
}

function foundNote(game, type) {
  return html`<small>${foundText(game, type)}</small>`;
}

function typeRow(type, game, text) {
  return html`<li><span>${raw(icon(type).outerHTML)}</span><div><b>${NAMES[type]}</b> ${type !== 'exit' && foundNote(game, type)}<p>${text}</p></div></li>`;
}

export const extras = [{
  name: 'signs', label: 'Explain the map signs', button: 'Map signs',
  draw: ({ game }) => html`<ul class="x-list">${Object.entries(EFFECTS).map(([type, text]) =>
    typeRow(type, game, text))}</ul>`,
}];
