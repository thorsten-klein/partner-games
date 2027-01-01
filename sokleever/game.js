import { dots, html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { WORDS, WORD_LISTS, homeLanguage } from '../shared/words.js';
import { act, edgesOf, newGame, pairsOf, removePlayer, viewFor } from './rules.js';

export { act, removePlayer, viewFor };
export const options = [
  { name: 'size', label: 'Cards per clover', choices: [[4, '4'], [6, '6'], [8, '8, long']] },
  { name: 'extra', label: 'Extra cards (decoys)', choices: [[1, '1'], [0, 'None'], [2, '2'], [3, '3']] },
  { name: 'write', label: 'Write clues', choices: [['together', 'All at the same time'], ['turns', 'One after another']] },
  { name: 'lang', label: 'Words', choices: WORD_LISTS, preset: () => (homeLanguage() === 'de' ? 'big' : 'en') },
];
export const create = ({ options: { size, extra, write, lang }, players }) =>
  newGame({ players, words: WORDS[lang], size: Number(size), extra: Number(extra), together: write !== 'turns' });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.owner && game.phase !== 'over' ? 'Clover' : '');
export const decided = (game, id) => (game.phase === 'write' && game.writers.includes(id) ? game.done.includes(id) : null);

export const notes = (game) => (game.phase === 'build' ? 'text' : null);
export const story = (game) => game.phase === 'show' && { id: game.owner, gained: game.gained, size: game.size, clues: game.clovers[game.owner]?.clues };
export const tell = ({ id, gained, size, clues }, players) => html`<b>${nameOf(players, id)}</b> ${gained > size ? `Perfect! ${gained} points` : `${gained} of ${size} cards right`}<div><small>${plain(Object.values(clues ?? {}).join(', '))}</small></div>`;

export { extras } from './extras.js';
export const risky = ['clues', 'check']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'build' && id !== game.owner;

export const rules = `
  <p>Write clues for word pairs. Then your team rebuilds your clover from the clues.</p>
  <ol>
    <li>Your clover has cards with four words each. On each outer edge two words meet.</li>
    <li>Write one word for each pair. It should fit both words. Words from your cards are not allowed.</li>
    <li>Then the cards are mixed and turned, and extra cards are added. The others see only your clues.</li>
    <li>They put the cards back together. You stay quiet!</li>
    <li>If cards are wrong, they are taken away and the team has one more try.</li>
  </ol>
  <p>Each right card is one point. All right at the first try gives two extra points.</p>
  <p>All write at the same time, or one after another. The clovers are always solved one at a time.</p>`;

const SIDES = ['top', 'right', 'bottom', 'left'];
const cardFace = (words) => words.map((word, i) =>
  html`<span class="kw ${SIDES[i]} ${word.length > 11 ? 'long' : ''}">${plain(word)}</span>`);

// The board: cards in two columns, clues on the outside.
function board(size, clues, cell) {
  const rows = size / 2;
  const spot = ({ places, side }) => {
    if (side === 0) return 'grid-area: 1 / 2 / 2 / 4';
    if (side === 2) return `grid-area: ${rows * 2 + 2} / 2 / ${rows * 2 + 3} / 4`;
    const row = Math.floor(Math.min(...places) / 2);
    return `grid-area: ${row * 2 + 3} / ${side === 1 ? 4 : 1} / ${row * 2 + 5} / ${side === 1 ? 5 : 2}`;
  };
  return html`<div class="board-box"><div class="clover size-${size}" style="--rows:${rows * 2}">
    ${edgesOf(size).map((edge, i) => html`<span class="leaf ${SIDES[edge.side]}" style="${spot(edge)}"><b>${clues?.[i] ?? i + 1}</b></span>`)}
    ${Array.from({ length: size }, (_, i) => html`<div class="spot" style="grid-area: ${Math.floor(i / 2) * 2 + 2} / ${(i % 2) + 2} / span 2 / auto">${cell(i)}</div>`)}
  </div></div>`;
}

