// The Crew: a trick game. Each task says who must win which card.
import { shuffle } from '../shared/random.js';

export const SUITS = ['pink', 'blue', 'green', 'yellow'];
export const ROBOT = 'robot'; // third seat in a game for two
const CAPTAIN_CARD = 'rocket-4';

export const suitOf = (card) => card.split('-')[0];
export const rankOf = (card) => Number(card.split('-')[1]);

// The 50 missions. Tokens: a number is the place in the order, 'last' is last,
// 'a1' must be done some time before 'a2', and so on.
// `quiet`: so many tricks without radio. `dead`: the radio only shows the card.
// `five`: with five players, one task may move to somebody else.
// `ask`: the captain gives a job to one player. `deal`: the captain gives out the tasks.
const arrows = (n) => ['a1', 'a2', 'a3', 'a4'].slice(0, n);
export const MISSIONS = [
  { tasks: 1 },
  { tasks: 2 },
  { tasks: 2, tokens: [1, 2] },
  { tasks: 3 },
  { ask: 'sick' },
  { tasks: 3, tokens: arrows(2), dead: true },
  { tasks: 3, tokens: ['last'] },
  { tasks: 3, tokens: [1, 2, 3] },
  { rule: 'one' },
  { tasks: 4 },
  { tasks: 4, tokens: [1], ask: 'silent' },
  { tasks: 4, tokens: ['last'], rule: 'mix' },
  { rule: 'rockets' },
  { tasks: 4, tokens: arrows(3), dead: true },
  { tasks: 4, tokens: [1, 2, 3, 4] },
  { rule: 'nines' },
  { tasks: 2, rule: 'nines' },
  { tasks: 5, quiet: 1 },
  { tasks: 5, tokens: [1], quiet: 2 },
  { tasks: 2, ask: 'tasks' },
  { tasks: 5, tokens: [1, 2], dead: true },
  { tasks: 5, tokens: arrows(4) },
  { tasks: 5, tokens: [1, 2, 3, 4, 5], move: 'swap' },
  { tasks: 6, deal: true },
  { tasks: 6, tokens: arrows(2), dead: true, five: true },
  { rule: 'ones' },
  { tasks: 3, ask: 'tasks', five: true },
  { tasks: 6, tokens: [1, 'last'], quiet: 2, five: true },
  { rule: 'even', dead: true },
  { tasks: 6, tokens: arrows(3), quiet: 1, five: true },
  { tasks: 6, tokens: [1, 2, 3], five: true },
  { tasks: 7, deal: true, five: true },
  { ask: 'single' },
  { rule: 'even', ends: true },
  { tasks: 7, tokens: arrows(3), five: true },
  { tasks: 7, tokens: [1, 2], deal: true, five: true },
  { tasks: 4, ask: 'tasks', five: true },
  { tasks: 8, quiet: 2, five: true },
  { tasks: 8, tokens: arrows(3), dead: true, five: true },
  { tasks: 8, tokens: [1, 2, 3], move: 'free', five: true },
  { ask: 'ends' },
  { tasks: 9, five: true },
  { tasks: 9, deal: true, five: true },
  { rule: 'rockets', order: true },
  { tasks: 9, tokens: arrows(3), five: true },
  { rule: 'pink' },
  { tasks: 10, five: true },
  { tasks: 3, tokens: ['last'], rule: 'final', five: true },
  { tasks: 10, tokens: arrows(3), five: true },
  { ask: 'start' },
];

export const DECK = [
  ...SUITS.flatMap((suit) => Array.from({ length: 9 }, (_, i) => `${suit}-${i + 1}`)),
  ...[1, 2, 3, 4].map((n) => `rocket-${n}`),
];

const ORDER = [...SUITS, 'rocket'];
const sortHand = (cards) => cards.sort((a, b) =>
  ORDER.indexOf(suitOf(a)) - ORDER.indexOf(suitOf(b)) || rankOf(a) - rankOf(b));

