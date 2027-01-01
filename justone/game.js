import { html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { WORDS, WORD_LISTS, homeLanguage } from '../shared/words.js';
import { act, cluesEach, newGame, removePlayer, viewFor } from './rules.js';

export { act, removePlayer, viewFor };
export const options = [
  { name: 'lang', label: 'Words', choices: WORD_LISTS, preset: homeLanguage },
  { name: 'cards', label: 'Cards', choices: [[13, '13'], [9, '9'], [5, '5, short']] },
];
export const create = ({ options: { lang, cards }, players }) =>
  newGame({ players, cards: Number(cards ?? 13), words: WORDS[lang] });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (game.phase !== 'over' && id === game.guesser ? 'Guesser' : '');
export const decided = (game, id) => (game.phase === 'write' && game.players.includes(id) && id !== game.guesser ? game.done.includes(id) : null);

export const story = (game) => game.phase === 'result' && { id: game.round, word: game.word, outcome: game.outcome, guess: game.guess, clues: game.clues.filter((c) => !c.out).map((c) => c.text) };
export const tell = ({ word, outcome, guess, clues }) => html`<b class="${outcome === 'right' ? 'good' : 'bad'}">${plain(word)} ${outcome === 'right' ? ':tick:' : ':cross:'}</b> ${outcome === 'wrong' && guess && html`“${plain(guess)}”`}<div><small>${plain(clues.join(', '))}</small></div>`;

export { extras } from './extras.js';
export const risky = ['write', 'guess', 'pass']; // moves that cannot be changed later
export const waits = (game, id) => ['pick', 'guess'].includes(game.phase) && id === game.guesser;

export const rules = `
  <p>One player guesses a secret word. All others help with a clue of one word. But equal clues are removed!</p>
  <ol>
    <li>The guesser picks a number from 1 to 5, without seeing the words.</li>
    <li>All others see the word and secretly write one clue. With three players, each writes two.</li>
    <li>Compare the clues. Equal ones are out. Also remove clues of the same word family.</li>
    <li>The guesser sees what is left and has one guess. Or passes.</li>
  </ol>
  <p>A right guess is one point. A wrong guess also costs the next card. Passing costs only this card. The normal game has 13 cards.</p>`;

function rating(points) {
  if (points >= 13) return 'Perfect score!';
  if (points >= 11) return 'Amazing! Almost perfect.';
  if (points >= 9) return 'Very good, you know each other.';
  if (points >= 7) return 'Good. You can do more.';
  return points >= 4 ? 'A start. Play again!' : 'Oops. Play again!';
}

function render({ me, players, game }) {
  const { phase } = game;
  const guesser = me === game.guesser;
  const inGame = game.players.includes(me);
  const writer = inGame && !guesser;
  const guesserName = nameOf(players, game.guesser);
  const writers = game.players.filter((id) => id !== game.guesser);

  const notes = (list, tap) => html`<div class="notes">${list.map((clue, i) => html`
    <button class="note ${clue.out ? 'out' : ''}" ${tap ? '' : 'disabled'} data-send="${json({ t: 'toggle', i })}" aria-pressed="${!clue.out}">
      <b>${plain(clue.text)}</b><small>${nameOf(players, clue.by)}${clue.out ? ' · out' : ''}</small></button>`)}</div>`;

  let body;
  if (phase === 'over') {
    body = html`<div class="sheet center"><p class="result">${game.score} of ${game.cards} points</p><p>${rating((game.score / game.cards) * 13)}</p></div>`;
  } else if (phase === 'pick') {
    body = guesser ? html`<div class="sheet center"><p class="result">You guess!</p><p>Pick a number.</p>
        <div class="row center">${[0, 1, 2, 3, 4].map((n) => html`<button class="card" ${game.banned.includes(n) ? 'disabled' : ''}
          data-send="${json({ t: 'pick', n })}">${n + 1}</button>`)}</div></div>`
      : html`<div class="sheet"><p>${guesserName} picks a number.</p>
        ${writer && html`<ol class="word-list">${game.card.map((word, i) => html`<li class="${game.banned.includes(i) ? 'gone' : ''}">${word}</li>`)}</ol>`}</div>`;
  } else if (phase === 'write') {
    const need = cluesEach(game);
    const mine = game.clues.length;
    body = html`
      ${writer && html`<div class="sheet center"><p>The word is</p><p class="big-word">${plain(game.word)}</p>
        ${game.clues.length > 0 && notes(game.clues, false)}
        ${mine < need ? html`<form class="send" data-form="write">
            <input id="clue-${game.round}-${mine}" name="text" aria-label="Your clue" placeholder="${need > 1 ? `Clue ${mine + 1} of ${need}` : 'Your clue'}" maxlength="24" autocomplete="off" autocapitalize="words">
            <button class="primary">Send</button></form>
          ${!mine && game.banned.length < 4 && html`<button class="quiet" data-send="${json({ t: 'unknown' })}">I do not know this word</button>`}`
      : html`<p>Sent. Wait for the others.</p>`}</div>`}
      ${guesser && html`<div class="sheet center"><p class="result">No peeking!</p><p>The others are writing.</p></div>`}
      <div class="row center">${writers.map((id) => html`<span class="stat">${who(players, id)}</span>`)}</div>`;
  } else if (phase === 'compare') {
    body = guesser ? html`<div class="sheet center"><p class="result">Almost there</p><p>The others compare their clues.</p></div>`
      : html`<p class="big-word center">${plain(game.word)}</p>${notes(game.clues, writer)}
        ${writer && html`<div class="sheet"><p>Equal clues are out. Tap a clue to take it out or put it back.</p>
          <div class="cta"><button class="primary" data-send="${json({ t: 'show' })}">Show to ${guesserName}</button></div></div>`}`;
  } else if (phase === 'guess') {
    body = html`${!guesser && writer && html`<p class="big-word center">${plain(game.word)}</p>`}
      ${notes(game.clues, false)}
      ${guesser && game.removed > 0 && html`<p class="hint center">${game.removed} removed</p>`}
      ${guesser ? html`<div class="sheet">
          ${!game.clues.length && html`<p>No clue is left. Better pass.</p>`}
          <form class="send" data-form="guess">
          <input id="guess-${game.round}" name="text" aria-label="Your guess" placeholder="Your guess" maxlength="40" autocomplete="off" autocapitalize="words">
          <button class="primary">Guess</button></form>
          <div class="cta"><button data-send="${json({ t: 'pass' })}">Pass</button></div></div>`
      : html`<div class="sheet center"><p>${guesserName} is thinking.</p></div>`}`;
  } else {
    const text = { right: 'Right!', wrong: 'Not quite.', pass: 'Passed.' }[game.outcome];
    body = html`<div class="sheet center">
        <p class="result ${game.outcome === 'right' ? 'good' : game.outcome === 'wrong' ? 'bad' : ''}">${text}</p>
        <p>The word was</p><p class="big-word">${plain(game.word)}</p>
        ${game.guess && game.outcome !== 'right' && html`<p>${guesserName} said “${game.guess}”.</p>`}
        <div class="cta">
          ${writer && game.outcome === 'wrong' && html`<button data-send="${json({ t: 'accept' })}">Count it as right</button>`}
          ${inGame && html`<button class="primary" data-send="${json({ t: 'next' })}">Next card</button>`}</div>
      </div>${notes(game.clues, false)}`;
  }
  return html`<div class="felt">
    <div class="stats">${stat('Points', game.score)}${phase !== 'over' && stat('Cards left', game.left + (phase === 'result' ? 0 : 1))}
      ${phase !== 'over' && steps(['Number', 'Write clues', 'Equal ones out', 'Guess'], { pick: 0, write: 1, compare: 2 }[phase] ?? 3)}</div>
    ${body}</div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.clues.length}` });
