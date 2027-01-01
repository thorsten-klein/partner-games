import { html, json, mountScreen, nameOf, stat, steps, who } from '../shared/screen.js';
import { choices, lookOf } from './themes/index.js';
import { details } from '../shared/viewer.js';
import { el, modal } from '../shared/ui.js';
import { HOURS, KINDS, LEVELS, newGame, wrongOf } from './rules.js';

export { act, viewFor } from './rules.js';
export const pack = 'mysterium'; // own pictures, only for older saved games
export const options = [
  { name: 'ghost', label: 'Who is the ghost?', choices: 'players' },
  ...(choices.length > 1 ? [{ name: 'pictures', label: 'Pictures', choices }] : []),
  { name: 'level', label: 'Level', choices: LEVELS },
];
export const create = ({ options: { ghost, level, pictures = choices[0][0] }, players, packSize }) => {
  const { sizes, visions } = lookOf({ theme: pictures });
  return newGame({ ghost, players, own: pictures === 'own', theme: pictures, sizes, pictures: pictures === 'own' ? packSize : visions, extra: Number(level ?? 2) });
};
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => id === game.ghost || game.cases.some((c) => c.by === id);
export const tag = (game, id) => (id === game.ghost ? 'Ghost' : '');

export const notes = (game) => (isOver(game) ? null : 'text');
export const story = (game) => game.phase === 'morning' && { id: game.hour, right: game.cases.map((c, i) => ({ by: c.by, ok: game.right.includes(i), done: c.step > 2 })) };
export const tell = ({ id, right }, players) => html`<small>${`Hour ${id}`}</small>${right.map((c, i) => html`<div class="${c.ok ? 'good' : c.done ? '' : 'bad'}">${nameOf(players, c.by)}${right.filter((x) => x.by === c.by).length > 1 ? ` case ${i + 1}` : ''}: ${c.ok ? 'Right!' : c.done ? 'All found!' : 'Wrong'}</div>`)}`;

// The next player is the ghost.
export function nextOptions(game, before, players) {
  const i = players.findIndex((p) => p.id === game.ghost);
  return { ...before, ghost: players[(i + 1) % players.length].id };
}
export const nextLabel = () => 'Next ghost';

export { extras } from './extras.js';
export const risky = ['give', 'guess', 'vote', 'final']; // moves that cannot be changed later
export const waits = (game, id) => (game.phase === 'night' && game.cases.some((c) => c.step < 3 && (c.given ? c.by === id && c.guess === null : id === game.ghost))) || (game.phase === 'final' && id === game.ghost) || (game.phase === 'vote' && id !== game.ghost && plays(game, id) && game.votes[id] === undefined);

export const rules = `
  <p>One player is the ghost. The ghost cannot talk, only send dream pictures. The others are seers and find out what happened.</p>
  <ol>
    <li>Each seer looks for an own case: first the person, then the place, then the item. A single seer has two cases.</li>
    <li>Each hour the ghost sends every seer one or more pictures. A color, a shape or a feeling can be the hint.</li>
    <li>Seers may talk about everything. Then each one picks a card.</li>
    <li>Right? Then look for the next part. Wrong? The card is crossed out. You keep the pictures and get more in the next hour.</li>
  </ol>
  <p>You have ${HOURS} hours to solve all cases. Then comes the last vision: the ghost picks the real case and sends three pictures to all. More than half of the seers must vote for it.</p>
  <p>The ghost can change the whole hand three times. Pictures and cards are our own. The painted ones are made with AI.</p>`;