export function newGame({ players, mission = 1, random = Math.random }) {
  const seats = [...players];
  const hands = {};
  let columns = null; // the robot's cards: { up, down }
  let deck = shuffle(DECK, random);
  if (players.length === 2) {
    // The captain card always goes to a person.
    const cards = deck.filter((c) => c !== CAPTAIN_CARD).slice(0, 14);
    deck = deck.filter((c) => !cards.includes(c));
    columns = Array.from({ length: 7 }, (_, i) => ({ up: cards[2 * i], down: cards[2 * i + 1] }));
    seats.push(ROBOT);
  }
  players.forEach((id) => { hands[id] = []; });
  deck.forEach((card, i) => hands[players[i % players.length]].push(card));
  players.forEach((id) => sortHand(hands[id]));
  const captain = players.find((id) => hands[id].includes(CAPTAIN_CARD));
  const plan = MISSIONS[mission - 1];
  const targets = shuffle(DECK.filter((c) => suitOf(c) !== 'rocket'), random).slice(0, plan.tasks ?? 0);
  const state = {
    mission,
    seats,
    hands,
    columns,
    captain,
    tasks: targets.map((card, i) => ({ card, token: plan.tokens?.[i] ?? null, owner: null, done: false })),
    turn: captain,
    // tokens (move them), ask (give a job), deal (give out tasks), tasks (take them),
    // pass (give a card to a neighbor), play, over
    phase: 'play',
    answers: {}, // seat -> what this player said to the captain
    question: null, // what the captain asks for
    jobs: {}, // seat -> job
    given: false, // one task moved to somebody else (five players)
    help: null, // 'left' or 'right', when cards are passed
    pass: {}, // seat -> card to pass
    trick: [], // { seat, card }
    lastTrick: null, // { cards, winner }
    tricks: Math.min(...Object.values(hands).map((h) => h.length), 14), // tricks left
    score: Object.fromEntries(seats.map((id) => [id, 0])), // tricks per seat
    played: 0,
    ones: 0, // tricks won by a 1
    rockets: 0, // tricks won by a rocket
    quiet: plan.quiet ?? 0, // so many tricks without radio
    dead: Boolean(plan.dead),
    radio: {}, // seat -> { card, kind }, one per mission
    won: false,
    reason: null,
  };
  if (plan.rule === 'pink') {
    const owner = seats.find((id) => (id === ROBOT ? columns.some((c) => c.up === 'pink-9' || c.down === 'pink-9') : hands[id].includes('pink-9')));
    state.jobs[after(state, owner)] = 'pink';
  }
  nextStep(state, null);
  return state;
}

// The steps before the first trick, one after the other.
function nextStep(state, done) {
  const plan = MISSIONS[state.mission - 1];
  const steps = [
    plan.move && 'tokens',
    plan.ask && plan.ask !== 'silent' && 'ask',
    plan.deal ? 'deal' : plan.tasks && plan.ask !== 'tasks' && 'tasks',
    plan.ask === 'silent' && 'ask',
    'play',
  ].filter(Boolean);
  state.phase = steps[steps.indexOf(done) + 1];
  state.turn = state.captain;
  if (state.phase === 'ask') state.question = plan.ask;
}

const after = (state, seat) => state.seats[(state.seats.indexOf(seat) + 1) % state.seats.length];

// The captain also plays for the robot.
export const actorOf = (state) => (state.turn === ROBOT ? state.captain : state.turn);

const cardsOf = (state, seat) =>
  (seat === ROBOT ? state.columns.map((c) => c.up).filter(Boolean) : state.hands[seat]);

// Follow the first suit if you can.
export function playable(cards, trick) {
  if (!trick.length) return cards;
  const same = cards.filter((c) => suitOf(c) === suitOf(trick[0].card));
  return same.length ? same : cards;
}

function cardPower(card, lead) {
  if (suitOf(card) === 'rocket') return 100;
  if (suitOf(card) === lead) return 10;
  return 0;
}

export function winnerOf(trick) {
  const lead = suitOf(trick[0].card);
  const power = ({ card }) => rankOf(card) + cardPower(card, lead);
  return trick.reduce((best, play) => (power(play) > power(best) ? play : best)).seat;
}

// highest, lowest or only card of its color, or null
export function radioKind(hand, card) {
  const same = hand.filter((c) => suitOf(c) === suitOf(card)).map(rankOf);
  if (suitOf(card) === 'rocket' || !hand.includes(card)) return null;
  if (same.length === 1) return 'only';
  if (rankOf(card) === Math.max(...same)) return 'highest';
  if (rankOf(card) === Math.min(...same)) return 'lowest';
  return null;
}

function end(state, reason) {
  state.phase = 'over';
  state.won = reason === 'done';
  state.reason = reason;
}

const every = (list, fn) => list.every(fn);

function rightJob(played, last) {
  if (played <= 4) return 'first';
  if (last) return 'last';
  return undefined;
}

