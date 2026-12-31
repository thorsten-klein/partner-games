import { html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { DREAMS, dream } from '../shared/dreams.js';
import { ownPicture } from '../shared/pack.js';
import { CARDS, HOURS, KINDS, LEVELS, act, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const pack = 'mysterium'; // the host can load own pictures
export const options = [
  { name: 'ghost', label: 'Who is the ghost?', choices: 'players' },
  { name: 'pictures', label: 'Pictures', choices: [['ours', 'Our dreams'], ['own', 'My own pictures']] },
  { name: 'level', label: 'Level', choices: LEVELS },
];
export const create = ({ options: { ghost, level, pictures }, players, packSize }) =>
  newGame({ ghost, players, own: pictures === 'own', pictures: pictures === 'own' ? packSize : DREAMS, extra: Number(level ?? 2) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => id === game.ghost || game.cases.some((c) => c.by === id);
export const tag = (game, id) => (id === game.ghost ? 'Ghost' : '');

// The next player is the ghost.
export function nextOptions(game, before, players) {
  const i = players.findIndex((p) => p.id === game.ghost);
  return { ...before, ghost: players[(i + 1) % players.length].id };
}
export const nextLabel = () => 'Next ghost';

export const rules = `
  <p>One player is the ghost. The ghost cannot talk, only send dream pictures. The others are seers and find out what happened.</p>
  <ol>
    <li>Each seer looks for an own case: first the person, then the place, then the item. A single seer has two cases.</li>
    <li>Each hour the ghost sends every seer one or more pictures. A color, a shape or a feeling can be the hint.</li>
    <li>Seers may talk about everything. Then each one picks a card.</li>
    <li>Right? Then look for the next part. Wrong? You keep the pictures and get more in the next hour.</li>
  </ol>
  <p>You have ${HOURS} hours to solve all cases. Then comes the last vision: the ghost picks the real case and sends three pictures to all. More than half of the seers must vote for it.</p>
  <p>The ghost can change the whole hand three times. Pictures and cards are our own.</p>`;

const face = (kind, i) => html`<span class="my-face"><i>${CARDS[kind][i][0]}</i>${CARDS[kind][i][1]}</span>`;

function render({ me, players, game }, local) {
  const { phase, cases } = game;
  const picture = game.own ? ownPicture : dream;
  const visions = (list) => html`<div class="visions">${list.map((n) => picture(n))}</div>`;
  const ghost = me === game.ghost;
  const title = (c, i) => html`${who(players, c.by)}${cases.filter((x) => x.by === c.by).length > 1 ? ` case ${i + 1}` : ''}`;
  const story = (c) => html`<div class="row">${KINDS.map((kind, k) => (c.answer[k] !== undefined && (ghost || phase === 'over' || k < c.step)
    ? html`<span class="${k < c.step ? 'found' : ''}">${face(k, c.answer[k])}</span>` : html`<span class="my-face open"><i>?</i>${kind}</span>`))}</div>`;
  const cards = (game.hand ?? []).filter((n) => (local.cards ?? []).includes(n));
  const toggled = (n) => (cards.includes(n) ? cards.filter((x) => x !== n) : [...cards, n]);
  const hand = (label) => html`<section class="sheet"><p class="center">${label}</p><div class="dreams">${game.hand.map((n) => html`
      <button class="dream-card ${cards.includes(n) ? 'chosen' : ''}" data-put="${json({ cards: toggled(n) })}">${picture(n)}</button>`)}</div>
    ${game.swaps > 0 && html`<button class="quiet" data-send='{"t":"swap"}'>New hand (${game.swaps} left)</button>`}</section>`;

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
    const row = ({ c, i }) => {
      const done = c.step > 2;
      const mine = c.by === me && !morning && !done;
      const pick = mine ? local[`g${i}`] ?? c.guess : c.guess;
      const state = done ? 'All found!' : morning ? (game.right.includes(i) ? 'Right!' : 'Wrong') : !c.given ? 'Waits for a picture' : c.guess === null ? `Looks for the ${KINDS[c.step]}` : 'Has a guess';
      return html`<section class="seat ${mine && c.given && c.guess === null ? 'turn' : ''}"><header>${title(c, i)}
          <small class="${morning && !done ? (game.right.includes(i) ? 'good' : 'bad') : ''}">${state}</small></header>
        ${(ghost || c.step > 0) && story(c)}
        ${c.visions.length > 0 && visions(c.visions)}
        ${!done && (!ghost || c.guess !== null) && (mine || c.guess !== null) && html`<div class="my-row">${game.rows[c.step].map((n) => html`<button class="${pick === n ? 'chosen' : ''}" ${mine && c.given ? '' : 'disabled'}
          data-send="${json({ t: 'guess', case: i, card: n })}">${face(c.step, n)}</button>`)}</div>`}
        ${ghost && !morning && !done && !c.given && html`<div class="cta"><button class="primary" ${cards.length ? '' : 'disabled'} data-put='{"cards":[]}'
          data-send="${json({ t: 'give', case: i, cards })}">${cards.length ? `Send ${cards.length} to ${nameOf(players, c.by)}` : 'Tap pictures below'}</button></div>`}</section>`;
    };
    const table = own.map(row);
    body = html`${morning && html`<div class="sheet center"><p class="result">${game.right.length ? `${game.right.length} right!` : 'Nobody was right.'}</p>
        <div class="cta"><button class="primary" data-send='{"t":"next"}'>${game.hour === HOURS ? 'Go on' : 'Next hour'}</button></div></div>`}
      ${ghost && !morning ? html`<div class="split"><div class="side-bar">${table}</div>${hand('Your pictures. Tap one or more.')}</div>`
      : html`<div class="my-cases">${table}${rest.map(row)}</div>`}`;
  }
  return html`<div class="felt wide-felt"><div class="stats">${stat('Hour', `${game.hour} of ${HOURS}`)}${stat('Solved', `${cases.filter((c) => c.step > 2).length} of ${cases.length}`)}</div>${body}</div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.hour}${g.phase}` });
