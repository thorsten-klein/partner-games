import { html, json, mountScreen, nameOf, stat, steps, who } from '../shared/screen.js';
import { MISSIONS, ROBOT, actorOf, canGet, canGive, canHelp, newGame, playable, radioKind, rankOf, silentOnes, suitOf } from './rules.js';

export { act, viewFor } from './rules.js';
const RULES = {
  one: 'A 1 must win a trick.',
  ones: 'Two 1s must win one trick each.',
  nines: 'No 9 may win a trick.',
  rockets: 'Each rocket must win its own trick.',
  even: 'Nobody may be two tricks ahead of somebody else.',
  mix: 'After the first trick, everybody draws a card from the player to the right.',
  final: 'The task with Ω must be won in the last trick.',
  pink: 'One player must win all pink cards: the one after the owner of pink 9.',
};
const ASKS = {
  sick: 'The captain picks one player who is sick. This player must not win any trick.',
  silent: 'The captain picks one player who cannot use the radio.',
  tasks: 'The tasks are face down. The captain picks one player who gets all of them.',
  single: 'The captain picks one player. This player must win exactly one trick, but not with a rocket.',
  ends: 'The captain picks one player. This player must win the first and the last trick and no other. Rockets may not win them.',
  start: 'One player must win the first four tricks, another one the last trick. The others win all tricks between.',
};
const QUESTIONS = {
  sick: 'How do you feel?', tasks: 'Do you want to take all tasks?', single: 'Can you win exactly one trick?',
  ends: 'Can you win the first and the last trick?', start: 'Which tricks do you want to win?', deal: 'Do you want this task?',
};
const PICKS = {
  sick: 'Who is sick?', silent: 'Who gives up the radio?', tasks: 'Who gets all tasks?', single: 'Who wins exactly one trick?',
  ends: 'Who wins the first and the last trick?', deal: 'Who gets this task?', first: 'Who wins the first four tricks?', last: 'Who wins the last trick?',
};
const WISHES = { first: 'The first four', last: 'The last one', middle: 'The ones between' };
const JOBS = { sick: 'Sick: no trick', silent: 'No radio', single: 'Exactly one trick', ends: 'First and last trick', first: 'First four tricks', last: 'Last trick', pink: 'All pink cards' };

