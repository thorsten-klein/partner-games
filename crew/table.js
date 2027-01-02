// The table of a trick game: cards, the last trick and the hand. Used by The Crew and by Deep Sea.
// `look` says how the cards of a game look: { face, label, signs }.
import { html, json, who } from '../shared/screen.js';
import { ROBOT, radioKind, rankOf, suitOf } from './rules.js';

export const button = (action, text, main = '') => html`<button class="${main}" data-send="${json(action)}">${text}</button>`;

// What a tap on my cards does now: give one away, show one, or play one.
function moveOf({ passing, radioing }) {
  if (passing) return 'pass';
  return radioing ? 'radio' : 'play';
}

function isPlayable({ passing, radioing, game, canPlay }, card) {
  if (passing) return suitOf(card) !== 'rocket';
  return radioing ? radioKind(game.hand, card) : canPlay.includes(card);
}

function handCard(seat, card) {
  const { passing, radioing, canPlay, look: { label, signs } } = seat;
  const ok = isPlayable(seat, card);
  const idle = !radioing && !passing && !canPlay.length;
  return html`<button class="card ${suitOf(card)} ${ok || idle ? '' : 'dull'}" aria-label="${label(card)}"
          data-send="${json({ t: moveOf(seat), card })}" ${ok ? '' : 'disabled'}>${rankOf(card)}<small>${signs[suitOf(card)]}</small></button>`;
}

export const handHtml = (seat) => html`<div class="hand" style="--n:${seat.game.hand.length}">${seat.game.hand.map((card) => handCard(seat, card))}</div>`;
export const handCount = ({ length }) => (length === 1 ? '(1 card)' : `(${length} cards)`);

// The card that a player has shown.
export function radioHtml({ game, look }, id) {
  const shown = game.radio[id];
  return shown && html`<span class="radio">${look.face(shown.card, 'small')}<small>${shown.kind ?? '?'}</small></span>`;
}

// ---- The trick ----

function playedClass({ trick, lastTrick }, play) {
  if (trick.length) return '';
  return play.seat === lastTrick.winner ? 'won' : 'old';
}

const playedCard = (seat, play) => html`<span class="played ${playedClass(seat, play)}">${seat.look.face(play.card)}<small>${seat.name(play.seat)}</small></span>`;
const wonText = ({ name, lastTrick }) => `${name(lastTrick.winner)} won this trick`;

// `text`: what to play now.
function trickText(seat, text) {
  const { trick, lastTrick, look } = seat;
  if (trick.length) return html`<b class="follow ${suitOf(trick[0].card)}">${look.signs[suitOf(trick[0].card)]}</b> ${text}`;
  return html`${lastTrick ? wonText(seat) : 'First trick'}`;
}

// The cards on the table. The last trick can be seen again.
export function trickHtml(seat, text) {
  const { trick, lastTrick, local, look } = seat;
  const shown = trick.length ? trick : lastTrick?.cards ?? [];
  const both = trick.length > 0 && lastTrick;
  return html`<div class="trick">
      <p class="hint">${trickText(seat, text)}</p>
      <div class="row center">${shown.map((play) => playedCard(seat, play))}
        ${both && html`<button class="mini" data-set='{"before":true}' aria-pressed="${Boolean(local.before)}">Last trick</button>`}</div>
      ${both && local.before && html`<div class="row center last-trick">${lastTrick.cards.map((play) => look.face(play.card, 'small'))}<small>${wonText(seat)}</small></div>`}
    </div>`;
}

// ---- The other players and the robot ----

const robotText = ({ name, game }) => `The robot is the third player, as you are only two. ${name(game.captain)} plays for it.`;

function robotCard({ robotPlay, look: { label, signs } }, { up, hidden }) {
  if (!up) return hidden && html`<span class="card small back"></span>`;
  const ok = robotPlay.includes(up);
  return html`<button class="card small ${suitOf(up)} ${hidden ? 'stacked' : ''} ${robotPlay.length && !ok ? 'dull' : ''}" aria-label="${label(up)}"
            data-send="${json({ t: 'play', card: up })}" ${ok ? '' : 'disabled'}>${rankOf(up)}<small>${signs[suitOf(up)]}</small></button>`;
}

function cardCount({ game }, id) {
  if (id === ROBOT) return `${game.robot.filter((c) => c.up).length} open, ${game.robot.filter((c) => c.hidden).length} hidden`;
  return game.counts[id] === 1 ? '1 card' : `${game.counts[id]} cards`;
}

// The cards of the robot. `hint` explains them, `isNew`: nothing was played yet.
function robotHtml(seat, hint, isNew) {
  const { game, captain } = seat;
  return [
    html`<div class="row robot">${game.robot.map((column) => robotCard(seat, column))}</div>`,
    hint && html`<p class="hint">${hint}</p>`,
    isNew && html`<p class="hint third">${captain ? 'The robot is the third player, as you are only two. You play for it.' : robotText(seat)}</p>`,
  ];
}

// One other player. `badge`: what is next to the name. `wins`: the tricks. `tasks`: the row below.
export function seatHtml(seat, id, { badge, wins, tasks, isTurn, robotHint, isNew }) {
  return html`<div data-note="s${id}" class="seat crew-seat ${isTurn ? 'turn' : ''}">
      <header>${who(seat.players, id)}${badge}<small>${wins}${cardCount(seat, id)}</small></header>
      <div class="row">${tasks}${radioHtml(seat, id)}</div>
      ${id === ROBOT && robotHtml(seat, robotHint, isNew)}
    </div>`;
}

// ---- Help: everybody passes one card ----

export function passText({ passing, game }) {
  if (!passing) return 'Waiting for the other cards.';
  return game.help === 'left' ? 'Tap a card for the player to your left.' : 'Tap a card for the player to your right.';
}

export const helpPanel = () => html`<div class="sheet center"><p><b>Everybody passes one card. In which direction?</b></p><div class="cta">${button({ t: 'help', to: 'left' }, 'To the left')}
        ${button({ t: 'help', to: 'right' }, 'To the right')}<button class="quiet" data-set="${json({ help: true })}">Cancel</button></div></div>`;

// ---- What to do now ----

const forRobotToo = (turn) => (turn === ROBOT ? ' for the robot' : '');

export function takeText({ myTurn, forRobot, at, turn }) {
  if (!myTurn) return `${at} takes a task${forRobotToo(turn)}.`;
  return forRobot ? 'Take a task for the robot.' : 'Take a task.';
}

export function playText({ myTurn, forRobot, at, turn, trick }) {
  if (forRobot) return 'Play a card for the robot.';
  if (!myTurn) return `${at} plays${forRobotToo(turn)}.`;
  return trick.length ? 'Your turn.' : 'You lead this trick.';
}