// The special rule of a mission. Returns why it failed, or null.
const isLast = (state) => state.tricks === 0; // the trick is already counted
const isRocket = (card) => suitOf(card) === 'rocket';

// The special rules. Each returns what went wrong, or something false.
const RULE_BROKEN = {
  nines: (state, { rank }) => rank === 9 && 'nine',
  rockets(state, { rank, cards, plan }) {
    const used = cards.filter(isRocket).length;
    return (used > 1 || (plan.order && used && rank !== state.rockets)) && 'rocket';
  },
  even(state, { winner, plan }) {
    const list = Object.values(state.score);
    if (Math.max(...list) - Math.min(...list) > 1) return 'even';
    return plan.ends && (state.played === 1 || isLast(state)) && winner !== state.captain && 'captain';
  },
  pink(state, { winner, cards }) {
    const owner = state.seats.find((id) => state.jobs[id] === 'pink');
    return cards.some((c) => suitOf(c) === 'pink') && winner !== owner && 'pink';
  },
};

// The same for the jobs that the captain gave out.
const JOB_BROKEN = {
  sick: (state, { job }) => job === 'sick' && 'sick',
  single: (state, { job, winner, winCard }) => job === 'single' && (state.score[winner] > 1 || isRocket(winCard)) && 'single',
  ends(state, { job, winCard }) {
    const now = state.played === 1 || isLast(state);
    return (now !== (job === 'ends') || (now && isRocket(winCard))) && 'ends';
  },
  start: (state, { job }) => job !== rightJob(state.played, isLast(state)) && 'start',
};

function broken(state, winner, winCard, cards) {
  const plan = MISSIONS[state.mission - 1];
  const trick = { winner, winCard, cards, plan, rank: rankOf(winCard), job: state.jobs[winner] };
  return RULE_BROKEN[plan.rule]?.(state, trick) || JOB_BROKEN[state.question]?.(state, trick) || null;
}

// A mission without tasks: is it done?
function complete(state) {
  const { rule } = MISSIONS[state.mission - 1];
  if (rule === 'one') return state.ones >= 1;
  if (rule === 'ones') return state.ones >= 2;
  if (rule === 'rockets') return state.rockets === 4;
  if (state.tricks) return false;
  return state.question !== 'single' || every(state.seats, (id) => state.jobs[id] !== 'single' || state.score[id] === 1);
}

function countTrick(state, winner, winCard) {
  state.lastTrick = { cards: state.trick, winner };
  state.trick = [];
  state.turn = winner;
  state.tricks -= 1;
  state.played += 1;
  state.score[winner] += 1;
  if (rankOf(winCard) === 1 && !isRocket(winCard)) state.ones += 1;
  if (isRocket(winCard)) state.rockets += 1;
  if (state.quiet) state.quiet -= 1;
  // Turn the robot's next cards over.
  for (const column of state.columns ?? []) {
    if (!column.up && column.down) Object.assign(column, { up: column.down, down: null });
  }
}

// Are the tasks done in the right order? `hit`: done now. `before`: how many were done before.
function inOrder({ tasks }, hit, before) {
  const now = before + hit.length;
  const fine = ({ token, done }) => {
    if (token === null) return true;
    if (token === 'last') return !done || now === tasks.length;
    // An arrow only has to wait for the arrows before it.
    if (typeof token === 'string') return !done || tasks.every((t) => t.done || !/^a\d$/.test(t.token) || t.token > token);
    return done ? !hit.some((t) => t.token === token) || token > before : token > now;
  };
  // A numbered task must not come too early either.
  const early = hit.some(({ token }) => typeof token === 'number' && token > now);
  return tasks.every(fine) && !early;
}

// Is the mission over after this trick? Returns the reason, or null.
function result(state, winner, winCard, cards) {
  const fail = broken(state, winner, winCard, cards);
  if (fail) return fail;
  const { tasks } = state;
  const before = tasks.filter((task) => task.done).length;
  const hit = tasks.filter((task) => !task.done && cards.includes(task.card));
  if (hit.some((task) => task.owner !== winner)) return 'wrong';
  hit.forEach((task) => { task.done = true; });
  if (!inOrder(state, hit, before)) return 'order';
  if (MISSIONS[state.mission - 1].rule === 'final' && state.tricks && hit.some((t) => t.token === 'last')) return 'final';
  if (tasks.length ? tasks.every((t) => t.done) : complete(state)) return 'done';
  return isLast(state) ? 'cards' : null;
}