function render({ me, players, game }, local) {
  const { phase, cases } = game;
  const { picture, face } = lookOf(game);
  const visions = (list, i = '') => html`<div class="visions" data-case="${i}">${list.map((n) => html`<span class="vision" data-note="v${n}">${picture(n)}</span>`)}</div>`;
  const ghost = me === game.ghost;
  const title = (c, i) => html`${who(players, c.by)}${cases.filter((x) => x.by === c.by).length > 1 ? html`<span class="case">${` case ${i + 1}`}</span>` : ''}`;
  const story = (c) => html`<div class="row story">${KINDS.map((kind, k) => html`<div class="part ${k === c.step && phase !== 'over' ? 'now' : ''}"><small>${kind}</small>${(c.answer[k] !== undefined && (ghost || phase === 'over' || k < c.step)
    ? html`<span data-note="c${k}-${c.answer[k]}" class="${k < c.step ? 'found' : ''}">${face(k, c.answer[k])}</span>` : html`<span class="my-face open"><i>?</i></span>`)}</div>`)}</div>`;
  const cards = (game.hand ?? []).filter((n) => (local.cards ?? []).includes(n));
  const toggled = (n) => (cards.includes(n) ? cards.filter((x) => x !== n) : [...cards, n]);
  const hand = (label) => html`<section class="sheet hand-strip"><p class="center">${label}</p><div class="dreams">${game.hand.map((n) => html`
      <button data-note="v${n}" class="dream-card ${cards.includes(n) ? 'chosen' : ''}" data-put="${json({ cards: toggled(n) })}">${picture(n)}</button>`)}</div>
    <div class="row center">${details('.hand-strip .dreams')}${game.swaps > 0 && html`<button class="quiet" data-send='{"t":"swap"}'>New hand (${game.swaps} left)</button>`}</div></section>`;

  let body;
  if (phase === 'over') {
    body = html`<div class="sheet center"><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'The ghost can rest. You win!' : 'The ghost must stay.'}</p>
        <p>${game.reason === 'time' ? 'The night is over, but not all cases are solved.' : game.reason === 'vote' ? 'Too few of you found the real case.' : 'You read the visions well.'}</p></div>
      ${game.culprit && html`<div class="sheet">${visions(game.culprit.visions)}</div>`}
      ${cases.map((c, i) => html`<section class="seat ${game.culprit?.case === i ? 'turn' : ''}"><header>${title(c, i)}${game.culprit?.case === i ? ' · the real case' : ''}</header>${story(c)}
        ${Object.entries(game.votes).filter(([, v]) => v === i).map(([id]) => html`<small>${nameOf(players, id)} voted here. </small>`)}</section>`)}`;
  } else if (phase === 'final' || phase === 'vote') {
    const voted = game.votes[me] !== undefined;
    body = html`<div class="sheet center"><p class="result">The last vision</p><p>${phase === 'final'
      ? (ghost ? 'Choose the real case. Tap three pictures for it. Then tap “This one”.' : 'The ghost chooses the real case.')
      : ghost ? 'Shh. The seers vote.' : voted ? 'You voted. Wait for the others.' : 'Which case do these pictures show? You may talk.'}</p>
      ${game.culprit && visions(game.culprit.visions)}</div>
      ${phase === 'final' && ghost && hand(`${cards.length} of 3 pictures`)}
      ${cases.map((c, i) => html`<section class="seat"><header>${title(c, i)}
        ${phase === 'final' && ghost && html`<button class="mini primary" ${cards.length === 3 ? '' : 'disabled'} data-send="${json({ t: 'final', case: i, cards })}">This one</button>`}
        ${phase === 'vote' && !ghost && !voted && html`<button class="mini primary" data-send="${json({ t: 'vote', case: i })}">Vote</button>`}</header>${story(c)}</section>`)}`;
  } else {
    const morning = phase === 'morning';
    const own = cases.map((c, i) => ({ c, i })).filter(({ c }) => ghost || c.by === me);
    const rest = ghost ? [] : cases.map((c, i) => ({ c, i })).filter(({ c }) => c.by !== me);
    // One card that the seer can pick. The ghost sees which one is right.
    const choice = (c, i, n, pick, open) => {
      const wrong = wrongOf(c).includes(n);
      const classes = [pick === n && 'chosen', wrong && 'crossed', ghost && c.answer[c.step] === n && 'answer-card'].filter(Boolean);
      return html`<button data-note="c${c.step}-${n}" class="${classes.join(' ')}" ${open && !wrong ? '' : 'disabled'}
        data-set="${json({ [`g${i}`]: n })}">${face(c.step, n)}</button>`;
    };
    const row = ({ c, i }) => {
      const done = c.step > 2;
      const mine = c.by === me && !morning && !done;
      const pick = mine ? local[`g${i}`] ?? c.guess : c.guess;
      const state = done ? 'All found!' : morning ? (game.right.includes(i) ? 'Right!' : 'Wrong') : !c.given ? 'Waits for a picture' : c.guess === null ? `Looks for the ${KINDS[c.step]}` : 'Has a guess';
      return html`<section class="seat ${mine && c.given && c.guess === null ? 'turn' : ''}"><header>${title(c, i)}
          <small class="${morning && !done ? (game.right.includes(i) ? 'good' : 'bad') : ''}">${state}</small></header>
        ${(ghost || c.step > 0) && story(c)}
        ${c.visions.length > 0 && visions(c.visions, i)}
        ${mine && c.visions.length > 0 && html`<div class="row center">${details(`.visions[data-case="${i}"]`)}</div>`}
        ${!done && (mine || ghost || c.guess !== null) && html`<div class="my-row ${ghost ? 'for-ghost' : ''}" data-case="${i}">${game.rows[c.step].map((n) => choice(c, i, n, pick, mine && c.given))}</div>${mine && html`<div class="row center">${game.theme && game.theme !== 'drawn' && details(`.my-row[data-case="${i}"]`)}
          ${c.given && html`<button class="primary" ${pick === null || pick === c.guess ? 'disabled' : ''} data-send="${json({ t: 'guess', case: i, card: pick })}">Take this card</button>`}</div>`}`}
        ${ghost && !morning && !done && !c.given && html`<div class="cta"><button class="primary" ${cards.length ? '' : 'disabled'} data-put='{"cards":[]}'
          data-send="${json({ t: 'give', case: i, cards })}">${cards.length ? `Send ${cards.length} to ${nameOf(players, c.by)}` : 'Tap pictures below'}</button></div>`}</section>`;
    };
    const table = html`${ghost && !morning && html`<p class="hint">You see all cards that the seers can pick. The green one is right.</p>`}${own.map(row)}`;
    body = html`${morning && html`<div class="sheet center"><p class="result">${game.right.length ? `${game.right.length} right!` : 'Nobody was right.'}</p>
        <div class="cta"><button class="primary" data-send='{"t":"next"}'>${game.hour === HOURS ? 'Go on' : 'Next hour'}</button></div></div>`}
      ${ghost && !morning ? html`<div class="split"><div class="side-bar">${table}</div>${hand('Your pictures. Tap one or more.')}</div>`
      : html`<div class="my-cases">${table}${rest.map(row)}</div>`}`;
  }
  return html`<div class="felt wide-felt"><div class="stats">${stat('Hour', `${game.hour} of ${HOURS}`)}<span class="hours" aria-hidden="true">${Array.from({ length: HOURS }, (_, i) => html`<i class="${i + 1 < game.hour ? 'past' : i + 1 === game.hour ? 'now' : ''}"></i>`)}</span>${stat('Solved', `${cases.filter((c) => c.step > 2).length} of ${cases.length}`)}
    ${!['over', 'final', 'vote'].includes(phase) && steps(['The ghost sends pictures', 'Guess', 'Result'], phase === 'morning' ? 2 : cases.some((c) => c.step < 3 && !c.given) ? 0 : 1)}</div>${body}</div>`;
}