function render({ me, players, game }, local) {
  const { phase, size } = game;
  const loose = (cards) => (i) => html`<span class="kcard">${cardFace(cards[i])}</span>`;
  let body;
  if (phase === 'over') {
    const best = Object.keys(game.scores).length * (size + 2);
    body = html`<div class="sheet center"><p class="result">${game.score} of ${best} points</p>
      <p>${game.score >= best * 0.85 ? 'Amazing! You think alike.' : game.score >= best * 0.6 ? 'Very good!' : 'A nice start. Try again!'}</p>
      ${Object.entries(game.scores).map(([id, n]) => html`<p>${who(players, id)} ${n}</p>`)}</div>`;
  } else if (phase === 'write') {
    const waiting = html`<div class="row center">${game.writers.map((id) =>
      html`<span class="stat">${who(players, id)}</span>`)}</div>`;
    if (!game.mine) {
      body = html`<div class="sheet center"><p class="result">${game.writers.map((id) => nameOf(players, id)).join(', ')} writes clues</p><p>Then you solve the clover.</p></div>${waiting}`;
    } else {
      const { cards, clues } = game.mine;
      body = html`<div class="split">${board(size, clues, loose(cards))}
        <div>${clues ? html`<div class="sheet center"><p>Sent. Wait for the others.</p></div>`
        : html`<form class="sheet clue-form" data-form="clues"><p>One word for each pair:</p>
          ${pairsOf(cards).map((pair, i) => html`<label><b>${i + 1}</b><span>${pair[0]} + ${pair[1]}</span>
            <input id="kclue-${i}" name="clue${i}" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="next"></label>`)}
          <div class="cta"><button class="primary">Done</button></div></form>`}</div></div>${waiting}`;
    }
  } else {
    const owner = me === game.owner;
    const active = phase === 'build' && !owner && game.players.includes(me);
    const held = game.loose.find((c) => c.id === local.card);
    const picked = !held && game.places[local.place] && !game.locked.includes(local.place) ? local.place : null;
    const cell = (i) => {
      const card = game.places[i];
      const locked = game.locked.includes(i);
      const action = !active || locked ? '' : held
        ? html`data-send="${json({ t: 'put', card: held.id, place: i })}" data-set="${json({ card: null, place: i })}"`
        : picked !== null && picked !== i ? html`data-send="${json({ t: 'swap', place: picked, with: i })}" data-set="${json({ place: null })}"`
          : card ? html`data-set="${json({ place: i })}"` : '';
      return html`<button ${card && html`data-note="k${card.id}"`} class="kcard ${card ? '' : 'empty'} ${locked ? 'locked' : ''} ${picked === i ? 'chosen' : ''} ${held && !locked ? 'target' : ''}"
        ${action === '' ? 'disabled' : ''} ${action} aria-label="${card ? plain(card.words.join(', ')) : `Free place ${i + 1}`}">${card ? cardFace(card.words) : held ? 'Here' : ''}</button>`;
    };
    const full = game.places.every(Boolean);
    const side = phase === 'show' ? html`<div class="sheet center">
        <p class="result ${game.gained >= size ? 'good' : ''}">${game.gained > size ? `Perfect! ${game.gained} points` : `${game.gained} of ${size} cards right`}</p>
        ${game.gained < size && html`<details><summary>Show the solution</summary>${board(size, game.clues, loose(game.solution))}</details>`}
        <div class="cta"><button class="primary" data-send="${json({ t: 'next' })}">${game.left ? 'Next clover' : 'See the result'}</button></div></div>`
      : owner ? html`<div class="sheet center"><p class="result">Your clover</p><p>Watch and stay quiet.</p>
          <details><summary>Show my cards</summary>${board(size, game.clues, loose(game.solution))}</details></div>`
        : html`<div class="tray">${game.loose.map((card) => html`<button data-note="k${card.id}" class="kcard ${held?.id === card.id ? 'chosen' : ''}" ${active ? '' : 'disabled'}
            data-set="${json({ card: card.id, place: null })}" aria-label="${plain(card.words.join(', '))}">${cardFace(card.words)}</button>`)}</div>
          <div class="cta tray-buttons">${picked !== null ? html`
            <button data-send="${json({ t: 'back', place: picked })}" data-set="${json({ place: null })}">Take out</button>
            <button class="primary" data-send="${json({ t: 'turn', place: picked })}">Turn :turn:</button>`
          : html`<button class="primary" data-send="${json({ t: 'check' })}" ${full && active ? '' : 'disabled'}>${full ? 'Check' : held ? 'Tap a place' : 'Tap a card to move it'}</button>`}</div>`;
    body = html`<p class="center">${owner ? 'The others solve your clover.' : html`Clover of ${who(players, game.owner)}`}${phase === 'build' && game.tries === 1 ? ' Last try!' : ''}</p>
      <div class="split">${board(size, game.clues, cell)}<div class="side-bar">${side}</div></div>`;
  }
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Points', game.score)}${phase === 'build' && dots('Tries', 2 - game.tries, 2, 'var(--sun)')}${phase !== 'over' && stat('Clovers left', game.left)}
      ${phase !== 'over' && steps(['Write clues', 'Put the cards back', 'Points'], { write: 0, build: 1 }[phase] ?? 2)}</div>${body}</div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.owner}${g.tries}${g.writers}` });
