import { html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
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

// A task as a small picture: four piles, and what they must show.
const box = (look, text = '') => html`<i class="${look}">${text}</i>`;
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

function belowText(n) {
  return `< ${n}`;
}

function aboveText(n) {
  return `> ${n}`;
}

const SKETCH = {
  sum: (n) => html`${many(4, () => box('any'))}<b>= ${n}</b>`,
  below: (n) => html`${many(4, () => box('any'))}<b>${belowText(n)}</b>`,
  above: (n) => html`${many(4, () => box('any'))}<b>${aboveText(n)}</b>`,
  colorSum: (c, n) => html`${box(c, SIGNS[c])}${box(c, SIGNS[c])}<b>= ${n}</b>`,
  colorCount: (n, c) => html`${many(n, () => box(c, SIGNS[c]))}${many(4 - n, () => box('no', ':cross:'))}`,
  apart: (c) => html`${box(c, SIGNS[c])}${box('no', ':cross:')}${box(c, SIGNS[c])}${box('no', ':cross:')}`,
  only: (a, b) => html`${box(a, SIGNS[a])}${box(b, SIGNS[b])}${box(a, SIGNS[a])}${box(b, SIGNS[b])}`,
  allColors: () => Object.keys(SIGNS).map((c) => box(c, SIGNS[c])),
  allNumbers: () => ['1', '2', '3', '4'].map((n) => box('any', n)),
  even: () => ['2', '4', '6', '2'].map((n) => box('any', n)),
  odd: () => ['1', '3', '5', '7'].map((n) => box('any', n)),
  low: (n) => html`${many(4, () => box('any'))}<b>≤ ${n}</b>`,
  high: (n) => html`${many(4, () => box('any'))}<b>≥ ${n}</b>`,
  same: (n) => html`${many(n, () => box('any', '='))}${many(4 - n, () => box('no', ':cross:'))}`,
  number: (n, v) => html`${many(n, () => box('any', v))}${many(4 - n, () => box('no', ':cross:'))}`,
  rising: () => many(4, (i) => box(`any bar h${i}`)),
  falling: () => many(4, (i) => box(`any bar h${3 - i}`)),
  run: () => ['4', '2', '3', '5'].map((n) => box('any', n)),
};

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
  return `now ${now}`;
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
    ${game.over && html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'All tasks done. Tippi toppi!' : stuckText(players, game)}</p>`}
    <div class="tt-tasks">${game.tasks.map((text, i) => { const now = progress(game.jobs[i], game.piles); return html`<div class="tt-task"><span class="tt-sketch" aria-hidden="true">${SKETCH[game.jobs[i][0]](...game.jobs[i].slice(1))}</span><p>${text}</p>${now !== null && nowNote(now)}</div>`; })}</div>
    ${game.last?.done.length > 0 && html`<p class="news good center">Done: ${game.last.done.join('. ')}</p>`}
    <div class="tt-piles">${game.piles.map(pile)}</div>
    ${!game.over && html`<p class="hint center">Same color or same number fits on a pile.</p>`}
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${turnText(game, mine, card, players)}</p>
      <div class="row center">${hand.map((c) => handCard(c, card, mine, face))}</div></div>`}
    <div class="row center">${game.players.filter((id) => id !== me).map((id) => who(players, id))}</div>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}${g.done}` });
