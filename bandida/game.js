// Bandida: the screen of Bandido with other pictures, and three goals.
import { newGame } from './rules.js';

export * from '../bandido/game.js';
export const options = [
  { name: 'mode', finished: (game) => [game.mode], label: 'Goal', choices: [['catch', 'Catch Bandida'], ['escape', 'Help Bandida escape'], ['lovers', 'Bandida and Bandido escape']] },
  { name: 'exits', label: 'First card', choices: [[5, '5 exits'], [6, '6 exits, harder']] },
];
const MODES = ['catch', 'escape', 'lovers'];
export const create = ({ options: { mode, exits }, players }) => newGame({ players, mode: mode ?? 'catch', exits: Number(exits ?? 5) });
const next = (game) => (game.won ? MODES[MODES.indexOf(game.mode) + 1] : undefined);
export const nextOptions = (game, before) => ({ ...before, mode: next(game) ?? game.mode });
export const nextLabel = (game) => (next(game) ? 'Next goal' : 'Play again');
export { extras } from './extras.js';

export const rules = `
  <p>Play like in Bandido: place a card, so that it joins a tunnel and fits on all sides. Then draw a new card. You win or lose together. You lose when the pile is empty.</p>
  <h3>Three goals</h3>
  <ul>
    <li><b>Catch Bandida:</b> close all exits.</li>
    <li><b>Help Bandida escape:</b> the ladder is in the pile. Place it, and close all other exits.</li>
    <li><b>Bandida and Bandido escape:</b> the card with Bandido is in the pile, too. Place both, and close all other exits. If you close everything too early, you lose.</li>
  </ul>
  <h3>Objects</h3>
  <p>They work when you place them.</p>
  <ul>
    <li><b>Backpack:</b> from now on you have one card more.</li>
    <li><b>Dynamite:</b> place one more card right away.</li>
    <li><b>Broken tool:</b> place all your cards, then draw three new ones.</li>
    <li><b>Map:</b> take three cards away from the table. The tunnels must stay joined.</li>
    <li><b>Water bottle:</b> nobody may talk until your next turn.</li>
  </ul>
  <h3>Alarms</h3>
  <p>They work as soon as somebody draws them. Either everybody throws a card away, or the first five cards of the pile are gone.</p>
  <p>Talk about the plan. But do not show or describe your cards.</p>`;
