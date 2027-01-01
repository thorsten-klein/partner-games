// Extra help: what the objects do, and which cards are still to come.
import { html } from '../shared/screen.js';
import { extras as more, OBJECTS } from '../bandido/game.js';

export const extras = [{
  name: 'objects', label: 'Explain the objects', button: 'Objects',
  draw: () => html`<ul class="x-lines bd-objects">${Object.entries(OBJECTS).map(([kind, [name, text]]) => html`<li><img src="./${kind === 'lover' ? 'bandido' : 'bandida'}/art/${kind === 'lover' ? 'bandit' : kind}.webp" alt="" width="40" height="40"><span><b>${name}:</b> ${text}</span></li>`)}</ul>`,
}, ...more];
