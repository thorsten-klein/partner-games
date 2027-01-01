import { holder } from '../shared/roles.js';
import { html, json, mountScreen, nameOf, stat, steps, who } from '../shared/screen.js';
import { choices, lookOf } from './themes/index.js';
import { details } from '../shared/viewer.js';
import { el, modal } from '../shared/ui.js';
import { HOURS, KINDS, LEVELS, newGame, wrongOf } from './rules.js';

export { act, viewFor } from './rules.js';
export const pack = 'mysterium'; // own pictures, only for older saved games
export const options = [
  ...(choices.length > 1 ? [{ name: 'pictures', label: 'Pictures', choices }] : []),
  { name: 'level', label: 'Level', choices: LEVELS },
];
export const roles = (options, count) => [
  { id: 'ghost', name: 'Ghost', text: 'Knows the truth and sends dreams. Never talks.', picture: './mysterium/art/role-ghost.webp', max: 1, min: 1 },
  { id: 'seer', name: 'Seer', text: 'Gets dreams and finds the person, the place and the item.', picture: './mysterium/art/role-seer.webp', max: count - 1 },
];
export const create = ({ options: { roles: picks, level, pictures = choices[0][0] }, players, packSize }) => {
  const { sizes, visions } = lookOf({ theme: pictures });
  return newGame({ ghost: holder(picks, 'ghost'), players, own: pictures === 'own', theme: pictures, sizes, pictures: pictures === 'own' ? packSize : visions, extra: Number(level ?? 2) });
};
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => id === game.ghost || game.cases.some((c) => c.by === id);
export const tag = (game, id) => (id === game.ghost ? 'Ghost' : '');

export const notes = (game) => (isOver(game) ? null : 'text');
export const story = (game) => game.phase === 'morning' && { id: game.hour, right: game.cases.map((c, i) => ({ by: c.by, ok: game.right.includes(i), done: c.step > 2 })) };

function caseClass(c) {
  if (c.ok) return 'good';
  if (c.done) return '';
  return 'bad';
}

function caseResult(c) {
  if (c.ok) return 'Right!';
  if (c.done) return 'All found!';
  return 'Wrong';
}

function caseSuffix(i) {
  return ` case ${i + 1}`;
}

function hourName(id) {
  return `Hour ${id}`;
}

function caseSheet(c, players, right, i) {
  return html`<div class="${caseClass(c)}">${nameOf(players, c.by)}${right.filter((x) => x.by === c.by).length > 1 ? caseSuffix(i) : ''}: ${caseResult(c)}</div>`;
}

export const tell = ({ id, right }, players) => html`<small>${hourName(id)}</small>${right.map((c, i) => caseSheet(c, players, right, i))}`;