// What a window says to a seer about the own card: the person, the place or the item.
const FOUND = ['You found the person.', 'You found the place.', 'You found the item.'];
const MISSED = ['This is not the person.', 'This is not the place.', 'This is not the item.'];

// The result of the night for this player. The ghost sees all cases.
function resultOf({ me, players, game }) {
  const { face } = lookOf(game);
  const ghost = me === game.ghost;
  const list = game.cases.map((c, i) => ({ c, right: game.right.includes(i) })).filter(({ c }) => c.step < 3 && (ghost || c.by === me));
  const body = el('div', { className: 'night-cards' });
  body.innerHTML = html`${list.map(({ c, right }) => {
    const mine = right ? FOUND[c.step] : MISSED[c.step];
    return html`<section><div class="my-row"><span class="${right ? 'answer-card' : 'crossed'}">${face(c.step, c.guess)}</span></div>
      <p class="result ${right ? 'good' : 'bad'}">${right ? 'Right!' : 'Wrong'}</p><p>${ghost ? nameOf(players, c.by) : mine}</p></section>`;
  })}`.text;
  return { body, size: list.length };
}

export function mount(root, { send }) {
  const screen = mountScreen(root, { send, render, keyOf: (g) => `${g.hour}${g.phase}` });
  let shown = 0; // the hour of the last result window
  const close = () => document.querySelector('dialog.night-result')?.close();
  async function showResult(view) {
    shown = view.game.hour;
    const { body, size } = resultOf(view);
    if (!size) return;
    const label = view.game.hour === HOURS ? 'Go on' : 'Next hour';
    if (await modal({ title: 'Result', body, actions: [{ label, value: true, primary: true }], className: 'night-result' })) send({ t: 'next' });
  }
  return {
    ...screen,
    update(view) {
      screen.update(view);
      if (view.game.phase !== 'morning') close(); // somebody else went on
      else if (shown !== view.game.hour) void showResult(view);
    },
    unmount() {
      close();
      screen.unmount();
    },
  };
}
