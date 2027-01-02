// The Crew: Mission Deep Sea. The cards work like in The Crew, so its code is used here.
// Submarines are called 'rocket' in the code. The tasks are in tasks.js.
import { shuffle } from '../shared/random.js';
import { DECK, ROBOT, playable, radioKind, rankOf, suitOf, winnerOf } from '../crew/rules.js';
import { TASKS, statusOf } from './tasks.js';

export { DECK, ROBOT, playable, radioKind, rankOf, suitOf, winnerOf };
const CAPTAIN_CARD = 'rocket-4';

// level: the sum of the tasks. give: who gets the tasks ('crew': one player takes all,
// 'captain': the captain or one player, 'two': two players share them, 'free': all as they like).
// sonar: 'currents' (only a card), 'rapture' (few for all), 'terrain' (chance), 'none'.
// limit: seconds, or the other rule in `else`. rule: see `broken`.
export const MISSIONS = [
  { level: 1 }, { level: 2 }, { level: 4 }, { level: 4 }, { level: 5 },
  { level: 5, give: 'crew' }, { level: 6 }, { rule: 'nines' }, { level: 7, sonar: 'currents' }, { level: 4, give: 'captain' },
  { level: 8, sonar: 'rapture' }, { rule: 'open' }, { level: 5, give: 'captain' },
  { level: 5, give: 'crew', limit: 210, else: { sonar: 'currents' } }, { level: 6, give: 'crew', limit: 180, else: { sonar: 'rapture' } },
  { level: 6, give: 'crew', limit: 150, else: { sonar: 'none' } },
  { level: 9, give: 'free' }, { level: 9 }, { level: 9, hard: true }, { level: 10, sonar: 'terrain', rule: 'ones' },
  { sonar: 'terrain', rule: 'ones' }, { level: 11, sonar: 'terrain' }, { sonar: 'terrain', rule: 'leader', quiet: 1 }, { level: 12, sonar: 'terrain' },
  { level: 12, sonar: 'terrain', rest: true }, { level: 10, sonar: 'terrain', give: 'two', limit: 300, else: { level: 12 } },
  { sonar: 'terrain', rule: 'yellow' }, { level: 14, give: 'free' }, { level: 15, give: 'free' }, { level: 16, give: 'free' }, { level: 17, give: 'free' },
  { fixed: [['tricks', 0], ['onlyrow', 3], ['row', 2], ['place', { first: 1, last: 1 }]] },
  ...[18, 19, 20, 21, 22, 23].map((level) => ({ level, dive: true })),
];
// A mission with a time limit has another rule if you play without a clock.
export function planOf({ mission, timed }) {
  const { limit, else: other, ...plan } = MISSIONS[mission - 1];
  return timed && limit ? { ...plan, limit } : { ...plan, ...other };
}

const ORDER = ['pink', 'blue', 'green', 'yellow', 'rocket'];
const sortHand = (cards) => cards.sort((a, b) => ORDER.indexOf(suitOf(a)) - ORDER.indexOf(suitOf(b)) || rankOf(a) - rankOf(b));
export const levelOf = (task, seats) => TASKS[task.id].level[seats - 3];

// Draws tasks until the sum is right. Too big ones go away.
function drawTasks(plan, seats, random) {
  if (plan.fixed) return plan.fixed.map(([kind, arg]) => TASKS.find((t) => t.kind === kind && JSON.stringify(t.arg) === JSON.stringify(arg)));
  // If the captain may get all tasks, no task may compare with the captain.
  const fits = (t) => !(['crew', 'captain', 'two'].includes(plan.give) && t.kind === 'captain');
  for (;;) {
    let left = plan.level ?? 0;
    const list = [];
    for (const task of shuffle(TASKS.filter(fits), random)) {
      const size = task.level[seats - 3];
      if (size <= left && !list.some((other) => clash(other, task))) { list.push(task); left -= size; }
      if (!left) return list;
    }
  }
}

