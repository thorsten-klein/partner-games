import { countdown, withClock } from '../shared/clock.js';
import { html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { MISSIONS, ROBOT, actorOf, canHelp, canPass, canTake, isFree, levelOf, newGame, planOf, playable, radioKind, rankOf, scoreOf, silentOnes, sonarError, suitOf } from './rules.js';
import { limitOf } from './tasks.js';

export { act, viewFor } from './rules.js';
const LAST = MISSIONS.length;
export const options = [
  { name: 'mission', finished: (game) => [game.mission], label: 'Mission', choices: MISSIONS.map((m, i) => [i + 1, `${i + 1}`]) },
  { name: 'timed', label: 'Missions against the clock', choices: [[0, 'Another rule'], [1, 'With a clock']] },
];
export const create = ({ options: { mission, timed }, players }) => newGame({ players, mission: Number(mission ?? 1), timed: Number(timed) === 1 });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => Boolean(game.hands[id]);
export const decided = (game, id) => {
  if (!Object.hasOwn(game.counts ?? game.hands, id)) return null;
  if (game.phase === 'pass') return Boolean(game.pass[id]);
  return game.phase === 'ask' && id !== game.captain ? id in game.answers : null;
};
export const tag = (game, id) => (id === game.captain ? 'Captain' : '');
export const nextOptions = (game, before) => ({ ...before, mission: Math.min(LAST, game.mission + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.mission < LAST ? 'Next mission' : 'Try again');
export const notes = (game) => (isOver(game) ? null : 'text');
export const risky = ['play', 'task', 'radio', 'skip']; // moves that cannot be changed later
export const waits = (game, id) => ['tasks', 'guess', 'play'].includes(game.phase) && !(game.phase === 'tasks' && isFree(game)) && actorOf(game) === id;
export { extras } from './extras.js';

export const rules = `
  <p>Dive to a sunken city as a team. Win the right tricks, so that all tasks are done.</p>
  <ol>
    <li>The player with submarine 4 is the captain. Starting with the captain, take one task each. You may pass if the others can still take all tasks.</li>
    <li>The captain leads the first trick. You must follow the color if you can.</li>
    <li>The highest card of the first color wins. Submarines beat everything. The winner leads the next trick.</li>
  </ol>
  <p>There are 96 tasks: win a card, win no 9, win the last trick, and many more. Hard tasks count more. If one task fails, the mission fails.</p>
  <p>Do not talk about your cards. But once per mission, before a trick starts, you can use your <b>sonar</b>: show one card that is your highest, lowest or only card of its color. Submarines do not work.</p>
  <ul>
    <li><b>Currents:</b> you show a card, but nobody knows if it is your highest, lowest or only one.</li>
    <li><b>Deep water:</b> there are fewer sonars for the whole team.</li>
    <li><b>Unknown waters:</b> chance decides how the sonar works.</li>
  </ul>
  <p><b>Help:</b> before the first trick, the captain can let everybody pass one card to the left or right. Submarines stay.</p>
  <p>There are 32 missions. After them come free dives that get harder and harder.</p>
  <p>With two players, a robot has 14 cards. The captain plays for it.</p>`;

// ---- Tasks ----

export const SIGNS = { pink: ':dsshell:', blue: ':dsfish:', green: ':dskelp:', yellow: ':suityellow:', rocket: ':suitsub:' };
const suitName = (suit) => (suit === 'rocket' ? 'submarine' : suit);
const label = (card) => `${suitName(suitOf(card))} ${rankOf(card)}`;
const face = (card, extra = '') => html`<span class="card ${suitOf(card)} ${extra}" role="img" aria-label="${label(card)}">${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></span>`;
const sign = (what) => (/^\d$/.test(what) ? html`<span class="card small any">${what}</span>` : String(what).includes('-') ? face(what, 'small') : html`<span class="ds-suit">${SIGNS[what]}</span>`);

const TRICKS = {
  below7: 'Win a trick with only cards below 7.', above5: 'Win a trick with only cards above 5.', even: 'Win a trick with only even numbers.', odd: 'Win a trick with only odd numbers.',
  exact: 'Win a trick with a sum of 22 or 23.', greenyellow: 'Win a trick with as many green as yellow cards.', pinkblue: 'Win a trick with as many pink as blue cards.',
};
const PLACES = { '1,': 'Win the first trick.', '2,': 'Win the first 2 tricks.', '3,': 'Win the first 3 tricks.', ',1': 'Win the last trick.', '1,1': 'Win the first and the last trick.' };
const CAPTAIN = { more: 'Win more tricks than the captain.', fewer: 'Win fewer tricks than the captain.', same: 'Win as many tricks as the captain.' };

function taskText({ kind, arg, guess }, seats) {
  switch (kind) {
    case 'win': return arg.length > 1 || typeof arg[0] === 'number' ? 'Win all these cards.' : 'Win this card.';
    case 'none': return 'Win none of these cards.';
    case 'lead': return 'Never lead a trick with these colors.';
    case 'with': return arg.length < 2 ? `Win a trick with a ${arg[0]}.` : arg[0] === arg[1] ? 'Win a 6 with another 6.' : `Beat a card ${arg[1]} with a card ${arg[0]}.`;
    case 'bysub': return 'Win this card with a submarine.';
    case 'final': return 'Win this card in the last trick.';
    case 'captain': return CAPTAIN[arg];
    case 'trick': return arg === 'high' ? `Win a trick with a sum above ${limitOf(arg, seats)}.` : arg === 'low' ? `Win a trick with a sum below ${limitOf(arg, seats)}.` : TRICKS[arg];
    case 'notfirst': return `Win none of the first ${arg} tricks.`;
    case 'place': return arg.only ? (arg.first ? 'Win only the first trick.' : 'Win only the last trick.') : PLACES[`${arg.first ?? ''},${arg.last ?? ''}`];
    case 'tricks': return arg === 0 ? 'Win no trick.' : arg === 1 ? 'Win exactly 1 trick.' : `Win exactly ${arg} tricks.`;
    case 'guess': return guess === '?' ? 'Win a secret number of tricks.' : guess === 1 ? 'Win exactly 1 trick.' : typeof guess === 'number' ? `Win exactly ${guess} tricks.`
      : arg === 'open' ? 'Say how many tricks you will win.' : 'Say in secret how many tricks you will win.';
    case 'row': return `Win ${arg} tricks in a row.`;
    case 'onlyrow': return `Win exactly ${arg} tricks, all in a row.`;
    case 'norow': return 'Never win two tricks in a row.';
    case 'most': return arg === 'all' ? 'Win more tricks than all others together.' : 'Win more tricks than anybody else.';
    case 'fewest': return 'Win fewer tricks than anybody else.';
    case 'exact': return 'Win exactly so many:';
    case 'least': return 'Win at least:';
    case 'onlysub': return 'Win this submarine, but no other one.';
    case 'color': return 'Win all cards of one color.';
    case 'equal': return 'Win as many pink as yellow cards, and at least one.';
    default: return arg[0] === 'yellow' ? 'Win more yellow than blue cards.' : 'Win more pink than green cards.';
  }
}
function taskCards({ kind, arg }) {
  if (['win', 'none', 'lead'].includes(kind)) return arg.map(sign);
  if (['bysub', 'final'].includes(kind)) return [sign(arg)];
  if (kind === 'onlysub') return [sign(`rocket-${arg}`)];
  if (['exact', 'least'].includes(kind)) return Object.entries(arg).map(([what, n]) => html`<span class="ds-count"><b>${`${n}×`}</b>${sign(what)}</span>`);
  return [];
}
// Submarines have no number, so these tricks have none.
const noSub = ({ kind, arg }) => kind === 'trick' && !['greenyellow', 'pinkblue'].includes(arg);

// ---- Rules of a mission ----

const RULES = {
  nines: 'Nobody may ever have two 9s more than somebody else.',
  ones: 'Nobody may ever have two 1s more than somebody else.',
  open: 'Never lead a trick with pink or a submarine.',
  leader: 'The winner of the first trick must always have more tricks than everybody else.',
  yellow: 'Yellow 5 must be the very last card of the last trick.',
};
const GIVE = {
  crew: 'One player takes all tasks.', two: 'Two players take all tasks.', free: 'Share the tasks as you like. You may talk about it.',
  captain: 'The captain takes all tasks, or gives them to another player. Then the sonar only works before the first trick.',
};
const SONAR = {
  currents: 'Currents: you show a card, but nobody knows if it is your highest, lowest or only one.', none: 'The sonar is broken.',
};
const sonarText = (game) => (game.sonar !== 'rapture' ? SONAR[game.sonar] : game.spare === 1 ? 'Deep water: 1 sonar is left for all.' : `Deep water: ${game.spare} sonars are left for all.`);
const specials = (game, plan) => [
  GIVE[plan.give], RULES[plan.rule], plan.hard && 'The captain gets the hardest task.', plan.rest && 'The captain gets no task.',
  plan.quiet && !game.log.length && 'No sonar before the first trick.', plan.limit && 'Be quick! The clock starts with the first trick.',
  plan.sonar === 'terrain' && game.sonar === 'normal' && 'Unknown waters: the sonar works as always.', sonarText(game),
].filter(Boolean);

const REASONS = {
  done: 'Mission complete!', task: 'Mission failed. A task cannot be done any more.', nines: 'Mission failed. One player has two 9s more than another.',
  ones: 'Mission failed. One player has two 1s more than another.', open: 'Mission failed. A trick started with pink or a submarine.',
  leader: 'Mission failed. The winner of the first trick did not stay in front.', yellow: 'Mission failed. Yellow 5 was not the very last card.', time: 'Mission failed. The time is up.',
};

function render({ me, players, game }, local) {
  const { phase, turn, trick, lastTrick, seats } = game;
  const plan = planOf(game);
  const name = (id) => nameOf(players, id);
  const over = phase === 'over';
  const free = phase === 'tasks' && isFree(game);
  const captain = game.captain === me;
  const inGame = game.counts[me] !== undefined;
  const myTurn = ['tasks', 'guess', 'play'].includes(phase) && !free && actorOf(game) === me;
  const forRobot = myTurn && turn === ROBOT;
  const canPlay = phase === 'play' && myTurn && !forRobot ? playable(game.hand, trick) : [];
  const robotCards = game.robot?.map((c) => c.up).filter(Boolean) ?? [];
  const robotPlay = phase === 'play' && forRobot ? playable(robotCards, trick) : [];
  const waiting = silentOnes(game);
  const passing = phase === 'pass' && inGame && !game.pass[me];
  const radioOk = inGame && game.hand.length > 0 && !sonarError(game, me);
  const radioing = radioOk && local.radio;
  const button = (action, text, main = '') => html`<button class="${main}" data-send="${json(action)}">${text}</button>`;

  const task = (t, i) => {
    const level = levelOf(t, seats.length);
    const inner = html`<span class="ds-text">${taskText(t, seats.length)}${noSub(t) && html` <small>No submarines.</small>`}</span><span class="ds-cards">${taskCards(t)}</span>
      <i class="ds-level" role="img" aria-label="${`Level ${level}`}">${raw('<b></b>'.repeat(level))}</i>`;
    const mine = t.owner === me || (t.owner === ROBOT && captain);
    if (!t.owner && phase === 'tasks' && inGame && (free || myTurn)) {
      const can = canTake(game, free ? me : turn, t);
      return html`<button class="task ds-task" ${can ? '' : 'disabled'} data-send="${json({ t: 'task', i })}">${inner}</button>`;
    }
    if (free && mine) return html`<button class="task ds-task quiet-task" data-send="${json({ t: 'back', i })}" aria-label="Give this task back">${inner}</button>`;
    const sure = t.state === 'done';
    return html`<span class="task ds-task ${sure ? 'done' : t.state === 'failed' ? 'failed' : ''}">${inner}${sure && html`<b class="tick" role="img" aria-label="Done">:tick:</b>`}</span>`;
  };
  const tasks = game.tasks.map(task);
  const open = tasks.filter((_, i) => !game.tasks[i].owner);

  const before = () => {
    if (phase === 'ask') {
      if (waiting.includes(me)) {
        return html`<div class="sheet center"><p><b>${plan.give === 'two' ? 'Do you want to take tasks?' : 'Do you want to take all tasks?'}</b></p><p class="hint">Say nothing else about your cards.</p>
          <div class="cta">${button({ t: 'answer', say: true }, 'Yes', 'answer-button')}${button({ t: 'answer', say: false }, 'No', 'answer-button')}</div></div>`;
      }
      if (!captain || waiting.length) return html`<p class="center">${waiting.length ? 'Waiting for the answers.' : `${name(game.captain)} decides now.`}</p>`;
      return html`<div class="sheet center"><p><b>${plan.give !== 'two' ? 'Who gets all tasks?' : game.takers.length ? 'Who is the second one?' : 'Which two players get the tasks?'}</b></p>
        <div class="cta">${seats.filter((id) => !game.takers.includes(id)).map((id) => html`<button class="choose-button" data-send="${json({ t: 'choose', seat: id })}">${id === me ? 'Me' : name(id)}${id in game.answers && html` <small>(${game.answers[id] ? 'Yes' : 'No'})</small>`}</button>`)}</div></div>`;
    }
    if (phase === 'guess' && myTurn) {
      return html`<div class="sheet center"><p><b>${forRobot ? 'How many tricks will the robot win?' : 'How many tricks will you win?'}</b></p>
        <div class="cta">${Array.from({ length: Math.min(9, game.tricks + 1) }, (_, n) => html`<button class="number answer-button" data-send="${json({ t: 'guess', n })}">${n}</button>`)}</div></div>`;
    }
    if (free && !open.length) return captain ? html`<div class="cta">${button({ t: 'start' }, 'Start the mission', 'primary')}</div>` : html`<p class="center">${`${name(game.captain)} starts the mission.`}</p>`;
    if (phase === 'tasks' && myTurn && canPass(game)) return html`<div class="cta">${button({ t: 'skip' }, 'Take no task', 'quiet')}</div>`;
    if (phase === 'pass') return html`<p class="news center">${passing ? (game.help === 'left' ? 'Tap a card for the player to your left.' : 'Tap a card for the player to your right.') : 'Waiting for the other cards.'}</p>`;
    if (canHelp(game) && captain && local.help) {
      return html`<div class="sheet center"><p><b>Everybody passes one card. In which direction?</b></p><div class="cta">${button({ t: 'help', to: 'left' }, 'To the left')}
        ${button({ t: 'help', to: 'right' }, 'To the right')}<button class="quiet" data-set="${json({ help: true })}">Cancel</button></div></div>`;
    }
    return html``;
  };

  const own = (id) => tasks.filter((_, i) => game.tasks[i].owner === id);
  const wins = (id) => { const n = scoreOf(game, id); return n === 1 ? '1 trick' : `${n} tricks`; };
  const sonar = (id) => game.radio[id] && html`<span class="radio">${face(game.radio[id].card, 'small')}<small>${game.radio[id].kind ?? '?'}</small></span>`;
  const seat = (id) => {
    const under = id === ROBOT ? game.robot.filter((c) => c.hidden).length : 0;
    const cards = id === ROBOT ? robotCards.length : game.counts[id];
    return html`<div data-note="s${id}" class="seat crew-seat ${turn === id && !over && !free ? 'turn' : ''}">
      <header>${who(players, id)}${phase === 'ask' && id in game.answers && html`<small class="job">${game.answers[id] ? 'Yes' : 'No'}</small>`}<small>${html`${game.log.length > 0 && html`<b>${wins(id)}</b> · `}${id === ROBOT ? `${cards} open, ${under} hidden` : cards === 1 ? '1 card' : `${cards} cards`}`}</small></header>
      <div class="row">${own(id)}${sonar(id)}</div>
      ${id === ROBOT && html`<div class="row robot">${game.robot.map(({ up, hidden }) => (up
    ? html`<button class="card small ${suitOf(up)} ${hidden ? 'stacked' : ''} ${robotPlay.length && !robotPlay.includes(up) ? 'dull' : ''}" aria-label="${label(up)}"
            data-send="${json({ t: 'play', card: up })}" ${robotPlay.includes(up) ? '' : 'disabled'}>${rankOf(up)}<small>${SIGNS[suitOf(up)]}</small></button>`
    : hidden && html`<span class="card small back"></span>`))}</div>`}
      ${id === ROBOT && !game.log.length && html`<p class="hint third">${captain ? 'The robot is the third player, as you are only two. You play for it.' : `The robot is the third player, as you are only two. ${name(game.captain)} plays for it.`}</p>`}
    </div>`;
  };

  const shown = trick.length ? trick : lastTrick?.cards ?? [];
  const at = name(actorOf(game));
  let text = '';
  if (passing) text = 'Pick a card.';
  else if (free) text = open.length ? 'Take a task.' : '';
  else if (phase === 'tasks') text = myTurn ? (forRobot ? 'Take a task for the robot.' : 'Take a task.') : `${at} takes a task${turn === ROBOT ? ' for the robot' : ''}.`;
  else if (phase === 'guess') text = myTurn ? '' : `${at} picks a number.`;
  else if (radioing) text = 'Tap the card you want to show.';
  else if (phase === 'play') text = forRobot ? 'Play a card for the robot.' : myTurn ? (trick.length ? 'Your turn.' : 'You lead this trick.') : `${at} plays${turn === ROBOT ? ' for the robot' : ''}.`;

  return html`<div class="crew sea"><div class="felt">
    <div class="stats">${stat('Mission', game.mission)}${stat('Tricks left', game.tricks)}${countdown(game.left)}${!over && steps(['Take tasks', 'Win the right tricks'], ['play', 'pass'].includes(phase) ? 1 : 0)}</div>
    ${!over && specials(game, plan).map((line) => html`<p class="hint center">${line}</p>`)}
    ${over && html`<p class="result center ${game.won ? 'good' : 'bad'}">${REASONS[game.reason]}</p>`}
    ${open.length > 0 && html`<div class="sheet center"><p>Open tasks</p><div class="row center">${open}</div></div>`}
    ${!over && before()}
    <div class="crew-seats">${seats.filter((id) => id !== me).map(seat)}</div>
    ${['play', 'pass', 'over'].includes(phase) && html`<div class="trick">
      <p class="hint">${trick.length ? html`<b class="follow ${suitOf(trick[0].card)}">${SIGNS[suitOf(trick[0].card)]}</b> ${suitOf(trick[0].card) === 'rocket' ? 'Play a submarine if you have one.' : 'Play this color if you have it. Submarines win.'}` : lastTrick ? `${name(lastTrick.winner)} won this trick` : 'First trick'}</p>
      <div class="row center">${shown.map((p) => html`<span class="played ${trick.length ? '' : p.seat === lastTrick.winner ? 'won' : 'old'}">${face(p.card)}<small>${name(p.seat)}</small></span>`)}
        ${trick.length > 0 && lastTrick && html`<button class="mini" data-set='{"before":true}' aria-pressed="${Boolean(local.before)}">Last trick</button>`}</div>
      ${trick.length > 0 && lastTrick && local.before && html`<div class="row center last-trick">${lastTrick.cards.map((p) => face(p.card, 'small'))}<small>${`${name(lastTrick.winner)} won this trick`}</small></div>`}
    </div>`}
    ${inGame && html`<div class="seat mine own ${turn === me && !over && !free ? 'turn' : ''}">
      <header><b>${'Your cards'}</b><small class="count">${game.hand.length === 1 ? '(1 card)' : `(${game.hand.length} cards)`}</small>${game.log.length > 0 && html`<small class="job">${wins(me)}</small>`}${!over && text && html`<small class="to-do ${myTurn ? 'now' : ''}">${text}</small>`}</header>
      <div class="row">${own(me)}${sonar(me)}</div>
      <div class="hand" style="--n:${game.hand.length}">${game.hand.map((card) => {
    const ok = passing ? suitOf(card) !== 'rocket' : radioing ? radioKind(game.hand, card) : canPlay.includes(card);
    const action = { t: passing ? 'pass' : radioing ? 'radio' : 'play', card };
    return html`<button class="card ${suitOf(card)} ${ok || (!radioing && !passing && !canPlay.length) ? '' : 'dull'}" aria-label="${label(card)}"
          data-send="${json(action)}" ${ok ? '' : 'disabled'}>${rankOf(card)}<small>${SIGNS[suitOf(card)]}</small></button>`;
  })}</div>
      ${radioOk && html`<button class="quiet" data-set="${json({ radio: true })}">:dssonar: ${radioing ? 'Cancel sonar' : 'Use your sonar'}</button>`}
      ${canHelp(game) && captain && !local.help && html`<button class="quiet" data-set="${json({ help: true })}">Pass cards</button>`}
    </div>`}
  </div></div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.tricks}${g.trick.length}${Object.keys(g.radio).length}${g.takers.length}${g.tasks.filter((t) => t.owner).length}` }));
