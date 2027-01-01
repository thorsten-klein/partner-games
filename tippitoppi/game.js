import { html, json, mountScreen, nameOf, playerRow, stat } from '../shared/screen.js';
import { LEVELS, fits, newGame, progress } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [{ name: 'tasks', finished: (game, rules) => [rules.tasks ?? 16], label: 'Level', choices: LEVELS }];
export const create = ({ options: { tasks }, players }) => newGame({ players, tasks: Number(tasks ?? 16) });
export const isOver = (game) => game.over;
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (!game.over && game.players[game.turn] === id ? 'Turn' : '');

export { extras } from './extras.js';
export const risky = ['play']; // moves that cannot be changed later

export const rules = `
  <p>Solve all tasks together before the cards run out.</p>
  <ol>
    <li>There are four piles. On your turn play one card on a pile. The color or the number must be the same.</li>
    <li>Four tasks are open. Only the top cards of the piles count. If a task is true, it is done and a new one comes.</li>
    <li>Then you draw a card.</li>
  </ol>
  <p>Do not say colors or numbers of your cards. You may say which pile is good for you, or which one the others should leave: use the buttons under the piles.</p>
  <p>You lose when a player cannot play. “Exactly three” means three, not four.</p>`;

export const SIGNS = { orange: ':ttorange:', purple: ':ttpurple:', green: ':ttgreen:', pink: ':ttpink:' };

export const story = (game) => game.last && { ...game.last, card: game.piles[game.last.pile] };

function pileName(pile) {
  return `Pile ${pile + 1}`;
}

function doneNote(done) {
  return html`<b class="good">Done: ${done.join('. ')}</b>`;
}

export const tell = ({ by, pile, card, done }, players) => html`${nameOf(players, by)}: <span class="card small tt ${card.color}">${card.number}<small>${SIGNS[card.color]}</small></span> ${pileName(pile)}
  ${done.length > 0 && doneNote(done)}`;

// Each task shows small cards: painted ones for a color, white ones for any color.
// A card is a color, or the text on a white card. Only the cards that matter are there. Null is a gap.
const ANY = ['', '', '', ''];
const some = (n, card) => Array.from({ length: n }, () => card);
const TASK_CARDS = {
  sum: () => ANY,
  below: () => ANY,
  above: () => ANY,
  colorSum: (c) => [c, c],
  colorCount: (n, c) => some(n, c),
  apart: (c) => [c, null, c],
  only: (a, b) => [a, b, a, b],
  allColors: () => Object.keys(SIGNS),
  allNumbers: () => [1, 2, 3, 4],
  even: () => [2, 4, 6, 2],
  odd: () => [1, 3, 5, 7],
  low: () => ANY,
  high: () => ANY,
  same: (n) => some(n, '='),
  number: (n, v) => some(n, v),
  rising: () => [1, 3, 4, 6],
  falling: () => [6, 4, 3, 1],
  run: () => [4, 2, 3, 5],
};
export const taskCards = ([kind, ...args]) => TASK_CARDS[kind](...args);

// The sign and the number behind the cards.
const LIMITS = { sum: '=', below: '<', above: '>', colorSum: '=', low: '≤', high: '≥' };

function smallCard(card) {
  if (card === null) return html`<i class="card small free"></i>`;
  if (SIGNS[card]) return html`<i class="card small tt ${card}">${SIGNS[card]}</i>`;
  return html`<i class="card small">${card}</i>`;
}

const limitNote = (sign, n) => html`<b>${sign}${n}</b>`;

function taskBox(job, text, piles) {
  if (!job) return html`<div class="tt-task done">:tick:<p>Done</p></div>`; // no new task is left
  const limit = LIMITS[job[0]];
  const now = progress(job, piles);
  return html`<div class="tt-task"><span class="tt-cards" aria-hidden="true">${taskCards(job).map(smallCard)}${limit && limitNote(limit, job.at(-1))}</span><p>${text}</p>${now !== null && nowNote(now)}</div>`;
}

function pileClass(ok, card, mine) {
  if (ok) return 'target';
  if (card && mine) return 'dull';
  return '';
}

function turnText(game, mine, card, players) {
  if (game.over) return 'Your cards';
  if (mine) {
    if (card) return 'Tap a pile.';
    return 'Your turn. Pick a card.';
  }
  return `${nameOf(players, game.players[game.turn])} plays.`;
}

function nowText(now) {
  return `Info: now ${now}`;
}

function hintNote(h, players, id) {
  return html`<small>${h.good ? ':thumb:' : ':hand:'} ${nameOf(players, id)}</small>`;
}

function stuckText(players, game) {
  return `${nameOf(players, game.players[game.turn])} cannot play. ${game.total - game.done} tasks left.`;
}

function nowNote(now) {
  return html`<small>${nowText(now)}</small>`;
}

function handCard(c, card, mine, face) {
  return html`<button class="card tt ${c.color} ${c === card ? 'chosen' : ''}" ${mine ? '' : 'disabled'}
        data-set="${json({ card: c.id })}" aria-label="${c.color} ${c.number}">${face(c)}</button>`;
}

function render({ me, players, game }, local) {
  const mine = !game.over && game.players[game.turn] === me;
  const { hand } = game;
  const card = hand?.find((c) => c.id === local.card);
  const face = ({ color, number }) => html`${number}<small>${SIGNS[color]}</small>`;
  const pile = (top, i) => {
    const ok = mine && card && fits(card, top);
    const hints = Object.entries(game.hints).filter(([, h]) => h.pile === i);
    return html`<div class="tt-pile">
      <button class="card tt ${top.color} ${pileClass(ok, card, mine)} ${game.last?.pile === i ? 'fresh' : ''}" ${ok ? '' : 'disabled'}
        data-send="${json({ t: 'play', card: card?.id, pile: i })}" data-set='{"card":null}' aria-label="Pile ${i + 1}: ${top.color} ${top.number}">${face(top)}</button>
      ${!game.over && hand && !mine && html`<span class="tt-talk">
        <button data-send="${json({ t: 'hint', pile: i, good: true })}" aria-label="Pile ${i + 1} is good for me">:thumb:</button>
        <button data-send="${json({ t: 'hint', pile: i, good: false })}" aria-label="Leave pile ${i + 1}">:hand:</button></span>`}
      ${hints.map(([id, h]) => hintNote(h, players, id))}</div>`;
  };
  return html`<div class="felt">
    <div class="stats">${stat('Tasks', `${game.done} of ${game.total}`)}${stat('Deck', game.deck)}<span class="stat-bar" aria-hidden="true"><i style="width:${Math.round((game.done / game.total) * 100)}%"></i></span></div>
    ${playerRow(players, game.players, { active: (id) => !game.over && game.players[game.turn] === id })}
    ${game.over && html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'All tasks done. Tippi toppi!' : stuckText(players, game)}</p>`}
    <div class="tt-tasks">${game.tasks.map((text, i) => taskBox(game.jobs[i], text, game.piles))}</div>
    ${game.last?.done.length > 0 && html`<p class="news good center">Done: ${game.last.done.join('. ')}</p>`}
    <div class="tt-piles">${game.piles.map(pile)}</div>
    ${!game.over && html`<p class="hint center">Same color or same number fits on a pile.</p>`}
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${turnText(game, mine, card, players)}</p>
      <div class="row center">${hand.map((c) => handCard(c, card, mine, face))}</div></div>`}
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}${g.done}` });