// The next player is the ghost.
export function nextOptions(game, before, players) {
  const i = players.findIndex((p) => p.id === game.ghost);
  return { ...before, roles: { [players[(i + 1) % players.length].id]: 'ghost' } };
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

function answerCard(c, k, ghost, phase, face) {
  if (c.answer[k] !== undefined && (ghost || phase === 'over' || k < c.step)) return html`<span data-note="c${k}-${c.answer[k]}" class="${k < c.step ? 'found' : ''}">${face(k, c.answer[k])}</span>`;
  return html`<span class="my-face open"><i>?</i></span>`;
}

function endingText(game) {
  if (game.reason === 'time') return 'The night is over, but not all cases are solved.';
  if (game.reason === 'vote') return 'Too few of you found the real case.';
  return 'You read the visions well.';
}

function finalHelp(phase, ghost, voted) {
  if (phase === 'final') {
    if (ghost) return 'Choose the real case. Tap three pictures for it. Then tap “This one”.';
    return 'The ghost chooses the real case.';
  }
  if (ghost) return 'Shh. The seers vote.';
  if (voted) return 'You voted. Wait for the others.';
  return 'Which case do these pictures show? You may talk.';
}

function stateOfCase(done, morning, game, i, c) {
  if (done) return 'All found!';
  if (morning) {
    if (game.right.includes(i)) return 'Right!';
    return 'Wrong';
  }
  if (!c.given) return 'Waits for a picture';
  if (c.guess === null) return `Looks for the ${KINDS[c.step]}`;
  return 'Has a guess';
}

function morningClass(morning, done, game, i) {
  if (morning && !done) {
    if (game.right.includes(i)) return 'good';
    return 'bad';
  }
  return '';
}

function hourClass(i, game) {
  if (i + 1 < game.hour) return 'past';
  if (i + 1 === game.hour) return 'now';
  return '';
}

function stepIndex(phase, cases) {
  if (phase === 'morning') return 2;
  if (cases.some((c) => c.step < 3 && !c.given)) return 0;
  return 1;
}

function rightText(game) {
  return `${game.right.length} right!`;
}

function sendText(cards, players, c) {
  return `Send ${cards.length} to ${nameOf(players, c.by)}`;
}

function takeButton(pick, c, i) {
  return html`<button class="primary" ${pick === null || pick === c.guess ? 'disabled' : ''} data-send="${json({ t: 'guess', case: i, card: pick })}">Take this card</button>`;
}

function rowOf(i) {
  return `.my-row[data-case="${i}"]`;
}

function voteButton(i) {
  return html`<button class="mini primary" data-send="${json({ t: 'vote', case: i })}">Vote</button>`;
}

function voteNote(players, id) {
  return html`<small>${nameOf(players, id)} voted here. </small>`;
}

function caseTagText(i) {
  return ` case ${i + 1}`;
}

function visionSpan(n, picture) {
  return html`<span class="vision" data-note="v${n}">${picture(n)}</span>`;
}

function caseTag(i) {
  return html`<span class="case">${caseTagText(i)}</span>`;
}

function partHtml(k, c, phase, kind, ghost, face) {
  return html`<div class="part ${k === c.step && phase !== 'over' ? 'now' : ''}"><small>${kind}</small>${(answerCard(c, k, ghost, phase, face))}</div>`;
}

function handCard(n, cards, toggled, picture) {
  return html`
      <button data-note="v${n}" class="dream-card ${cards.includes(n) ? 'chosen' : ''}" data-put="${json({ cards: toggled(n) })}">${picture(n)}</button>`;
}

function swapButton(game) {
  return html`<button class="quiet" data-send='{"t":"swap"}'>New hand (${game.swaps} left)</button>`;
}

function caseSection(game, i, title, c, story, players) {
  return html`<section class="seat ${game.culprit?.case === i ? 'turn' : ''}"><header>${title(c, i)}${game.culprit?.case === i ? ' · the real case' : ''}</header>${story(c)}
        ${Object.entries(game.votes).filter(([, v]) => v === i).map(([id]) => voteNote(players, id))}</section>`;
}

function voteSection({ title, c, i, phase, ghost, cards, voted, story }) {
  return html`<section class="seat"><header>${title(c, i)}
        ${phase === 'final' && ghost && html`<button class="mini primary" ${cards.length === 3 ? '' : 'disabled'} data-send="${json({ t: 'final', case: i, cards })}">This one</button>`}
        ${phase === 'vote' && !ghost && !voted && voteButton(i)}</header>${story(c)}</section>`;
}

function guessKey(i) {
  return `g${i}`;
}

function visionsOf(i) {
  return `.visions[data-case="${i}"]`;
}

function rowTools(game, i, c, pick) {
  return html`<div class="row center">${game.theme && game.theme !== 'drawn' && details(rowOf(i))}
          ${c.given && takeButton(pick, c, i)}</div>`;
}

function sendRow(cards, i, players, c) {
  return html`<div class="cta"><button class="primary" ${cards.length ? '' : 'disabled'} data-put='{"cards":[]}'
          data-send="${json({ t: 'give', case: i, cards })}">${cards.length ? sendText(cards, players, c) : 'Tap pictures below'}</button></div>`;
}

function ghostHint() {
  return html`<p class="hint">You see all cards that the seers can pick. The green one is right.</p>`;
}

function morningSheet(game) {
  return html`<div class="sheet center"><p class="result">${game.right.length ? rightText(game) : 'Nobody was right.'}</p>
        <div class="cta"><button class="primary" data-send='{"t":"next"}'>${game.hour === HOURS ? 'Go on' : 'Next hour'}</button></div></div>`;
}

function myCases(table, rest, row) {
  return html`<div class="my-cases">${table}${rest.map(row)}</div>`;
}

function hourText(game) {
  return `${game.hour} of ${HOURS}`;
}

function hourDot(i, game) {
  return html`<i class="${hourClass(i, game)}"></i>`;
}

function solvedText(cases) {
  return `${cases.filter((c) => c.step > 2).length} of ${cases.length}`;
}

const visionsHtml = ({ picture }, list, i = '') => html`<div class="visions" data-case="${i}">${list.map((n) => visionSpan(n, picture))}</div>`;

function handStrip({ game, cards, picture }, label) {
  const toggled = (n) => (cards.includes(n) ? cards.filter((x) => x !== n) : [...cards, n]);
  return html`<section class="sheet hand-strip"><p class="center">${label}</p><div class="dreams">${game.hand.map((n) => handCard(n, cards, toggled, picture))}</div>
    <div class="row center">${details('.hand-strip .dreams')}${game.swaps > 0 && swapButton(game)}</div></section>`;
}

function overBody(seat) {
  const { game, players, title, story } = seat;
  return html`<div class="sheet center"><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'The ghost can rest. You win!' : 'The ghost must stay.'}</p>
        <p>${endingText(game)}</p></div>
      ${game.culprit && html`<div class="sheet">${visionsHtml(seat, game.culprit.visions)}</div>`}
      ${game.cases.map((c, i) => caseSection(game, i, title, c, story, players))}`;
}

// The last vision and the vote.
function lastBody(seat) {
  const { me, game, ghost, cards, title, story } = seat;
  const { phase } = game;
  const voted = game.votes[me] !== undefined;
  return html`<div class="sheet center"><p class="result">The last vision</p><p>${finalHelp(phase, ghost, voted)}</p>
      ${game.culprit && visionsHtml(seat, game.culprit.visions)}</div>
      ${phase === 'final' && ghost && handStrip(seat, `${cards.length} of 3 pictures`)}
      ${game.cases.map((c, i) => voteSection({ title, c, i, phase, ghost, cards, voted, story }))}`;
}

// One card that the seer can pick. The ghost sees which one is right.
function choiceButton({ ghost, face }, { c, i, pick, open }, n) {
  const wrong = wrongOf(c).includes(n);
  const classes = [pick === n && 'chosen', wrong && 'crossed', ghost && c.answer[c.step] === n && 'answer-card'].filter(Boolean);
  return html`<button data-note="c${c.step}-${n}" class="${classes.join(' ')}" ${open && !wrong ? '' : 'disabled'}
        data-set="${json({ [guessKey(i)]: n })}">${face(c.step, n)}</button>`;
}

function choiceRow(seat, { c, i, mine }) {
  const { game, local, ghost } = seat;
  const pick = mine ? local[`g${i}`] ?? c.guess : c.guess;
  return html`<div class="my-row ${ghost ? 'for-ghost' : ''}" data-case="${i}">${game.rows[c.step].map((n) => choiceButton(seat, { c, i, pick, open: mine && c.given }, n))}</div>${mine && rowTools(game, i, c, pick)}`;
}

function hourCase(seat, { c, i }) {
  const { me, players, game, ghost, cards, title, story } = seat;
  const morning = game.phase === 'morning';
  const done = c.step > 2;
  const open = !morning && !done;
  const mine = open && c.by === me;
  const shown = c.visions.length > 0;
  return html`<section class="seat ${mine && c.given && c.guess === null ? 'turn' : ''}"><header>${title(c, i)}
          <small class="${morningClass(morning, done, game, i)}">${stateOfCase(done, morning, game, i, c)}</small></header>
        ${(ghost || c.step > 0) && story(c)}
        ${shown && visionsHtml(seat, c.visions, i)}
        ${mine && shown && html`<div class="row center">${details(visionsOf(i))}</div>`}
        ${!done && (mine || ghost || c.guess !== null) && choiceRow(seat, { c, i, mine })}
        ${ghost && open && !c.given && sendRow(cards, i, players, c)}</section>`;
}

function hourBody(seat) {
  const { me, game, ghost } = seat;
  const morning = game.phase === 'morning';
  const all = game.cases.map((c, i) => ({ c, i }));
  const own = all.filter(({ c }) => ghost || c.by === me);
  const rest = all.filter(({ c }) => !ghost && c.by !== me);
  const row = (one) => hourCase(seat, one);
  const table = html`${ghost && !morning && ghostHint()}${own.map(row)}`;
  return html`${morning && morningSheet(game)}
      ${ghost && !morning ? html`<div class="split"><div class="side-bar">${table}</div>${handStrip(seat, 'Your pictures. Tap one or more.')}</div>`
    : myCases(table, rest, row)}`;
}

const BODIES = { over: overBody, final: lastBody, vote: lastBody };

function render({ me, players, game }, local) {
  const { phase, cases } = game;
  const { picture, face } = lookOf(game);
  const ghost = me === game.ghost;
  const seat = {
    me, players, game, local, picture, face, ghost,
    cards: (game.hand ?? []).filter((n) => (local.cards ?? []).includes(n)), // the chosen ones
    title: (c, i) => html`${who(players, c.by)}${cases.filter((x) => x.by === c.by).length > 1 ? caseTag(i) : ''}`,
    story: (c) => html`<div class="row story">${KINDS.map((kind, k) => partHtml(k, c, phase, kind, ghost, face))}</div>`,
  };
  return html`<div class="felt wide-felt"><div class="stats">${stat('Hour', hourText(game))}<span class="hours" aria-hidden="true">${Array.from({ length: HOURS }, (_, i) => hourDot(i, game))}</span>${stat('Solved', solvedText(cases))}
    ${!Object.hasOwn(BODIES, phase) && steps(['The ghost sends pictures', 'Guess', 'Result'], stepIndex(phase, cases))}</div>${(BODIES[phase] ?? hourBody)(seat)}</div>`;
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

// The end of the game: did the seers vote for the real case?
function endOf({ me, players, game }) {
  const { face } = lookOf(game);
  const body = el('div');
  if (!game.culprit) {
    body.innerHTML = html`<div class="center"><p class="result bad">The ghost must stay.</p><p>${endingText(game)}</p></div>`.text;
    return body;
  }
  const real = game.cases[game.culprit.case];
  const mine = game.votes[me];
  const own = mine === game.culprit.case ? html`<p>You voted for the real case.</p>` : html`<p>You voted for a wrong case.</p>`;
  const voter = ([id, i]) => {
    const right = i === game.culprit.case;
    return html`<span class="stat">${who(players, id)} <b class="${right ? 'good' : 'bad'}">${right ? 'Right!' : 'Wrong'}</b></span>`;
  };
  body.innerHTML = html`<div class="center night-end"><div><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'You found the real case!' : 'Too few of you found the real case.'}</p>
    ${mine !== undefined && own}<p class="row center">${Object.entries(game.votes).map(voter)}</p></div>
    <div><p class="hint">This was the real case:</p><div class="real-case">${real.answer.map((n, k) => face(k, n))}</div></div></div>`.text;
  return body;
}

export function mount(root, { send }) {
  const screen = mountScreen(root, { send, render, keyOf: (g) => `${g.hour}${g.phase}` });
  let shown = 0; // the hour of the last result window
  let phase = null; // the last one on the screen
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
      const before = phase;
      phase = view.game.phase;
      if (phase === 'over') {
        if (before === null || before === 'over') return; // an old game, or the window was here already
        close();
        void modal({ title: 'The last vision', body: endOf(view), className: 'night-result' });
      } else if (phase !== 'morning') close(); // somebody else went on
      else if (shown !== view.game.hour) void showResult(view);
    },
    unmount() {
      close();
      screen.unmount();
    },
  };
}
