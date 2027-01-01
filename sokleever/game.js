import { dots, html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { LANGUAGES, WORDS, homeLanguage } from '../shared/words.js';
import { tr } from '../shared/lang.js';
import { el, modal } from '../shared/ui.js';
import { cellOf, checkWord, edgesOf, newGame, pairsOf } from './rules.js';

export { act, removePlayer, viewFor } from './rules.js';
export const options = [
  { name: 'size', label: 'Cards per clover', choices: [[4, '4'], [6, '6'], [8, '8, long']] },
  { name: 'extra', label: 'Extra cards (decoys)', choices: [[1, '1'], [0, 'None'], [2, '2'], [3, '3']] },
  { name: 'write', label: 'Write clues', choices: [['together', 'All at the same time'], ['turns', 'One after another']] },
  { name: 'lang', label: 'Words', choices: LANGUAGES, preset: homeLanguage },
];
export const create = ({ options: { size, extra, write, lang }, players }) =>
  newGame({ players, words: WORDS[lang], size: Number(size), extra: Number(extra), together: write !== 'turns' });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.owner && game.phase !== 'over' ? 'Clover' : '');
export const decided = (game, id) => (game.phase === 'write' && game.writers.includes(id) ? game.done.includes(id) : null);

export const notes = (game) => (game.phase === 'build' ? 'text' : null);
export const story = (game) => game.phase === 'show' && { id: game.owner, gained: game.gained, size: game.size, clues: game.clovers[game.owner]?.clues };

function perfectGain(gained) {
  return `Perfect! ${gained} points`;
}

function gainText(gained, size) {
  return `${gained} of ${size} cards right`;
}

export const tell = ({ id, gained, size, clues }, players) => html`<b>${nameOf(players, id)}</b> ${gained > size ? perfectGain(gained) : gainText(gained, size)}<div><small>${plain(Object.values(clues ?? {}).join(', '))}</small></div>`;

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

// The board is a clover. Each clue stands on its own leaf, together with its two words.
// All sizes are parts of the same drawing, so it fits at every width.
const WIDTH = 500;
function shapeOf(size) {
  const cols = size === 8 ? 3 : 2;
  const rows = size === 8 ? 3 : size / 2;
  const rim = size === 8 ? 62 : 68; // around the cards, for the clues
  const card = (WIDTH - 2 * rim) / cols;
  const row = size === 6 ? card * 0.84 : card;
  return { cols, rows, rim, card, row, high: 2 * rim + rows * row };
}

// One part of the drawing. It is turned around a point, and `far` is the way from there to its outer edge.
const piece = (file, x, y, turn, far, broad, long) => html`<image href="./sokleever/art/${file}.webp" transform="translate(${x} ${y}) rotate(${turn})" x="${-broad / 2}" y="${-far}" width="${broad}" height="${long}" preserveAspectRatio="none"/>`;

// The row and the column of the first card of an edge.
const startOf = (size, { places }) => [0, 1].map((k) => Math.min(...places.map((p) => cellOf(size, p)[k])));

function clover(size, edge) {
  const { rim, card, row, high } = shapeOf(size);
  const [r, c] = startOf(size, edge);
  if (size === 8) {
    // The middle is free, so all tips meet there. The leaves are spread evenly.
    const turn = edge.places[0] * 45 - 22.5;
    return piece('leaf', WIDTH / 2, high / 2, turn, 256, 212, 256);
  }
  const upright = edge.side % 2 === 0;
  const far = (upright ? high : WIDTH) / 2;
  const alone = size === 4 || upright; // the only leaf on its side
  const broad = alone ? WIDTH * 0.77 : row * 1.4;
  const x = upright ? rim + (c + 1) * card : WIDTH / 2;
  const y = upright ? high / 2 : rim + (r + 1) * row;
  return piece('leaf', x, y, edge.side * 90, far, broad, WIDTH / 2);
}

function flower(size) {
  const leaves = [...edgesOf(size)].sort((a, b) => (b.side % 2) - (a.side % 2)); // top and bottom lie above
  const { high } = shapeOf(size);
  return html`<svg class="flower" viewBox="0 0 ${WIDTH} ${high}" preserveAspectRatio="none" aria-hidden="true">
    <image href="./sokleever/art/stem.webp" x="4" y="${high - 124}" width="120" height="120" preserveAspectRatio="none"/>${leaves.map((edge) => clover(size, edge))}</svg>`;
}

