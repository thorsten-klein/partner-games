// Extra help: what each enemy does, and the powers of all heroes.
import { html } from '../shared/screen.js';
import { FOES, HEROES } from './rules.js';

const LAND = { desert: 'Desert', fortress: 'Fortress', forest: 'Forest', cave: 'Ice cave' };
export const extras = [{
  name: 'foes', label: 'Explain the enemies', button: 'Enemies',
  draw: () => html`<p>A new enemy calls all enemies with a lower rank. Then it attacks, too. Dice with a sum of 6 beat it.</p>
    <ul class="x-lines">${Object.values(FOES).filter(([, land]) => land).map(([name, land, rank]) => html`<li><b>${name}</b>: ${LAND[land]}, ${`rank ${rank}`}</li>`)}</ul>`,
}, {
  name: 'heroes', label: 'Show the powers of the heroes', button: 'Heroes',
  draw: ({ game }) => html`<ul class="x-lines">${Object.values(game.heroes).map((hero) => html`<li><b>${HEROES[hero][0]}:</b> ${HEROES[hero][1]}</li>`)}${!Object.keys(game.heroes).length && html`<li>Nobody has a hero yet.</li>`}</ul>`,
}];