function cardsNeeded(kind, arg, what) {
  if (kind === 'exact' || kind === 'least') return arg[what] ?? 0;
  if (kind === 'win' && arg.includes(what)) return 4;
  return 0;
}

// Two tasks that can never both be done, no matter who takes them.
// There are only four submarines and four cards of each number, and one can hold them only once.
const needs = ({ kind, arg }, what) => cardsNeeded(kind, arg, what);

function clash(a, b) {
  return ['rocket', 9].some((what) => needs(a, what) && needs(b, what) && needs(a, what) + needs(b, what) > 4 && [a, b].some((t) => t.kind === 'exact'));
}

function deal(players, random) {
  const hands = Object.fromEntries(players.map((id) => [id, []]));
  let columns = null;
  let deck = shuffle(DECK, random);
  if (players.length === 2) {
    const cards = deck.filter((c) => c !== CAPTAIN_CARD).slice(0, 14);
    deck = deck.filter((c) => !cards.includes(c));
    columns = Array.from({ length: 7 }, (_, i) => ({ up: cards[2 * i], down: cards[2 * i + 1] }));
  }
  deck.forEach((card, i) => hands[players[i % players.length]].push(card));
  players.forEach((id) => sortHand(hands[id]));
  return { hands, columns };
}

function isTooHard(kind, has, arg) {
  if (kind === 'onlysub') return has(arg, 4) || has(1, 2, 3);
  if (kind === 'exact' && arg.rocket) {
    if (arg.rocket === 2) return has(2, 3, 4);
    return has(1, 2, 3, 4);
  }
  return false;
}

// Some submarine tasks are impossible if one hand has too many of them.
function badDeal({ hands, columns }, tasks) {
  const all = [...Object.values(hands), ...(columns ? [columns.flatMap((c) => [c.up, c.down])] : [])];
  const has = (...list) => all.some((hand) => list.every((n) => hand.includes(`rocket-${n}`)));
  return tasks.some(({ kind, arg }) => isTooHard(kind, has, arg));
}

function sonarFor(plan, dice) {
  if (plan.sonar === 'terrain') {
    if (dice < 4) return 'normal';
    if (dice < 7) return 'currents';
    return 'rapture';
  }
  return plan.sonar ?? 'normal';
}

export function newGame({ players, mission = 1, timed = false, random = Math.random }) {
  const seats = [...players, ...(players.length === 2 ? [ROBOT] : [])];
  const plan = planOf({ mission, timed });
  const tasks = drawTasks(plan, seats.length, random);
  let cards = deal(players, random);
  while (badDeal(cards, tasks)) cards = deal(players, random);
  const { hands, columns } = cards;
  const captain = players.find((id) => hands[id].includes(CAPTAIN_CARD));
  const dice = 1 + Math.floor(random() * 9);
  const sonar = sonarFor(plan, dice);
  const state = {
    mission, timed, seats, hands, columns, captain,
    tasks: tasks.map(({ id, kind, arg }) => ({ id, kind, arg, owner: null, state: 'open', guess: null })),
    turn: captain,
    phase: 'play', // ask (who takes all?), tasks, guess (how many tricks?), pass (a card), play, over
    answers: {}, // seat -> would take all tasks
    takers: [], // the players who take the tasks, if not all
    help: null, pass: {},
    trick: [], lastTrick: null,
    log: [], // all tricks, see tasks.js
    tricks: columns ? 13 : Math.floor(DECK.length / seats.length), // tricks left
    sonar, spare: sonar === 'rapture' ? seats.length - 2 : null, // sonars for all
    early: false, // sonar only before the first trick
    radio: {}, // seat -> { card, kind }
    until: null, // the clock
    won: false, reason: null,
  };
  if (plan.hard) {
    const open = state.tasks.filter((t) => t.kind !== 'captain');
    const top = open.sort((a, b) => levelOf(b, seats.length) - levelOf(a, seats.length))[0];
    top.owner = captain;
    state.turn = after(state, captain);
  }
  if (plan.rest) state.turn = after(state, captain);
  if (plan.give && plan.give !== 'free') state.phase = 'ask';
  else if (state.tasks.some((t) => !t.owner)) state.phase = 'tasks';
  state.first = state.turn; // who took the first task of this round
  return state;
}

