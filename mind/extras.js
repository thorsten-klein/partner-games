// Extra help: what each level brings.
import { html } from '../shared/screen.js';
import { REWARDS } from './rules.js';

function levelClass(n, game) {
  if (n < game.level) return 'gone';
  if (n === game.level) return 'now';
  return '';
}

function rewardSign(n) {
  if (REWARDS[n] === 'star') return ':goldstar:';
  if (REWARDS[n] === 'life') return ':love:';
  return '';
}

function levelRow(n, game) {
  return html`<tr class="${levelClass(n, game)}"><th>${n}</th><td>${n}</td><td>${rewardSign(n)}</td></tr>`;
}

export const extras = [{
  name: 'levels', label: 'Show all levels', button: 'All levels',
  draw: ({ game }) => html`<table class="x-table"><tr><th>Level</th><th>Cards each</th><th>You get</th></tr>${Array.from({ length: game.levels }, (_, i) => i + 1).map((n) =>
    levelRow(n, game))}</table>`,
}];