// The board: the cards in a grid, the clues on the outside. Each card takes two parts of the grid in both directions.
function board(size, clues, cell) {
  const { cols, rows, rim, card, row, high } = shapeOf(size);
  // Where a clue starts, and how many parts of the grid it takes.
  const spot = (edge) => {
    const [r, c] = startOf(size, edge);
    if (edge.side % 2) return { y: r * 2 + 3, x: edge.side === 1 ? cols * 2 + 2 : 1, high: 2, wide: 1 };
    return { y: edge.side === 0 ? 1 : rows * 2 + 2, x: cols === 2 ? 2 : c * 2 + 3, high: 1, wide: cols === 2 ? 4 : 2 };
  };
  const placeOfCard = (i) => cellOf(size, i).map((n) => n * 2 + 2).join(' / ');
  return html`<div class="board-box"><div class="clover size-${size}" style="aspect-ratio: ${WIDTH} / ${high}; grid-template: minmax(0, ${rim}fr) repeat(${rows * 2}, minmax(0, ${row / 2}fr)) minmax(0, ${rim}fr) / minmax(0, ${rim}fr) repeat(${cols * 2}, minmax(0, ${card / 2}fr)) minmax(0, ${rim}fr)">${flower(size)}
    ${edgesOf(size).map((edge, i) => {
      const at = spot(edge);
      return html`<span class="leaf ${SIDES[edge.side]} ${clues?.[i]?.length > 10 ? 'long' : ''}" style="grid-area: ${at.y} / ${at.x} / span ${at.high} / span ${at.wide}"><b>${clues?.[i] ?? i + 1}</b></span>`;
    })}
    ${Array.from({ length: size }, (_, i) => html`<div class="spot" style="grid-area: ${placeOfCard(i)} / span 2 / span 2">${cell(i)}</div>`)}
  </div></div>`;
}

function praiseFor(game, best) {
  if (game.score >= best * 0.85) return 'Amazing! You think alike.';
  if (game.score >= best * 0.6) return 'Very good!';
  return 'A nice start. Try again!';
}

function placeAction(active, locked, held, i, picked, card) {
  if (!active || locked) return null;
  if (held) return html`data-send="${json({ t: 'put', card: held.id, place: i })}" data-set="${json({ card: null, place: null })}"`; // nothing is selected afterwards
  if (picked !== null && picked !== i) return html`data-send="${json({ t: 'swap', place: picked, with: i })}" data-set="${json({ place: null })}"`;
  if (card) return html`data-set="${json({ place: i })}"`;
  return null;
}

function placeContent(card, held) {
  if (card) return cardFace(card.words);
  if (held) return 'Here';
  return '';
}

function trayCard(card, held, active) {
  return html`<button data-note="k${card.id}" class="kcard ${held?.id === card.id ? 'chosen' : ''}" ${active ? '' : 'disabled'}
            data-set="${json({ card: card.id, place: null })}" aria-label="${plain(card.words.join(', '))}">${cardFace(card.words)}</button>`;
}

function checkLabel(full, held) {
  if (full) return 'Check';
  if (held) return 'Tap a place';
  return 'Tap a card to move it';
}

function checkButton(full, active, held) {
  return html`<button class="primary" data-send="${json({ t: 'check' })}" ${full && active ? '' : 'disabled'}>${checkLabel(full, held)}</button>`;
}

const PICK_HINT = html`<p class="hint center pick-hint">Tap another place to move the card, or tap the card again to let it go.</p>`;

function pickedButtons(place) {
  return html`<button data-send="${json({ t: 'back', place })}" data-set="${json({ place: null })}">Take out</button>
            <button class="primary" data-send="${json({ t: 'turn', place })}">Turn :turn:</button>`;
}

