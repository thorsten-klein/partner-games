import { dots, html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { LANGUAGES, WORDS, homeLanguage } from '../shared/words.js';
import { HOST } from '../shared/agree.js';
import { initial, playerColor } from '../shared/ui.js';
import { AGENTS, canGuess, guessers, missing, newGame, sideOf } from './rules.js';

export { act, removePlayer, viewFor } from './rules.js';
export const options = [
  { name: 'lang', label: 'Words', choices: LANGUAGES, preset: homeLanguage },
  { name: 'turns', label: 'Turns', choices: [[9, '9'], [11, '11, relaxed'], [7, '7, hard']] },
];
export const roles = (options, count) => ['a', 'b'].map((id, i) => (
  { id, name: ['Side A', 'Side B'][i], text: 'Sees one of the two keys and gives clues for it.', picture: `./duet/art/role-${id}.webp`, max: count - 1, min: 1 }));
export const create = ({ options: { lang, turns, roles: picks }, players }) =>
  newGame({ players, sides: picks && Object.fromEntries(players.map((id) => [id, picks[id] === 'a' ? 0 : 1])), turns: Number(turns ?? 9), words: WORDS[lang] });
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

function guessSign(n) {
  if (n.type === 'a') return ':tick:';
  if (n.type === 'k') return ':skull:';
  return ':cross:';
}

function turnHtml(n, players) {
  if (n.clue) return html`<b>${SIDE[n.side]}: “${plain(n.clue.word)}” ${n.clue.number}</b>`;
  return html`<span class="${n.type === 'a' ? 'good' : 'bad'}">${nameOf(players, n.by)}: “${plain(n.word)}” ${guessSign(n)}</span>`;
}

export const tell = (n, players) => turnHtml(n, players);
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

function keyColor(game, i) {
  if (game.keys[0][i] === 'a' || game.keys[1][i] === 'a') return 'a';
  if (game.keys[0][i] === 'k' || game.keys[1][i] === 'k') return 'k';
  return 'n';
}

function lengthClass(word) {
  if (word.length > 10) return 'longer';
  if (word.length > 8) return 'long';
  return '';
}

function endText(game) {
  if (game.won) return 'All agents found. You win!';
  if (game.news?.end === 'killer') return `“${game.news.word}” was a killer.`;
  return `“${game.news?.word}” was wrong. Time is up.`;
}

function deciderText(players, game) {
  return `${nameOf(players, game.decider)} decides`;
}

function agreeText(mine, open) {
  return `${mine - open.length} of ${mine} agree`;
}

function guessLabel(game, pick) {
  return `Guess “${game.words[pick]}”`;
}

function guessButtonText(pick, open, game, players, mine) {
  if (pick === undefined) return 'Tap a word';
  if (open.length) {
    if (game.decider) return deciderText(players, game);
    return agreeText(mine, open);
  }
  return guessLabel(game, pick);
}

function guessPanel({ guessing, phase, game, pick, open, players, mine, giver }) {
  if (guessing) return html`<div class="cta">
          ${phase === 'guess' && game.guesses > 0 && html`<button data-send="${json({ t: 'stop' })}">Stop here</button>`}
          <button class="primary" data-send="${json({ t: 'guess', i: pick ?? -1 })}" ${pick === undefined || open.length ? 'disabled' : ''}>
            ${guessButtonText(pick, open, game, players, mine)}</button></div>`;
  return html`<p>${SIDE[1 - giver]} is guessing. Keep a straight face.</p>`;
}

function deciderButton(game, id, players) {
  return html`<button class="mini" aria-pressed="${(game.decider ?? null) === id}"
          data-set='{"naming":false}' data-send="${json({ t: 'decider', id })}">${id ? nameOf(players, id) : 'All together'}</button>`;
}

function deciderLabel(players, game) {
  return `${nameOf(players, game.decider)} decides`;
}

function deciderPanel(local, game, players) {
  if (local.naming) return html`<span>Who decides?</span>
        ${[null, ...guessers(game)].map((id) => deciderButton(game, id, players))}`;
  return html`<button class="mini" data-set='{"naming":true}'>${game.decider ? deciderLabel(players, game) : 'Who decides?'}</button>`;
}

function markDot(players, id) {
  return html`<i style="background:${playerColor(players, id)}">${initial(nameOf(players, id))}</i>`;
}

function countButton(n, local) {
  return html`
        <button type="button" class="mini" data-set="${json({ number: n })}" aria-pressed="${(local.number ?? 2) === n}">${n}</button>`;
}

function deciderRow(local, game, players) {
  return html`<div class="row center">${deciderPanel(local, game, players)}</div>`;
}

function cellClass({ game, myKey, pick, over }, i) {
  const classes = ['word-card', `p${i % 4}`];
  if (game.found[i]) classes.push('found');
  else if (over) classes.push('open', `key-${keyColor(game, i)}`);
  else if (myKey) classes.push(`key-${myKey[i]}`);
  if (pick === i) classes.push('chosen');
  return classes.join(' ');
}

function wordCell(seat, word, i) {
  const { players, game, side, guessing, pick } = seat;
  const marks = Object.entries(game.picks).filter(([, n]) => n === i).map(([id]) => id);
  const can = guessing && canGuess(game, side, i);
  // A closed word that was already guessed wrong, per side that guessed.
  const missed = [1, 0].filter((g) => game.missed[1 - g][i] && !game.found[i]).map((g) => 'AB'[g]);
  return html`<button class="${cellClass(seat, i)}" data-note="w${i}" data-send="${json({ t: 'pick', i })}" ${can ? '' : 'disabled'} aria-pressed="${pick === i}">
      <span class="${lengthClass(word)}">${plain(word)}</span>
      <span class="marks">${missed.length > 0 && html`<small>${missed.join('+')} :cross:</small>`}${marks.map((id) =>
    markDot(players, id))}</span></button>`;
}

function clueTask({ game, side }, local) {
  if (side !== game.giver) return html`<p>${SIDE[game.giver]} is thinking of a clue for you.</p>`;
  return html`<p>Your clue. Which green words fit together?</p>
      <form class="send" data-form="clue">
        <input id="duet-clue" name="word" aria-label="Clue" placeholder="One word" maxlength="24" autocomplete="off" autocapitalize="words">
        <input type="hidden" name="number" value="${local.number ?? 2}">
        <button class="primary">Send</button></form>
      <div class="numbers" role="group" aria-label="Number of words">${[0, 1, 2, 3, 4, 5, 6].map((n) => countButton(n, local))}</div>`;
}

function guessTask({ me, players, game, guessing, pick }, local) {
  const { phase, giver } = game;
  const open = guessing && pick !== undefined ? missing(game, me, pick) : [];
  const mine = guessing ? sideOf(game, me).length : 0;
  const canName = me === HOST && guessers(game).length > 1;
  return html`
      ${game.clue ? html`<p class="big-word">${plain(game.clue.word)} <span class="count">${game.clue.number}</span></p>`
    : html`<p class="result bad">Last chance</p><p>No more clues. Every mistake is the end.</p>`}
      ${guessPanel({ guessing, phase, game, pick, open, players, mine, giver })}
      ${canName && deciderRow(local, game, players)}`;
}

function taskFor(seat, local) {
  const { game, found } = seat;
  if (game.phase === 'over') return html`<p class="result ${game.won ? 'good' : 'bad'}">${endText(game)}</p>
      <p>${found} of ${AGENTS} agents found.</p>`;
  return game.phase === 'clue' ? clueTask(seat, local) : guessTask(seat, local);
}

function statsRow({ game, side, over, found }) {
  const { phase, giver } = game;
  return html`<div class="stats">
      ${stat('Agents', `${found} of ${AGENTS}`)}
      ${side !== null && !over && stat(`You: ${SIDE[side]}, to find`, game.left[1 - side])}
      ${dots('Turns', game.turns, game.maxTurns, 'var(--sun)')}
      ${!over && phase !== 'sudden' && steps([`Clue: ${SIDE[giver]}`, `Guess: ${SIDE[1 - giver]}`], phase === 'clue' ? 0 : 1)}
    </div>`;
}

function newsRow(players, n) {
  return html`<p class="news center ${n.type === 'a' ? 'good' : ''}">${nameOf(players, n.by)}: “${plain(n.word)}” is ${n.type === 'a' ? 'an agent!' : 'nobody.'}</p>`;
}

function render({ me, players, game }, local) {
  const { side, phase, giver } = game;
  const over = phase === 'over';
  const seat = {
    me, players, game, side, over,
    myKey: side === null ? null : game.keys[side],
    guessing: side !== null && (phase === 'sudden' || (phase === 'guess' && side !== giver)),
    pick: game.picks[me],
    found: game.found.filter(Boolean).length,
  };
  return html`<div class="felt wide-felt">
    ${statsRow(seat)}
    <div class="word-grid">${game.words.map((word, i) => wordCell(seat, word, i))}</div>
    ${side !== null && !over && html`<ul class="key-legend"><li class="a">For your clues</li><li class="n">Nobody</li><li class="k">Killer, game over</li></ul>`}
    ${game.news && !over && newsRow(players, game.news)}
    <div class="sheet own">${taskFor(seat, local)}</div>
    <div class="row center sides">${[0, 1].map((s) => html`<div>${SIDE[s]}: ${Object.keys(game.sides).filter((id) => game.sides[id] === s).map((id) => who(players, id))}</div>`)}</div>
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.turns}` });
