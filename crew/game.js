import { html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { MISSIONS, ROBOT, act, actorOf, newGame, playable, radioKind, rankOf, suitOf, viewFor } from './rules.js';

export { act, viewFor };
const describe = ({ tasks, tokens }) => `${tasks} ${tasks === 1 ? 'task' : 'tasks'}${tokens.length ? ', in order' : ''}`;
export const options = [{
  name: 'mission', label: 'Mission', choices: MISSIONS.map((m, i) => [i + 1, `${i + 1}`]),
}];
export const create = ({ options: { mission }, players }) => newGame({ players, mission: Number(mission) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => Boolean(game.hands[id]);
export const tag = (game, id) => (id === game.captain ? 'Captain' : '');
export const nextOptions = (game, before) =>
  ({ ...before, mission: Math.min(MISSIONS.length, game.mission + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.mission < MISSIONS.length ? 'Next mission' : 'Try again');

export const rules = `
  <p>Win the right tricks as a team. Each task shows a card. The owner of the task must win the trick with that card.</p>
  <ol>
    <li>The player with rocket 4 is the captain. Starting with the captain, take one task each until none is left.</li>
    <li>The captain leads the first trick. You must follow the color if you can.</li>
    <li>The highest card of the first color wins. Rockets beat everything. The winner leads the next trick.</li>
  </ol>
  <p>Do not talk about your cards. But once per mission, before a trick starts, you can use your <b>radio</b>: show one card that is your highest, lowest or only card of its color. Rockets do not work.</p>
  <p>Some tasks have a place in the order: 1 must be done first, Ω must be last. If the wrong player wins a task card, the mission fails.</p>
  <p>With two players, a robot has 14 cards. The captain plays for it.</p>`;

const SIGNS = { pink: '♥', blue: '◆', green: '♣', yellow: '★', rocket: '▲' };
const label = (card) => `${suitOf(card)} ${rankOf(card)}`;
const face = (card, extra = '') => html`<span class="card ${suitOf(card)} ${extra}" role="img" aria-label="${label(card)}">${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></span>`;

const REASONS = {
  done: 'Mission complete!',
  wrong: 'Mission failed. The wrong player won a task card.',
  order: 'Mission failed. The tasks were not in the right order.',
  cards: 'Mission failed. No cards left.',
};

function render({ me, players, game }, local) {
  const { phase, turn, trick, lastTrick } = game;
  const name = (id) => nameOf(players, id);
  const myTurn = phase !== 'over' && actorOf(game) === me;
  const forRobot = myTurn && turn === ROBOT;
  const canPlay = phase === 'play' && myTurn && !forRobot ? playable(game.hand, trick) : [];
  const robotCards = game.robot?.map((c) => c.up).filter(Boolean) ?? [];
  const robotPlay = phase === 'play' && forRobot ? playable(robotCards, trick) : [];
  const radioOk = phase === 'play' && !trick.length && !game.radio[me] && game.hand.length > 0;
  const radioing = radioOk && local.radio;

  const task = (t, i) => {
    const inner = html`${face(t.card, 'small')}${t.token && html`<b class="token">${t.token === 'last' ? 'Ω' : t.token}</b>`}`;
    return !t.owner && phase === 'tasks' && myTurn
      ? html`<button class="task" data-send="${json({ t: 'task', i })}" aria-label="Take ${label(t.card)}">${inner}</button>`
      : html`<span class="task ${t.done ? 'done' : ''}">${inner}${t.done && html`<b class="tick">✓</b>`}</span>`;
  };
  const open = game.tasks.map(task).filter((_, i) => !game.tasks[i].owner);

  const seat = (id) => {
    const radio = game.radio[id];
    const cards = id === ROBOT ? robotCards.length : game.counts[id];
    return html`<div class="seat crew-seat ${turn === id && phase !== 'over' ? 'turn' : ''}">
      <header>${who(players, id)}<small>${cards} cards</small></header>
      <div class="row">${game.tasks.map((t, i) => t.owner === id && task(t, i))}
        ${radio && html`<span class="radio">${face(radio.card, 'small')}<small>${radio.kind}</small></span>`}</div>
      ${id === ROBOT && html`<div class="row robot">${game.robot.map(({ up, hidden }) => (up
    ? html`<button class="card small ${suitOf(up)} ${hidden ? 'stacked' : ''} ${robotPlay.length && !robotPlay.includes(up) ? 'dull' : ''}" aria-label="${label(up)}"
            data-send="${json({ t: 'play', card: up })}" ${robotPlay.includes(up) ? '' : 'disabled'}>${rankOf(up)}<small>${SIGNS[suitOf(up)]}</small></button>`
    : hidden && html`<span class="card small back"></span>`))}</div>`}
    </div>`;
  };

  const shown = trick.length ? trick : lastTrick?.cards ?? [];
  let text;
  if (phase === 'tasks') text = myTurn ? `Take a task${forRobot ? ' for the robot' : ''}.` : `${name(actorOf(game))} takes a task${turn === ROBOT ? ' for the robot' : ''}.`;
  else if (radioing) text = 'Tap the card you want to show.';
  else text = forRobot ? 'Play a card for the robot.' : myTurn ? (trick.length ? 'Your turn.' : 'You lead this trick.') : `${name(actorOf(game))} plays${turn === ROBOT ? ' for the robot' : ''}.`;

  return html`<div class="felt">
    <div class="stats">${stat('Mission', game.mission)}${stat('Tricks left', game.tricks)}</div>
    ${phase === 'over' && html`<p class="result center ${game.won ? 'good' : 'bad'}">${REASONS[game.reason]}</p>`}
    ${open.length > 0 && html`<div class="sheet center"><p>Open tasks · ${describe(MISSIONS[game.mission - 1])}</p><div class="row center">${open}</div></div>`}
    <div class="crew-seats">${game.seats.filter((id) => id !== me).map(seat)}</div>
    ${phase !== 'tasks' && html`<div class="trick">
      <p class="hint">${trick.length ? '' : lastTrick ? `${name(lastTrick.winner)} won this trick` : 'First trick'}</p>
      <div class="row center">${shown.map((play) => html`<span class="played ${trick.length ? '' : play.seat === lastTrick.winner ? 'won' : 'old'}">${face(play.card)}<small>${name(play.seat)}</small></span>`)}</div>
    </div>`}
    ${game.counts[me] !== undefined && html`<div class="seat mine own ${turn === me && phase !== 'over' ? 'turn' : ''}">
      <header>${phase === 'over' ? 'Your cards' : text}</header>
      <div class="row">${game.tasks.map((t, i) => t.owner === me && task(t, i))}
        ${game.radio[me] && html`<span class="radio">${face(game.radio[me].card, 'small')}<small>${game.radio[me].kind}</small></span>`}</div>
      <div class="hand">${game.hand.map((card) => {
    const ok = radioing ? radioKind(game.hand, card) : canPlay.includes(card);
    const action = radioing ? { t: 'radio', card } : { t: 'play', card };
    return html`<button class="card ${suitOf(card)} ${ok || (!radioing && !canPlay.length) ? '' : 'dull'}" aria-label="${label(card)}"
          data-send="${json(action)}" ${ok ? '' : 'disabled'}>${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></button>`;
  })}</div>
      ${radioOk && html`<button class="quiet" data-set="${json({ radio: true })}">${radioing ? 'Cancel radio' : 'Use your radio'}</button>`}
    </div>`}
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.tricks}${g.trick.length}${Object.keys(g.radio).length}` });