function finishTrick(state, random) {
  const winner = winnerOf(state.trick);
  const cards = state.trick.map((play) => play.card);
  const winCard = state.trick.find((play) => play.seat === winner).card;
  countTrick(state, winner, winCard);
  const reason = result(state, winner, winCard, cards);
  if (reason) end(state, reason);
  else if (MISSIONS[state.mission - 1].rule === 'mix' && state.played === 1) mixHands(state, random);
}

// Everybody draws one card from the player to the right. The robot does not take part.
function mixHands(state, random) {
  const people = state.seats.filter((id) => id !== ROBOT);
  const drawn = people.map((id) => shuffle(state.hands[id], random)[0]);
  moveCards(state, people, drawn, 1);
}

function moveCards(state, people, cards, step) {
  people.forEach((id, i) => { state.hands[id] = state.hands[id].filter((c) => c !== cards[i]); });
  people.forEach((_, i) => state.hands[people[(i + step + people.length) % people.length]].push(cards[i]));
  people.forEach((id) => sortHand(state.hands[id]));
}

// Tasks must be shared out evenly. Who can take the next one?
export function canGet(state, seat) {
  const count = (id) => state.tasks.filter((t) => t.owner === id).length;
  const each = Math.floor(state.tasks.length / state.seats.length);
  const extra = state.tasks.length % state.seats.length;
  if (count(seat) < each) return true;
  return count(seat) === each && state.seats.filter((id) => count(id) > each).length < extra;
}

// Nothing was played or shown yet.
const fresh = (state) => state.phase === 'play' && !state.played && !state.trick.length && !Object.keys(state.radio).length;
export const canGive = (state) => fresh(state) && !state.given && state.seats.length === 5 && Boolean(MISSIONS[state.mission - 1].five);
export const canHelp = (state) => fresh(state) && !state.help;
// Who still has to answer the captain?
export const silentOnes = (state) => (state.question === 'silent' ? [] : state.seats.filter((id) => id !== ROBOT
  && !(id in state.answers) && (id !== state.captain || state.question === 'start')));

function moveToken(state, { a: from, b: to }) {
  const [a, b] = [state.tasks[from], state.tasks[to]];
  const free = MISSIONS[state.mission - 1].move === 'free';
  if (!a || !b || a === b || !a.token || Boolean(b.token) === free) return 'Pick two tasks.';
  [a.token, b.token] = [b.token, a.token];
  nextStep(state, 'tokens');
  return null;
}

function dealTask(state, who) {
  const { tasks } = state;
  if (!canGet(state, who)) return 'The tasks must be shared evenly.';
  tasks.find((t) => !t.owner).owner = who;
  state.answers = {};
  if (tasks.every((t) => t.owner)) nextStep(state, 'deal');
  return null;
}

// One player wins the first tricks, another one the last trick.
function pickStart(state, who) {
  if (state.jobs[who]) return 'Pick somebody else.';
  const first = !Object.values(state.jobs).includes('first');
  state.jobs[who] = first ? 'first' : 'last';
  if (!first) nextStep(state, 'ask');
  return null;
}

// The captain gives a job or a task to somebody.
function choose(state, who) {
  if (!state.seats.includes(who)) return 'Pick a player.';
  if (silentOnes(state).length) return 'First everybody answers.';
  if (state.phase === 'deal') return dealTask(state, who);
  if (state.question === 'start') return pickStart(state, who);
  if (who === state.captain) return 'Pick somebody else.';
  if (state.question === 'tasks') state.tasks.forEach((t) => { t.owner = who; });
  else state.jobs[who] = state.question;
  nextStep(state, 'ask');
  return null;
}

const CAPTAIN = {
  swap: (state, action) => (state.phase === 'tokens' ? moveToken(state, action) : 'Not now.'),
  keep(state) {
    if (state.phase !== 'tokens') return 'Not now.';
    nextStep(state, 'tokens');
    return null;
  },
  choose: (state, { seat }) => (['ask', 'deal'].includes(state.phase) ? choose(state, seat) : 'Not now.'),
};