const after = (state, seat) => state.seats[(state.seats.indexOf(seat) + 1) % state.seats.length];
export const actorOf = (state) => (state.turn === ROBOT ? state.captain : state.turn);
const cardsOf = (state, seat) => (seat === ROBOT ? state.columns.map((c) => c.up).filter(Boolean) : state.hands[seat]);
export const scoreOf = (state, seat) => state.log.filter((t) => t.winner === seat).length;
export const isFree = (state) => planOf(state).give === 'free';

function end(state, reason) { Object.assign(state, { phase: 'over', won: reason === 'done', reason }); }

// ---- Before the first trick ----

// The next one who takes a task.
const takes = (state, seat) => (state.takers.length ? state.takers.includes(seat) : !(planOf(state).rest && seat === state.captain));

function nextTaker(state) {
  do { state.turn = after(state, state.turn); } while (!takes(state, state.turn));
}
// Can this seat have this task?
export const canTake = (state, seat, task) => !task.owner && !(task.kind === 'captain' && seat === state.captain);
// You may pass if the others can still take all tasks in this round.
export function canPass(state) {
  if (state.phase !== 'tasks' || isFree(state) || state.takers.length) return false;
  const open = state.tasks.filter((t) => !t.owner);
  if (!open.some((t) => canTake(state, state.turn, t))) return true;
  let later = 0;
  for (let id = after(state, state.turn); id !== state.first; id = after(state, id)) if (takes(state, id) && open.some((t) => canTake(state, id, t))) later += 1;
  return open.length <= later;
}

function startPlay(state, now) {
  const guess = state.tasks.find((t) => t.kind === 'guess' && t.guess === null);
  if (guess) { Object.assign(state, { phase: 'guess', turn: guess.owner }); return; }
  Object.assign(state, { phase: 'play', turn: state.captain });
  const { limit } = planOf(state);
  if (limit) state.until = now + limit * 1000;
}

// Who still has to say yes or no? The captain decides then.
export const silentOnes = (state) => (state.phase === 'ask' ? state.seats.filter((id) => id !== ROBOT && id !== state.captain && !(id in state.answers)) : []);
const fresh = (state) => state.phase === 'play' && !state.log.length && !state.trick.length && !Object.keys(state.radio).length;
export const canHelp = (state) => fresh(state) && !state.help;

// Why can this player not use the sonar now? null: it works.
export function sonarError(state, player) {
  if (state.phase !== 'play' || state.trick.length) return 'Use the sonar before a trick starts.';
  if (state.radio[player]) return 'You used your sonar in this mission.';
  if (state.sonar === 'none' || state.log.length < (planOf(state).quiet ?? 0) || (state.early && state.log.length)) return 'There is no sonar now.';
  if (state.spare === 0) return 'All sonars are used.';
  return null;
}

// ---- Tricks ----

const gap = (state, rank) => {
  const list = state.seats.map((id) => state.log.filter((t) => t.winner === id).flatMap((t) => t.cards).filter((c) => rankOf(c) === rank && suitOf(c) !== 'rocket').length);
  return Math.max(...list) - Math.min(...list);
};
// The special rule of a mission: why it failed, or null.
function broken(state) {
  const { rule } = planOf(state);
  const last = state.log.at(-1);
  if (rule === 'nines' && gap(state, 9) > 1) return 'nines';
  if (rule === 'ones' && gap(state, 1) > 1) return 'ones';
  if (rule === 'open' && ['pink', 'rocket'].includes(suitOf(last.cards[0]))) return 'open';
  if (rule === 'leader') {
    const top = state.log[0].winner;
    if (state.seats.some((id) => id !== top && scoreOf(state, id) >= scoreOf(state, top))) return 'leader';
  }
  if (rule === 'yellow' && last.cards.includes('yellow-5') && (state.tricks || last.cards.at(-1) !== 'yellow-5')) return 'yellow';
  return null;
}

