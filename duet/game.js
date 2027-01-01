import { dots, html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { WORDS, WORD_LISTS, homeLanguage } from '../shared/words.js';
import { HOST } from '../shared/agree.js';
import { initial, playerColor } from '../shared/ui.js';
import { AGENTS, act, canGuess, guessers, missing, newGame, sideOf, removePlayer, viewFor } from './rules.js';

export { act, removePlayer, viewFor };
export const options = [
  { name: 'lang', label: 'Words', choices: WORD_LISTS, preset: homeLanguage },
  { name: 'turns', label: 'Turns', choices: [[9, '9'], [11, '11, relaxed'], [7, '7, hard']] },
];
export const create = ({ options: { lang, turns }, players }) =>
  newGame({ players, turns: Number(turns ?? 9), words: WORDS[lang] });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.sides[id] !== undefined;
const SIDE = ['Side A', 'Side B'];
export const notes = (game) => (isOver(game) ? null : 'text');
// Each clue, and what was guessed for it.
export const story = (game) => {
  const turn = game.maxTurns - game.turns;
  if (game.clue && !game.guesses && !game.news) return { clue: game.clue, side: game.giver, turn };
  return game.news && { ...game.news, turn };
};
export const tell = (n, players) => (n.clue
  ? html`<b>${SIDE[n.side]}: “${plain(n.clue.word)}” ${n.clue.number}</b>`
  : html`<span class="${n.type === 'a' ? 'good' : 'bad'}">${nameOf(players, n.by)}: “${plain(n.word)}” ${n.type === 'a' ? ':tick:' : n.type === 'k' ? ':skull:' : ':cross:'}</span>`);
export const tag = (game, id) => ['A', 'B'][game.sides[id]] ?? '';
export const decided = (game, id) => (guessers(game).includes(id) ? game.picks[id] !== undefined : null);

export { extras } from './extras.js';
export const risky = ['guess']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'clue' && game.sides[id] === game.giver;

export const rules = `
  <p>Find all 15 agents in 9 turns. There are two sides, A and B. Each side has its own secret key.</p>
  <ol>
    <li>The sides take turns to give a clue: one word and a number. The number says how many words fit.</li>
    <li>The other side taps words. All of a side must pick the same word. A <b>green</b> agent is good, go on guessing.</li>
    <li>A <b>neutral</b> word ends the turn. You can also stop after at least one right guess.</li>
    <li>A <b>killer</b> ends the game at once.</li>
  </ol>
  <p>Your key shows what the <em>other</em> side should find. A word can be an agent on your key and a killer on theirs. After 9 turns you can still guess, but every mistake is the end.</p>
  <p>Do not use words from the table, or parts of them.</p>`;

function render({ me, players, game }, local) {
  const { side, phase, giver } = game;
  const over = phase === 'over';
  const myKey = side === null ? null : game.keys[side];
  const guessing = side !== null && (phase === 'sudden' || (phase === 'guess' && side !== giver));
  const pick = game.picks[me];
  const open = guessing && pick !== undefined ? missing(game, me, pick) : [];
  const mine = guessing ? sideOf(game, me).length : 0;
  const canName = me === HOST && guessers(game).length > 1;
  const found = game.found.filter(Boolean).length;

  const cell = (word, i) => {
    const marks = Object.entries(game.picks).filter(([, n]) => n === i).map(([id]) => id);
    const classes = ['word-card', `p${i % 4}`];
    if (game.found[i]) classes.push('found');
    else if (over) classes.push('open', `key-${game.keys[0][i] === 'a' || game.keys[1][i] === 'a' ? 'a' : game.keys[0][i] === 'k' || game.keys[1][i] === 'k' ? 'k' : 'n'}`);
    else if (myKey) classes.push(`key-${myKey[i]}`);
    if (pick === i) classes.push('chosen');
    const can = guessing && canGuess(game, side, i);
    // A closed word that was already guessed wrong, per side that guessed.
    const missed = [1, 0].filter((g) => game.missed[1 - g][i] && !game.found[i]).map((g) => 'AB'[g]);
    return html`<button class="${classes.join(' ')}" data-note="w${i}" data-send="${json({ t: 'pick', i })}" ${can ? '' : 'disabled'} aria-pressed="${pick === i}">
      <span class="${word.length > 10 ? 'longer' : word.length > 8 ? 'long' : ''}">${plain(word)}</span>
      <span class="marks">${missed.length > 0 && html`<small>${missed.join('+')} :cross:</small>`}${marks.map((id) =>
    html`<i style="background:${playerColor(players, id)}">${initial(nameOf(players, id))}</i>`)}</span></button>`;
  };

  let task;
  if (over) {
    task = html`<p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'All agents found. You win!'
      : game.news?.end === 'killer' ? `“${game.news.word}” was a killer.` : `“${game.news?.word}” was wrong. Time is up.`}</p>
      <p>${found} of ${AGENTS} agents found.</p>`;
  } else if (phase === 'clue') {
    task = side === giver ? html`<p>Your clue. Which green words fit together?</p>
      <form class="send" data-form="clue">
        <input id="duet-clue" name="word" aria-label="Clue" placeholder="One word" maxlength="24" autocomplete="off" autocapitalize="words">
        <input type="hidden" name="number" value="${local.number ?? 2}">
        <button class="primary">Send</button></form>
      <div class="numbers" role="group" aria-label="Number of words">${[0, 1, 2, 3, 4, 5, 6].map((n) => html`
        <button type="button" class="mini" data-set="${json({ number: n })}" aria-pressed="${(local.number ?? 2) === n}">${n}</button>`)}</div>`
      : html`<p>${SIDE[giver]} is thinking of a clue for you.</p>`;
  } else {
    task = html`
      ${game.clue ? html`<p class="big-word">${plain(game.clue.word)} <span class="count">${game.clue.number}</span></p>`
      : html`<p class="result bad">Last chance</p><p>No more clues. Every mistake is the end.</p>`}
      ${guessing ? html`<div class="cta">
          ${phase === 'guess' && game.guesses > 0 && html`<button data-send="${json({ t: 'stop' })}">Stop here</button>`}
          <button class="primary" data-send="${json({ t: 'guess', i: pick ?? -1 })}" ${pick === undefined || open.length ? 'disabled' : ''}>
            ${pick === undefined ? 'Tap a word' : open.length ? (game.decider ? `${nameOf(players, game.decider)} decides` : `${mine - open.length} of ${mine} agree`) : `Guess “${game.words[pick]}”`}</button></div>`
      : html`<p>${SIDE[1 - giver]} is guessing. Keep a straight face.</p>`}
      ${canName && html`<div class="row center">${local.naming ? html`<span>Who decides?</span>
        ${[null, ...guessers(game)].map((id) => html`<button class="mini" aria-pressed="${(game.decider ?? null) === id}"
          data-set='{"naming":false}' data-send="${json({ t: 'decider', id })}">${id ? nameOf(players, id) : 'All together'}</button>`)}`
      : html`<button class="mini" data-set='{"naming":true}'>${game.decider ? `${nameOf(players, game.decider)} decides` : 'Who decides?'}</button>`}</div>`}`;
  }
  const n = game.news;
  return html`<div class="felt wide-felt">
    <div class="stats">
      ${stat('Agents', `${found} of ${AGENTS}`)}
      ${side !== null && !over && stat(`You: ${SIDE[side]}, to find`, game.left[1 - side])}
      ${dots('Turns', game.turns, game.maxTurns, 'var(--sun)')}
      ${!over && phase !== 'sudden' && steps([`Clue: ${SIDE[giver]}`, `Guess: ${SIDE[1 - giver]}`], phase === 'clue' ? 0 : 1)}
    </div>
    <div class="word-grid">${game.words.map(cell)}</div>
    ${side !== null && !over && html`<ul class="key-legend"><li class="a">For your clues</li><li class="n">Nobody</li><li class="k">Killer, game over</li></ul>`}
    ${n && !over && html`<p class="news center ${n.type === 'a' ? 'good' : ''}">${nameOf(players, n.by)}: “${plain(n.word)}” is ${n.type === 'a' ? 'an agent!' : 'nobody.'}</p>`}
    <div class="sheet own">${task}</div>
    <div class="row center sides">${[0, 1].map((s) => html`<div>${SIDE[s]}: ${Object.keys(game.sides).filter((id) => game.sides[id] === s).map((id) => who(players, id))}</div>`)}</div>
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.turns}` });