// The special rules of a mission, in short sentences.
const specials = ({ rule, ask, deal, dead, order, ends, tokens = [] }) => [
  RULES[rule], ASKS[ask],
  order && 'Rocket 1 must be first, then 2, 3 and 4.',
  ends && 'The captain must win the first and the last trick.',
  deal && 'The captain gives out the tasks one by one.',
  tokens.includes('a1') && 'Tasks with arrows must be done in the order of the arrows. The others can be done at any time.',
  dead && 'Bad radio: you show a card, but nobody knows if it is your highest, lowest or only one.',
].filter(Boolean);
const radioText = (quiet) => (quiet === 1 ? 'No radio in the next trick.' : `No radio in the next ${quiet} tricks.`);
const TOKENS = { last: 'Ω', a1: '›', a2: '››', a3: '›››', a4: '››››' };
export const options = [{
  name: 'mission', finished: (game) => [game.mission], label: 'Mission', choices: MISSIONS.map((m, i) => [i + 1, `${i + 1}`]),
}];
export const create = ({ options: { mission }, players }) => newGame({ players, mission: Number(mission) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => Boolean(game.hands[id]);
export const decided = (game, id) => {
  if (!Object.hasOwn(game.counts ?? game.hands, id)) return null;
  if (game.phase === 'pass') return Boolean(game.pass[id]);
  return ['ask', 'deal'].includes(game.phase) && (id in game.answers || silentOnes(game).includes(id)) ? id in game.answers : null;
};
export const tag = (game, id) => (id === game.captain ? 'Captain' : '');
export const nextOptions = (game, before) =>
  ({ ...before, mission: Math.min(MISSIONS.length, game.mission + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.mission < MISSIONS.length ? 'Next mission' : 'Try again');

export const notes = (game) => (isOver(game) ? null : 'text');

export { extras } from './extras.js';
export const risky = ['play', 'task', 'radio']; // moves that cannot be changed later
export const waits = (game, id) => (game.phase === 'tasks' || game.phase === 'play') && actorOf(game) === id;

export const rules = `
  <p>Win the right tricks as a team. Each task shows a card. The owner of the task must win the trick with that card.</p>
  <ol>
    <li>The player with rocket 4 is the captain. Starting with the captain, take one task each until none is left.</li>
    <li>The captain leads the first trick. You must follow the color if you can.</li>
    <li>The highest card of the first color wins. Rockets beat everything. The winner leads the next trick.</li>
  </ol>
  <p>Do not talk about your cards. But once per mission, before a trick starts, you can use your <b>radio</b>: show one card that is your highest, lowest or only card of its color. Rockets do not work.</p>
  <p>In some missions the radio is broken, at the start or all the time.</p>
  <p><b>Help:</b> before the first trick, the captain can let everybody pass one card to the left or right. Rockets stay.</p>
  <p>There are 50 missions. Many have a special rule. You see it in the game.</p>
  <p>Some tasks have a place in the order: 1 must be done first, Ω must be last. A task with one arrow must be done before a task with two. If the wrong player wins a task card, the mission fails.</p>
  <p>With two players, a robot has 14 cards. The captain plays for it.</p>`;

export const SIGNS = { pink: ':suitpink:', blue: ':suitblue:', green: ':suitgreen:', yellow: ':suityellow:', rocket: ':suitrocket:' };
const label = (card) => `${suitOf(card)} ${rankOf(card)}`;
const face = (card, extra = '') => html`<span class="card ${suitOf(card)} ${extra}" role="img" aria-label="${label(card)}">${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></span>`;

const REASONS = {
  done: 'Mission complete!',
  wrong: 'Mission failed. The wrong player won a task card.',
  order: 'Mission failed. The tasks were not in the right order.',
  cards: 'Mission failed. No cards left.',
  nine: 'Mission failed. A 9 won a trick.',
  rocket: 'Mission failed. A rocket did not win its own trick.',
  even: 'Mission failed. One player had two tricks more than another.',
  captain: 'Mission failed. The captain had to win this trick.',
  sick: 'Mission failed. The sick player won a trick.',
  single: 'Mission failed. This player had to win exactly one trick, without a rocket.',
  ends: 'Mission failed. The wrong player or a rocket won this trick.',
  start: 'Mission failed. The wrong player won this trick.',
  pink: 'Mission failed. A pink card went to the wrong player.',
  final: 'Mission failed. The last task was done too early.',
};

function tokenFits(from, i, t, plan) {
  if (from === undefined || from === i) return t.token;
  if (plan.move === 'free') return !t.token;
  return t.token;
}

function answerText(id, game) {
  if (!(id in game.answers)) return '';
  if (game.question === 'start') return WISHES[game.answers[id]];
  if (game.question === 'sick') {
    if (game.answers[id]) return 'Good';
    return 'Bad';
  }
  if (game.answers[id]) return 'Yes';
  return 'No';
}

function captainText(captain, plan, name, game) {
  if (captain) {
    if (plan.move === 'free') return 'You may move one number to a task without a number.';
    return 'You may swap two numbers.';
  }
  return `${name(game.captain)} may move a number.`;
}

function answersFor(key) {
  if (key === 'start') return Object.entries(WISHES);
  if (key === 'sick') return [[true, 'Good'], [false, 'Bad']];
  return [[true, 'Yes'], [false, 'No']];
}

function stepOf(key, game) {
  if (key !== 'start') return key;
  if (Object.values(game.jobs).includes('first')) return 'last';
  return 'first';
}

function mayBeChosen(key, game, id, me) {
  if (key === 'deal') return canGet(game, id);
  if (key === 'start') return !game.jobs[id];
  return id !== me;
}

function passText(passing, game) {
  if (passing) {
    if (game.help === 'left') return 'Tap a card for the player to your left.';
    return 'Tap a card for the player to your right.';
  }
  return 'Waiting for the other cards.';
}

function cardCount(id, cards, under) {
  if (id === ROBOT) return `${cards} open, ${under} hidden`;
  if (cards === 1) return '1 card';
  return `${cards} cards`;
}

function robotCard(up, hidden, robotPlay) {
  if (up) return html`<button class="card small ${suitOf(up)} ${hidden ? 'stacked' : ''} ${robotPlay.length && !robotPlay.includes(up) ? 'dull' : ''}" aria-label="${label(up)}"
            data-send="${json({ t: 'play', card: up })}" ${robotPlay.includes(up) ? '' : 'disabled'}>${rankOf(up)}<small>${SIGNS[suitOf(up)]}</small></button>`;
  return hidden && html`<span class="card small back"></span>`;
}

function taskText(myTurn, forRobot, name, game, turn) {
  if (myTurn) {
    if (forRobot) return 'Take a task for the robot.';
    return 'Take a task.';
  }
  return `${name(actorOf(game))} takes a task${turn === ROBOT ? ' for the robot' : ''}.`;
}

function playText(forRobot, myTurn, trick, name, game, turn) {
  if (forRobot) return 'Play a card for the robot.';
  if (myTurn) {
    if (trick.length) return 'Your turn.';
    return 'You lead this trick.';
  }
  return `${name(actorOf(game))} plays${turn === ROBOT ? ' for the robot' : ''}.`;
}

function trickText(trick, lastTrick, name) {
  if (trick.length) return html`<b class="follow ${suitOf(trick[0].card)}">${SIGNS[suitOf(trick[0].card)]}</b> ${suitOf(trick[0].card) === 'rocket' ? 'Play a rocket if you have one.' : 'Play this color if you have it. Rockets win.'}`;
  if (lastTrick) return html`${name(lastTrick.winner)} won this trick`;
  return html`First trick`;
}

function playedClass(trick, play, lastTrick) {
  if (trick.length) return '';
  if (play.seat === lastTrick.winner) return 'won';
  return 'old';
}

function isPlayable(passing, card, radioing, game, canPlay) {
  if (passing) return suitOf(card) !== 'rocket';
  if (radioing) return radioKind(game.hand, card);
  return canPlay.includes(card);
}

function actionName(passing, radioing) {
  if (passing) return 'pass';
  if (radioing) return 'radio';
  return 'play';
}

function answerHint(says, id) {
  return html` <small>(${says(id)})</small>`;
}

function hiddenTask() {
  return html`<span class="card small back" role="img" aria-label="Hidden task"></span>`;
}

function tokenTag(t) {
  return html`<b class="token">${TOKENS[t.token] ?? t.token}</b>`;
}

function fromAction(i) {
  return html`data-set="${json({ from: i })}"`;
}

function swapAction(from, i) {
  return html`data-send="${json({ t: 'swap', a: from, b: i })}"`;
}

function doneTick() {
  return html`<b class="tick" role="img" aria-label="Already won">:tick:</b>`;
}

function jobNote(game, id) {
  return html`<small class="job">${JOBS[game.jobs[id]]}</small>`;
}

function answerNote(says, id) {
  return html`<small class="job">${says(id)}</small>`;
}

function keepButton(button) {
  return html`<div class="cta">${button({ t: 'keep' }, 'Keep them so', 'primary')}</div>`;
}

function decidesText(name, game) {
  return `${name(game.captain)} decides now.`;
}

function personButton(id, me, name, says) {
  return html`<button class="choose-button" data-send="${json({ t: 'choose', seat: id })}">${id === me ? 'Me' : name(id)}${says(id) && answerHint(says, id)}</button>`;
}

function robotText(name, game) {
  return `The robot is the third player, as you are only two. ${name(game.captain)} plays for it.`;
}

function trickWinner(name, lastTrick) {
  return `${name(lastTrick.winner)} won this trick`;
}

const button = (action, text, main = '') => html`<button class="${main}" data-send="${json(action)}">${text}</button>`;
const isAsking = ({ phase }) => ['ask', 'deal'].includes(phase);

const canRadio = (game, me) => game.phase === 'play' && !game.quiet && game.jobs[me] !== 'silent'
  && !game.trick.length && !game.radio[me] && game.hand.length > 0;

// All that the parts of the screen need to know.
function seatOf({ me, players, game }, local) {
  const { phase, turn, trick } = game;
  const myTurn = phase !== 'over' && actorOf(game) === me;
  const forRobot = myTurn && turn === ROBOT;
  const robotCards = game.robot?.map((c) => c.up).filter(Boolean) ?? [];
  const radioOk = canRadio(game, me);
  return {
    me, players, game, local, phase, turn, trick, myTurn, forRobot, robotCards, radioOk,
    lastTrick: game.lastTrick,
    name: (id) => nameOf(players, id),
    canPlay: phase === 'play' && myTurn && !forRobot ? playable(game.hand, trick) : [],
    robotPlay: phase === 'play' && forRobot ? playable(robotCards, trick) : [],
    captain: game.captain === me,
    plan: MISSIONS[game.mission - 1],
    asking: isAsking(game),
    giving: canGive(game) && game.tasks.some((t) => t.owner === me),
    passing: phase === 'pass' && !game.pass[me],
    radioing: radioOk && local.radio,
    says: (id) => answerText(id, game),
  };
}

// First a task with a token, then the task it goes to.
function moveTask({ local: { from }, plan }, t, i, inner) {
  const ok = tokenFits(from, i, t, plan);
  return html`<button class="task ${from === i ? 'picked' : ''}" ${ok ? '' : 'disabled'} aria-label="Move ${label(t.card)}"
        ${from === undefined || from === i ? fromAction(i) : swapAction(from, i)}>${inner}</button>`;
}

function taskHtml(seat, t, i) {
  const { me, phase, myTurn, captain, giving, local } = seat;
  const inner = html`${t.card ? face(t.card, 'small') : hiddenTask()}${t.token && tokenTag(t)}`;
  if (!t.owner && phase === 'tasks' && myTurn) return html`<button class="task" data-send="${json({ t: 'task', i })}" aria-label="Take ${label(t.card)}">${inner}</button>`;
  if (phase === 'tokens' && captain) return moveTask(seat, t, i, inner);
  if (giving && local.give && t.owner === me) return html`<button class="task ${local.gift === i ? 'picked' : ''}" data-set="${json({ gift: i })}" aria-label="Give away ${label(t.card)}">${inner}</button>`;
  return html`<span class="task ${t.done ? 'done' : ''}">${inner}${t.done && doneTick()}</span>`;
}

const badge = ({ game, asking, says }, id) => html`${game.jobs[id] && jobNote(game, id)}${asking && says(id) && answerNote(says, id)}`;

// The captain asks, the others answer. Then the captain decides.
function askPanel({ me, game, phase, captain, name, says }) {
  const key = phase === 'deal' ? 'deal' : game.question;
  const waiting = silentOnes(game);
  if (waiting.includes(me)) {
    const answers = answersFor(key);
    return html`<div class="sheet center"><p><b>${QUESTIONS[key]}</b></p><p class="hint">Say nothing else about your cards.</p>
          <div class="cta">${answers.map(([say, text]) => button({ t: 'answer', say }, text, 'answer-button'))}</div></div>`;
  }
  if (!captain || waiting.length) return html`<p class="center">${waiting.length ? 'Waiting for the answers.' : decidesText(name, game)}</p>`;
  const people = game.seats.filter((id) => mayBeChosen(key, game, id, me));
  return html`<div class="sheet center"><p><b>${PICKS[stepOf(key, game)]}</b></p><div class="cta">${people.map((id) =>
    personButton(id, me, name, says))}</div></div>`;
}

function givePanel({ me, game, local, name }) {
  const picked = local.gift !== undefined;
  const people = game.seats.filter((id) => id !== me);
  return html`<div class="sheet center"><p><b>${picked ? 'Who gets it?' : 'Tap the task you give away.'}</b></p><div class="cta">${
    picked && people.map((id) => button({ t: 'give', i: local.gift, seat: id }, name(id)))}<button class="quiet" data-set="${json({ give: true })}">Cancel</button></div></div>`;
}

// What to do before the first trick.
function beforePanel(seat) {
  const { game, local, phase, captain, plan, name, asking, passing, giving } = seat;
  if (phase === 'tokens') {
    return html`<div class="sheet center"><p><b>${captainText(captain, plan, name, game)}</b></p>${captain && keepButton(button)}</div>`;
  }
  if (asking) return askPanel(seat);
  if (phase === 'pass') return html`<p class="news center">${passText(passing, game)}</p>`;
  if (giving && local.give) return givePanel(seat);
  if (!canHelp(game) || !captain || !local.help) return html``;
  return html`<div class="sheet center"><p><b>Everybody passes one card. In which direction?</b></p><div class="cta">${button({ t: 'help', to: 'left' }, 'To the left')}
        ${button({ t: 'help', to: 'right' }, 'To the right')}<button class="quiet" data-set="${json({ help: true })}">Cancel</button></div></div>`;
}

const radioTag = ({ card, kind }) => html`<span class="radio">${face(card, 'small')}<small>${kind ?? '?'}</small></span>`;

// The tasks and the radio card of a seat. `words`: for all done, and for still to do.
function tasksHtml(seat, id, words) {
  const { tasks, radio } = seat.game;
  const own = tasks.filter((t) => t.owner === id);
  const goal = words[own.every((t) => t.done) ? 0 : 1];
  const note = own.length > 0 && html`<small class="must-win">${goal}</small>`;
  return html`<div class="row">${note}${tasks.map((t, i) => t.owner === id && taskHtml(seat, t, i))}
        ${radio[id] && radioTag(radio[id])}</div>`;
}

function robotHtml({ game, robotPlay }, under) {
  return html`<div class="row robot">${game.robot.map(({ up, hidden }) => robotCard(up, hidden, robotPlay))}</div><p class="hint">${under ? 'Hidden cards lie under the open ones. Play the open card, and the one below turns over after the trick.' : 'No hidden cards are left.'}</p>`;
}

const thirdText = ({ game, captain, name }) => (captain ? 'The robot is the third player, as you are only two. You play for it.' : robotText(name, game));
const wonText = (game, id) => (game.played > 0 && !game.tasks.length ? `${game.score[id]} won · ` : '');

// Another player, or the robot.
function seatHtml(seat, id) {
  const { players, game, phase, turn, robotCards } = seat;
  const robot = id === ROBOT;
  const under = robot ? game.robot.filter((c) => c.hidden).length : 0;
  const cards = robot ? robotCards.length : game.counts[id];
  return html`<div data-note="s${id}" class="seat crew-seat ${turn === id && phase !== 'over' ? 'turn' : ''}">
      <header>${who(players, id)}${badge(seat, id)}<small>${wonText(game, id)}${cardCount(id, cards, under)}</small></header>
      ${tasksHtml(seat, id, ['all won', 'must win'])}
      ${robot && robotHtml(seat, under)}
      ${robot && !game.played && html`<p class="hint third">${thirdText(seat)}</p>`}
    </div>`;
}

function handText({ phase, asking, passing, radioing, myTurn, forRobot, trick, name, game, turn }) {
  if (passing) return 'Pick a card.';
  if (asking || phase === 'pass' || phase === 'tokens') return 'Your cards';
  if (phase === 'tasks') return taskText(myTurn, forRobot, name, game, turn);
  if (radioing) return 'Tap the card you want to show.';
  return playText(forRobot, myTurn, trick, name, game, turn);
}

function handCard({ game, passing, radioing, canPlay }, card) {
  const ok = isPlayable(passing, card, radioing, game, canPlay);
  const idle = !radioing && !passing && !canPlay.length;
  const action = { t: actionName(passing, radioing), card };
  return html`<button class="card ${suitOf(card)} ${ok || idle ? '' : 'dull'}" aria-label="${label(card)}"
          data-send="${json(action)}" ${ok ? '' : 'disabled'}>${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></button>`;
}

// What to do now, next to the title of the own cards.
function toDo(seat) {
  const text = handText(seat);
  return seat.phase !== 'over' && text !== 'Your cards' && html`<small class="to-do ${seat.myTurn ? 'now' : ''}">${text}</small>`;
}

const countText = (count) => (count === 1 ? '(1 card)' : `(${count} cards)`);

// My own cards and the buttons below.
function ownHtml(seat) {
  const { me, game, local, phase, turn, captain, radioOk, radioing, giving } = seat;
  const count = game.hand.length;
  return html`<div class="seat mine own ${turn === me && phase !== 'over' ? 'turn' : ''}">
      <header><b>${'Your cards'}</b><small class="count">${countText(count)}</small>${badge(seat, me)}${toDo(seat)}</header>
      ${tasksHtml(seat, me, ['You won all', 'You must win'])}
      <div class="hand" style="--n:${count}">${game.hand.map((card) => handCard(seat, card))}</div>
      ${radioOk && html`<button class="quiet" data-set="${json({ radio: true })}">${radioing ? 'Cancel radio' : 'Use your radio'}</button>`}
      ${canHelp(game) && captain && !local.help && html`<button class="quiet" data-set="${json({ help: true })}">Pass cards</button>`}
      ${giving && !local.give && html`<button class="quiet" data-set="${json({ give: true })}">Give away a task</button>`}
    </div>`;
}

const playedCard = ({ trick, lastTrick, name }, play) => html`<span class="played ${playedClass(trick, play, lastTrick)}">${face(play.card)}<small>${name(play.seat)}</small></span>`;

// The cards on the table. The last trick can be seen again.
function trickHtml(seat) {
  const { trick, lastTrick, local, name } = seat;
  const shown = trick.length ? trick : lastTrick?.cards ?? [];
  const both = trick.length > 0 && lastTrick;
  return html`<div class="trick">
      <p class="hint">${trickText(trick, lastTrick, name)}</p>
      <div class="row center">${shown.map((play) => playedCard(seat, play))}
        ${both && html`<button class="mini" data-set='{"before":true}' aria-pressed="${Boolean(local.before)}">Last trick</button>`}</div>
      ${both && local.before && html`<div class="row center last-trick">${lastTrick.cards.map((play) => face(play.card, 'small'))}<small>${trickWinner(name, lastTrick)}</small></div>`}
    </div>`;
}

function statsHtml({ me, game, phase }) {
  const counted = !game.tasks.length && game.played > 0 && game.counts[me] !== undefined;
  return html`<div class="stats">${stat('Mission', game.mission)}${stat('Tricks left', game.tricks)}${counted && stat('Your tricks', game.score[me])}
      ${phase !== 'over' && steps(['Take tasks', 'Win the right tricks'], ['play', 'pass'].includes(phase) ? 1 : 0)}</div>`;
}

function render(view, local) {
  const seat = seatOf(view, local);
  const { me, game, phase, asking } = seat;
  const over = phase === 'over';
  const open = game.tasks.map((t, i) => !t.owner && taskHtml(seat, t, i)).filter(Boolean);
  return html`<div class="felt">
    ${statsHtml(seat)}
    ${specials(seat.plan).map((line) => html`<p class="hint center">${line}</p>`)}
    ${over && html`<p class="result center ${game.won ? 'good' : 'bad'}">${REASONS[game.reason]}</p>`}
    ${!over && game.quiet > 0 && html`<p class="news center">${radioText(game.quiet)}</p>`}
    ${open.length > 0 && html`<div class="sheet center"><p>Open tasks</p><div class="row center">${open}</div></div>`}
    ${!over && beforePanel(seat)}
    <div class="crew-seats">${game.seats.filter((id) => id !== me).map((id) => seatHtml(seat, id))}</div>
    ${phase !== 'tasks' && !asking && phase !== 'tokens' && trickHtml(seat)}
    ${game.counts[me] !== undefined && ownHtml(seat)}
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.tricks}${g.trick.length}${Object.keys(g.radio).length}${Object.keys(g.jobs).length}${g.tasks.filter((t) => t.owner).length}` });
