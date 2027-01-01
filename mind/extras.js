// Extra help: what each level brings.
import { html } from '../shared/screen.js';
import { REWARDS } from './rules.js';

export const extras = [{
  name: 'levels', label: 'Show all levels', button: 'All levels',
  draw: ({ game }) => html`<table class="x-table"><tr><th>Level</th><th>Cards each</th><th>You get</th></tr>${Array.from({ length: game.levels }, (_, i) => i + 1).map((n) =>
    html`<tr class="${n < game.level ? 'gone' : n === game.level ? 'now' : ''}"><th>${n}</th><td>${n}</td><td>${REWARDS[n] === 'star' ? ':goldstar:' : REWARDS[n] === 'life' ? ':love:' : ''}</td></tr>`)}</table>`,
}];