// Moves that do not need the turn.
const ANYTIME = {
  answer(state, player, { say }) {
    const start = state.question === 'start';
    if (!['ask', 'deal'].includes(state.phase) || !silentOnes(state).includes(player)) return 'Not now.';
    if (!(start ? ['first', 'last', 'middle'] : [true, false]).includes(say)) return 'Unknown action.';
    state.answers[player] = say;
    return null;
  },
  help(state, player, { to }) {
    if (!canHelp(state)) return 'It is too late for that.';
    if (player !== state.captain) return 'Only the captain can do that.';
    if (!['left', 'right'].includes(to)) return 'Unknown action.';
    Object.assign(state, { help: to, phase: 'pass', pass: {} });
    return null;
  },
  pass(state, player, { card }) {
    if (state.phase !== 'pass') return 'Not now.';
    if (!state.hands[player].includes(card) || isRocket(card)) return 'Pick a card that is not a rocket.';
    state.pass[player] = card;
    const people = state.seats.filter((id) => id !== ROBOT);
    if (every(people, (id) => state.pass[id])) {
      moveCards(state, people, people.map((id) => state.pass[id]), state.help === 'left' ? 1 : -1);
      Object.assign(state, { phase: 'play', pass: {} });
    }
    return null;
  },
  give(state, player, { i, seat }) {
    const task = state.tasks[i];
    if (!canGive(state)) return 'It is too late for that.';
    if (task?.owner !== player || !state.seats.includes(seat) || seat === player) return 'Pick one of your own tasks.';
    task.owner = seat;
    state.given = true;
    return null;
  },
};

// Moves on the turn. The captain also moves for the robot, so the seat is not always the player.
const ON_TURN = {
  task(state, { i }) {
    const task = state.tasks[i];
    if (state.phase !== 'tasks' || !task || task.owner) return 'Pick an open task.';
    task.owner = state.turn;
    state.turn = after(state, state.turn);
    if (state.tasks.every((t) => t.owner)) nextStep(state, 'tasks');
    return null;
  },
  play(state, { card }, random) {
    if (state.phase !== 'play') return 'Not now.';
    const seat = state.turn;
    const cards = cardsOf(state, seat);
    if (!cards.includes(card)) return 'Pick one of the cards.';
    if (!playable(cards, state.trick).includes(card)) return `You must follow ${suitOf(state.trick[0].card)}.`;
    if (seat === ROBOT) state.columns.find((c) => c.up === card).up = null;
    else state.hands[seat] = state.hands[seat].filter((c) => c !== card);
    state.trick.push({ seat, card });
    if (state.trick.length === state.seats.length) finishTrick(state, random);
    else state.turn = after(state, seat);
    return null;
  },
};

function useRadio(state, player, card) {
  if (state.phase !== 'play' || state.trick.length) return 'Use the radio before a trick starts.';
  if (state.quiet || state.jobs[player] === 'silent') return 'There is no radio now.';
  if (state.radio[player]) return 'You used your radio in this mission.';
  const kind = radioKind(state.hands[player], card);
  if (!kind) return 'Show your highest, lowest or only card of a color. Rockets are not allowed.';
  state.radio[player] = { card, kind: state.dead ? null : kind };
  return null;
}

export function act(state, player, action, random = Math.random) {
  const { t } = action;
  if (!state.hands[player]) return 'You can join the next game.';
  if (t === 'radio') return useRadio(state, player, action.card);
  if (state.phase === 'over') return 'The mission is over.';
  if (Object.hasOwn(ANYTIME, t)) return ANYTIME[t](state, player, action);
  if (Object.hasOwn(CAPTAIN, t)) return player === state.captain ? CAPTAIN[t](state, action) : 'Only the captain can do that.';
  if (actorOf(state) !== player) return 'It is not your turn.';
  return Object.hasOwn(ON_TURN, t) ? ON_TURN[t](state, action, random) : 'Unknown action.';
}

export function viewFor(state, player) {
  const { hands, columns, pass, ...open } = state;
  // Some tasks stay face down until the captain has decided.
  const next = state.phase === 'deal' ? state.tasks.findIndex((t) => !t.owner) : -1;
  const hidden = (t, i) => (state.phase === 'ask' && state.question === 'tasks') || (state.phase === 'deal' && !t.owner && i !== next);
  return {
    ...open,
    tasks: state.tasks.map((t, i) => (hidden(t, i) ? { ...t, card: null } : t)),
    pass: Object.fromEntries(Object.keys(pass).map((id) => [id, id === player ? pass[id] : true])),
    hand: hands[player] ?? [],
    counts: Object.fromEntries(Object.entries(hands).map(([id, hand]) => [id, hand.length])),
    robot: columns?.map(({ up, down }) => ({ up, hidden: Boolean(down) })) ?? null,
  };
}