function finishTrick(state) {
  const { trick } = state;
  const winner = winnerOf(trick);
  state.log.push({ winner, card: trick.find((p) => p.seat === winner).card, cards: trick.map((p) => p.card), lead: trick[0].seat });
  state.lastTrick = { cards: trick, winner };
  state.trick = [];
  state.turn = winner;
  state.tricks -= 1;
  for (const column of state.columns ?? []) if (!column.up && column.down) Object.assign(column, { up: column.down, down: null });
  const fail = broken(state);
  if (fail) return end(state, fail);
  for (const task of state.tasks) if (task.state === 'open') task.state = statusOf(task, state);
  if (state.tasks.some((t) => t.state === 'failed')) return end(state, 'task');
  const { rule } = planOf(state);
  if (state.tasks.every((t) => t.state === 'done') && (!rule || !state.tricks)) return end(state, rule === 'yellow' && !state.log.at(-1).cards.includes('yellow-5') ? 'yellow' : 'done');
  if (!state.tricks) end(state, 'task');
}

export function play(state, seat, card) {
  if (seat === ROBOT) state.columns.find((c) => c.up === card).up = null;
  else state.hands[seat] = state.hands[seat].filter((c) => c !== card);
  state.trick.push({ seat, card });
  if (state.trick.length === state.seats.length) finishTrick(state);
  else state.turn = after(state, seat);
}

const late = (state, now) => state.phase === 'play' && state.until !== null && now >= state.until;

function useSonar(state, player, card) {
  const why = sonarError(state, player);
  if (why) return why;
  const kind = radioKind(state.hands[player], card);
  if (!kind) return 'Show your highest, lowest or only card of a color. Submarines are not allowed.';
  state.radio[player] = { card, kind: state.sonar === 'currents' ? null : kind };
  if (state.spare !== null) state.spare -= 1;
  return null;
}

// The captain says who takes the tasks.
function choose(state, seat, now) {
  if (silentOnes(state).length) return 'First everybody answers.';
  if (!state.seats.includes(seat) || state.takers.includes(seat)) return 'Pick a player.';
  const { give } = planOf(state);
  state.takers.push(seat);
  if (give !== 'two') {
    state.early = give === 'captain' && seat !== state.captain;
    state.tasks.forEach((t) => { t.owner = seat; });
    startPlay(state, now);
  } else if (state.takers.length === 2) {
    state.phase = 'tasks';
    if (!takes(state, state.turn)) nextTaker(state);
  }
  return null;
}

// Everybody has picked a card: they go to the neighbors.
function passCards(state, people) {
  const step = state.help === 'left' ? 1 : -1;
  people.forEach((id) => { state.hands[id] = state.hands[id].filter((c) => c !== state.pass[id]); });
  people.forEach((id, i) => state.hands[people[(i + step + people.length) % people.length]].push(state.pass[id]));
  people.forEach((id) => sortHand(state.hands[id]));
  Object.assign(state, { phase: 'play', pass: {} });
}

// Moves that do not need the turn.
const ANYTIME = {
  time: () => null,
  radio: (state, player, { card }) => useSonar(state, player, card),
  answer(state, player, { say }) {
    if (!silentOnes(state).includes(player) || typeof say !== 'boolean') return 'Not now.';
    state.answers[player] = say;
    return null;
  },
  choose(state, player, { seat }, now) {
    if (state.phase !== 'ask') return 'Not now.';
    return player === state.captain ? choose(state, seat, now) : 'Only the captain can do that.';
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
    if (!state.hands[player].includes(card) || suitOf(card) === 'rocket') return 'Pick a card that is not a submarine.';
    state.pass[player] = card;
    const people = state.seats.filter((id) => id !== ROBOT);
    if (people.every((id) => state.pass[id])) passCards(state, people);
    return null;
  },
};

