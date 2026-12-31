import { html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { LEVELS, act, fits, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const options = [{ name: 'tasks', label: 'Level', choices: LEVELS }];
export const create = ({ options: { tasks }, players }) => newGame({ players, tasks: Number(tasks ?? 16) });
export const isOver = (game) => game.over;
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (!game.over && game.players[game.turn] === id ? 'Turn' : '');

export const rules = `
  <p>Solve all tasks together before the cards run out.</p>
  <ol>
    <li>There are four piles. On your turn play one card on a pile. The color or the number must be the same.</li>
    <li>Four tasks are open. Only the top cards of the piles count. If a task is true, it is done and a new one comes.</li>
    <li>Then you draw a card.</li>
  </ol>
  <p>Do not say colors or numbers of your cards. You may say which pile is good for you, or which one the others should leave: use the buttons under the piles.</p>
  <p>You lose when a player cannot play. “Exactly three” means three, not four.</p>`;

const SIGNS = { orange: ':circle:', purple: ':diamond:', green: ':up:', pink: ':heart:' };

function render({ me, players, game }, local) {
  const mine = !game.over && game.players[game.turn] === me;
  const { hand } = game;
  const card = hand?.find((c) => c.id === local.card);
  const face = ({ color, number }) => html`${number}<small>${SIGNS[color]}</small>`;
  const pile = (top, i) => {
    const ok = mine && card && fits(card, top);
    const hints = Object.entries(game.hints).filter(([, h]) => h.pile === i);
    return html`<div class="tt-pile">
      <button class="card tt ${top.color} ${ok ? 'target' : card && mine ? 'dull' : ''} ${game.last?.pile === i ? 'fresh' : ''}" ${ok ? '' : 'disabled'}
        data-send="${json({ t: 'play', card: card?.id, pile: i })}" data-set='{"card":null}' aria-label="Pile ${i + 1}: ${top.color} ${top.number}">${face(top)}</button>
      ${!game.over && hand && !mine && html`<span class="tt-talk">
        <button data-send="${json({ t: 'hint', pile: i, good: true })}" aria-label="Pile ${i + 1} is good for me">:thumb:</button>
        <button data-send="${json({ t: 'hint', pile: i, good: false })}" aria-label="Leave pile ${i + 1}">:hand:</button></span>`}
      ${hints.map(([id, h]) => html`<small>${h.good ? ':thumb:' : ':hand:'} ${nameOf(players, id)}</small>`)}</div>`;
  };
  return html`<div class="felt">
    <div class="stats">${stat('Tasks', `${game.done} of ${game.total}`)}${stat('Deck', game.deck)}</div>
    ${game.over && html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'All tasks done. Tippi toppi!' : `${nameOf(players, game.players[game.turn])} cannot play. ${game.total - game.done} tasks left.`}</p>`}
    <div class="tt-tasks">${game.tasks.map((text) => html`<p>${text}</p>`)}</div>
    ${game.last?.done.length > 0 && html`<p class="news good center">Done: ${game.last.done.join('. ')}</p>`}
    <div class="tt-piles">${game.piles.map(pile)}</div>
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${game.over ? 'Your cards' : mine ? (card ? 'Tap a pile.' : 'Your turn. Pick a card.') : `${nameOf(players, game.players[game.turn])} plays.`}</p>
      <div class="row center">${hand.map((c) => html`<button class="card tt ${c.color} ${c === card ? 'chosen' : ''}" ${mine ? '' : 'disabled'}
        data-set="${json({ card: c.id })}" aria-label="${c.color} ${c.number}">${face(c)}</button>`)}</div></div>`}
    <div class="row center">${game.players.filter((id) => id !== me).map((id) => who(players, id))}</div>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}${g.done}` });