function sidePanel({ phase, game, size, loose, owner, held, active, picked, full }) {
  if (phase === 'show') return html`<div class="sheet center">
        <p class="result ${game.gained >= size ? 'good' : ''}">${game.gained > size ? `Perfect! ${game.gained} points` : `${game.gained} of ${size} cards right`}</p>
        ${game.gained < size && html`<details><summary>Show the solution</summary>${board(size, game.clues, loose(game.solution))}</details>`}
        <div class="cta"><button class="primary" data-send="${json({ t: 'next' })}">${game.left ? 'Next clover' : 'See the result'}</button></div></div>`;
  if (owner) return html`<div class="sheet center"><p class="result">Your clover</p><p>Watch and stay quiet.</p>
          <details><summary>Show my cards</summary>${board(size, game.clues, loose(game.solution))}</details></div>`;
  return html`<div class="tray">${game.loose.map((card) => trayCard(card, held, active))}</div>
          <div class="cta tray-buttons">${picked === null ? checkButton(full, active, held) : pickedButtons(picked)}</div>
          ${picked !== null && PICK_HINT}`;
}

function scoreRow(players, id, n) {
  return html`<p>${who(players, id)} ${n}</p>`;
}

function writerStat(players, id) {
  return html`<span class="stat">${who(players, id)}</span>`;
}

function clueButton(pair, i, word) {
  const shown = word ? html`<strong>${plain(word)}</strong>` : html`<span class="todo">Write a word</span>`;
  return html`<button data-clue="${i}" class="${word ? 'chosen' : 'empty'}"><b>${i + 1}</b><span>${pair[0]} + ${pair[1]}</span>${shown}</button>`;
}

// One button for each pair. The word is typed in a window, so the keyboard does not move the table.
function clueList(cards, drafts) {
  const pairs = pairsOf(cards);
  const ready = pairs.every((_, i) => drafts[i]);
  const action = { t: 'clues', ...Object.fromEntries(pairs.map((_, i) => [`clue${i}`, drafts[i]])) };
  return html`<div class="sheet clue-list"><p>One word for each pair:</p>
          ${pairs.map((pair, i) => clueButton(pair, i, drafts[i]))}
          <div class="cta"><button class="primary" ${ready ? '' : 'disabled'} data-send="${json(action)}">Done</button></div></div>`;
}

const closeWords = () => document.querySelector('dialog.word-modal')?.close();

// The window for the words. After one word it goes on to the next empty pair, and the keyboard stays open.
function askWords(cards, drafts, first, changed) {
  const pairs = pairsOf(cards);
  let now = first;
  const pair = el('p', { className: 'word-pair' });
  const input = el('input', { maxLength: 24, autocomplete: 'off', autocapitalize: 'words', placeholder: tr('One word') });
  const problem = el('p', { id: 'word-problem', className: 'bad' });
  const button = el('button', { className: 'primary' });
  const form = el('form', { id: 'word-form', className: 'send' }, input, button);
  const nextEmpty = () => pairs.findIndex((_, i) => i !== now && !drafts[i]);
  const show = () => {
    const last = nextEmpty() < 0;
    pair.innerHTML = html`<b>${now + 1}</b> ${pairs[now][0]} + ${pairs[now][1]}`.text;
    input.value = drafts[now] ?? '';
    input.enterKeyHint = last ? 'done' : 'next';
    input.setAttribute('aria-label', `${pairs[now][0]} + ${pairs[now][1]}`);
    button.textContent = tr(last ? 'Done' : 'Next');
    problem.textContent = '';
    input.focus();
  };
  input.addEventListener('input', () => { problem.textContent = ''; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const word = input.value.trim();
    const wrong = word ? checkWord(cards, word) : 'Write a clue on every leaf.';
    if (wrong) {
      problem.textContent = tr(wrong);
      input.focus();
      return;
    }
    drafts[now] = word;
    changed();
    const next = nextEmpty();
    if (next < 0) { closeWords(); return; }
    now = next;
    show();
  });
  void modal({ title: tr('Your clue'), body: el('div', {}, pair, form, problem), actions: [], className: 'word-modal' });
  show();
}

function cardNote(card) {
  return html`data-note="k${card.id}"`;
}

function freePlace(i) {
  return `Free place ${i + 1}`;
}

