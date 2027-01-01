// Extra help: what the jokers do.
import { html } from '../shared/screen.js';
import { JOKERS } from './rules.js';

export const extras = [{
  name: 'jokers', label: 'Explain the jokers', button: 'Jokers',
  draw: ({ game }) => html`<ul class="x-list">${Object.entries(JOKERS).map(([name, j]) =>
    html`<li class="${game.used.includes(name) ? 'gone' : ''}"><span>${j.icon}</span><div><b>${j.name}</b> <small>${j.for === 'painter' ? 'Painter' : 'Museum'}</small><p>${j.text}</p></div></li>`)}</ul><p class="hint">Pale jokers are used.</p>`,
}];
