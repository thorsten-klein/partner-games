// Extra help: all tools, what they cost and what they do.
import { html } from '../shared/screen.js';
import { SKILLS, STUFF, TOOLS } from './cards.js';

const pictures = (list, names) => Object.entries(list).map(([name, n]) => `${n} ${names[name][1]}`).join(' ');

export const extras = [{
  name: 'tools', label: 'Show all tools', button: 'All tools',
  draw: ({ game }) => html`<table class="x-table"><tr><th>Tool</th><th>Costs</th><th>Helps</th></tr>${Object.entries(TOOLS).filter(([id]) => game.recipes.includes(id) || !['raft', 'hatchet'].includes(id)).map(([id, t]) =>
    html`<tr class="${game.recipes.includes(id) ? '' : 'gone'}"><th>${t.icon} ${t.name}</th><td>${pictures(t.cost, STUFF)}</td><td>${t.text ?? pictures(t.adds, SKILLS)}</td></tr>`)}</table>
    <p class="hint">Pale tools need a new idea first.</p>`,
}];