// All take tasks as they like. The captain starts when everybody is fine with it.
const FREE = {
  start(state, player, a, now) {
    if (player !== state.captain) return 'Only the captain can do that.';
    if (state.tasks.some((t) => !t.owner)) return 'First take all tasks.';
    startPlay(state, now);
    return null;
  },
  task(state, player, { i, robot }) {
    const task = state.tasks[i];
    const seat = robot && player === state.captain && state.columns ? ROBOT : player;
    if (!task || !canTake(state, seat, task)) return 'Pick an open task.';
    task.owner = seat;
    return null;
  },
  back(state, player, { i }) {
    const task = state.tasks[i];
    const mine = task?.owner && (task.owner === player || (task.owner === ROBOT && player === state.captain));
    if (!mine) return 'Pick an open task.';
    task.owner = null;
    return null;
  },
};

// Starts the mission when all tasks have an owner. Else the next one takes a task.
function afterTask(state, now) {
  if (state.tasks.every((t) => t.owner)) startPlay(state, now);
  else nextTaker(state);
  return null;
}

// Moves on the turn. The captain also moves for the robot.
const ON_TURN = {
  task(state, { i }, now) {
    const task = state.tasks[i];
    if (state.phase !== 'tasks') return 'Not now.';
    if (!task || task.owner) return 'Pick an open task.';
    if (!canTake(state, state.turn, task)) return 'The captain cannot take this task.';
    task.owner = state.turn;
    return afterTask(state, now);
  },
  skip(state, a, now) {
    if (state.phase !== 'tasks') return 'Not now.';
    return canPass(state) ? afterTask(state, now) : 'You must take a task.';
  },
  guess(state, { n }, now) {
    if (state.phase !== 'guess') return 'Not now.';
    if (!Number.isInteger(n) || n < 0 || n > state.tricks) return 'Pick a number.';
    state.tasks.find((t) => t.kind === 'guess' && t.guess === null).guess = n;
    startPlay(state, now);
    return null;
  },
  play(state, { card }) {
    if (state.phase !== 'play') return 'Not now.';
    const cards = cardsOf(state, state.turn);
    if (!cards.includes(card)) return 'Pick one of the cards.';
    if (!playable(cards, state.trick).includes(card)) return 'You must follow the color.';
    play(state, state.turn, card);
    return null;
  },
};

export function act(state, player, a, random = Math.random, now = Date.now()) {
  if (!state.hands[player]) return 'You can join the next game.';
  if (state.phase === 'over') return a.t === 'time' ? null : 'The mission is over.';
  if (late(state, now)) { end(state, 'time'); return null; }
  if (Object.hasOwn(ANYTIME, a.t)) return ANYTIME[a.t](state, player, a, now);
  if (isFree(state) && state.phase === 'tasks') return Object.hasOwn(FREE, a.t) ? FREE[a.t](state, player, a, now) : 'Pick an open task.';
  if (actorOf(state) !== player) return 'It is not your turn.';
  return Object.hasOwn(ON_TURN, a.t) ? ON_TURN[a.t](state, a, now) : 'Unknown action.';
}

export function viewFor(state, player, now = Date.now()) {
  const { hands, columns, pass, until, ...open } = state;
  const mine = (t) => t.owner === player || (t.owner === ROBOT && player === state.captain);
  return {
    ...open,
    left: until !== null && state.phase === 'play' ? Math.max(0, until - now) : null,
    // A secret number stays secret. But all see that it is there.
    tasks: state.tasks.map((t) => (t.guess !== null && t.arg === 'secret' && !mine(t) && state.phase !== 'over' ? { ...t, guess: '?' } : t)),
    pass: Object.fromEntries(Object.keys(pass).map((id) => [id, id === player ? pass[id] : true])),
    hand: hands[player] ?? [],
    counts: Object.fromEntries(Object.entries(hands).map(([id, hand]) => [id, hand.length])),
    robot: columns?.map(({ up, down }) => ({ up, hidden: Boolean(down) })) ?? null,
  };
}