function ownerText(players, game) {
  return html`Clover of ${who(players, game.owner)}`;
}

const looseCard = (cards) => (i) => html`<span class="kcard">${cardFace(cards[i])}</span>`;

function overBody({ players, game }) {
  const best = Object.keys(game.scores).length * (game.size + 2);
  return html`<div class="sheet center"><p class="result">${game.score} of ${best} points</p>
      <p>${praiseFor(game, best)}</p>
      ${Object.entries(game.scores).map(([id, n]) => scoreRow(players, id, n))}</div>`;
}

function writeBody({ players, game }, local) {
  const waiting = html`<div class="row center">${game.writers.map((id) =>
    writerStat(players, id))}</div>`;
  if (!game.mine) return html`<div class="sheet center"><p class="result">${game.writers.map((id) => nameOf(players, id)).join(', ')} writes clues</p><p>Then you solve the clover.</p></div>${waiting}`;
  const { cards, clues } = game.mine;
  return html`<div class="split">${board(game.size, clues, looseCard(cards))}
        <div>${clues ? html`<div class="sheet center"><p>Sent. Wait for the others.</p></div>`
    : clueList(cards, local.drafts)}</div></div>${waiting}`;
}

// One place of the clover, with or without a card.
function cloverPlace(game, i, { active, held, picked }) {
  const card = game.places[i];
  const locked = game.locked.includes(i);
  const action = placeAction(active, locked, held, i, picked, card);
  const isTarget = (held || picked !== null) && !locked && picked !== i;
  const look = [card ? '' : 'empty', locked ? 'locked' : '', picked === i ? 'chosen' : '', isTarget ? 'target' : ''].join(' ');
  return html`<button ${card && cardNote(card)} class="kcard ${look}"
        ${action ? '' : 'disabled'} ${action} aria-label="${card ? plain(card.words.join(', ')) : freePlace(i)}">${placeContent(card, held)}</button>`;
}

function buildBody({ me, players, game }, local) {
  const { phase, size } = game;
  const owner = me === game.owner;
  const active = phase === 'build' && !owner && game.players.includes(me);
  const held = game.loose.find((c) => c.id === local.card);
  const picked = !held && game.places[local.place] && !game.locked.includes(local.place) ? local.place : null;
  const full = game.places.every(Boolean);
  const side = sidePanel({ phase, game, size, loose: looseCard, owner, held, active, picked, full });
  return html`<p class="center">${owner ? 'The others solve your clover.' : ownerText(players, game)}${phase === 'build' && game.tries === 1 ? ' Last try!' : ''}</p>
      <div class="split">${board(size, game.clues, (i) => cloverPlace(game, i, { active, held, picked }))}<div class="side-bar">${side}</div></div>`;
}

const BODIES = { over: overBody, write: writeBody };

function render(view, local) {
  const { game } = view;
  const { phase } = game;
  const body = (BODIES[phase] ?? buildBody)(view, local);
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Points', game.score)}${phase === 'build' && dots('Tries', 2 - game.tries, 2, 'var(--sun)')}${phase !== 'over' && stat('Clovers left', game.left)}
      ${phase !== 'over' && steps(['Write clues', 'Put the cards back', 'Points'], { write: 0, build: 1 }[phase] ?? 2)}</div>${body}</div>`;
}

export function mount(root, { send }) {
  let view = null;
  let drafts = []; // the words that are not sent yet
  let key = ''; // of the own cards
  const screen = mountScreen(root, { send, render: (next, local) => render(next, { ...local, drafts }), keyOf: (g) => `${g.phase}${g.owner}${g.tries}${g.writers}` });
  const open = (e) => {
    const button = e.target.closest('[data-clue]');
    if (button) askWords(view.game.mine.cards, drafts, Number(button.dataset.clue), () => screen.update(view));
  };
  root.addEventListener('click', open);
  return {
    ...screen,
    update(next) {
      view = next;
      const { mine } = next.game;
      const cards = mine && !mine.clues ? json(mine.cards) : '';
      if (cards !== key) { key = cards; drafts = []; closeWords(); }
      screen.update(next);
    },
    unmount() { closeWords(); root.removeEventListener('click', open); screen.unmount(); },
  };
}
