// Mission Deep Sea: a computer player deals the unknown cards many times, plays the
// rest of the mission in its head and counts wins. It uses the memory of The Crew.
import { deal, watch as remember } from '../crew/bot.js';
import { ROBOT, actorOf, canPass, canTake, isFree, planOf, play, playable, radioKind, rankOf, scoreOf, silentOnes, sonarError, suitOf, winnerOf } from './rules.js';
import { isIn, statusOf } from './tasks.js';

export const LOOK = { deals: 50, ms: 260, tries: 16 };
const robotOf = (view) => view.robot?.map((c) => c.up).filter(Boolean) ?? [];
const cardsAt = (state, seat) => (seat === ROBOT ? state.columns.map((c) => c.up).filter(Boolean) : state.hands[seat]);

export function watch(view, me, memory) {
  remember({ ...view, played: view.log.length }, me, memory);
}

function captainValue(arg, gap) {
  if (arg === 'more') {
    if (gap > 2) return 0;
    return 2;
  }
  if (arg === 'fewer') return -2;
  return -Math.sign(gap) * 2;
}

function tricksValue(won, arg, state) {
  if (won < arg) {
    if (state.tricks <= arg - won + 2) return 3;
    return 0.6;
  }
  return -6;
}

function guessValue(guess, won, state) {
  if (typeof guess !== 'number') return 0;
  if (won < guess) {
    if (state.tricks <= guess - won + 2) return 3;
    return 1;
  }
  return -6;
}

function placeValue(must, arg) {
  if (must) return 8;
  if (arg.only) return -6;
  return 0;
}

function rowValue(won, arg) {
  if (won && won < arg) return 8;
  if (won) return -6;
  return 0.5;
}

// How much does the owner like to win this trick? Above 0: yes.
function lean(task, state, cards) {
  const { kind, arg, owner, guess } = task;
  const won = scoreOf(state, owner);
  const count = (list) => cards.filter((c) => list.some((what) => isIn(c, what))).length;
  const named = (o) => Object.keys(o).map((k) => (/^\d$/.test(k) ? Number(k) : k));
  switch (kind) {
    case 'win': return count(arg) * 6;
    case 'none': return -count(arg) * 2 - 0.2;
    case 'captain': {
      const gap = won - scoreOf(state, state.captain);
      return captainValue(arg, gap);
    }
    case 'tricks': return tricksValue(won, arg, state);
    case 'guess': return guessValue(guess, won, state);
    case 'notfirst': return state.log.length < arg ? -6 : 0;
    case 'place': {
      const i = state.log.length;
      const must = i < (arg.first ?? 0) || state.tricks <= (arg.last ?? 0);
      return placeValue(must, arg);
    }
    case 'row': return state.log.at(-1)?.winner === owner ? 4 : 1;
    case 'onlyrow': return rowValue(won, arg);
    case 'norow': return state.log.at(-1)?.winner === owner ? -6 : 0;
    case 'most': return arg === 'all' ? 3 : 2;
    case 'fewest': return -2;
    case 'exact': return count(named(arg)) * 1.5 - 0.2;
    case 'least': return count(named(arg)) * 2 + 0.2;
    case 'onlysub': return cards.includes(`rocket-${arg}`) ? 6 : 0;
    case 'equal': return count(arg) * 0.6;
    case 'more': return count([arg[0]]) * 1.5 - count([arg[1]]) * 1.5;
    case 'color': return 1.5;
    default: return 0.3;
  }
}

// The state after this trick, as far as the tasks need it.
const afterTrick = (state, trick, winner) => ({
  ...state,
  tricks: state.tricks - 1,
  log: [...state.log, { winner, card: trick.find((p) => p.seat === winner).card, cards: trick.map((p) => p.card), lead: trick[0].seat }],
});

// A simple way to play, for everybody in the simulation.
function simple(state, seat, cards, random) {
  const { trick } = state;
  if (cards.length === 1) return cards[0];
  const last = trick.length === state.seats.length - 1;
  const open = state.tasks.filter((t) => t.state === 'open');
  const top = trick.length ? winnerOf(trick) : null;
  const table = { state, seat, trick, last, before: trick.find((p) => p.seat === top) };
  const rated = cards.map((card) => ({ card, value: rateCard(table, open, card, random) }));
  return rated.reduce((best, x) => (x.value > best.value ? x : best)).card;
}

// How good is this card for all open tasks and for the rule of the mission?
function rateCard(table, open, card, random) {
  const { state, seat, trick, last } = table;
  const next = [...trick, { seat, card }];
  const winner = winnerOf(next);
  const list = next.map((p) => p.card);
  const play = { ...table, card, next, winner, list, after: last ? afterTrick(state, next, winner) : null };
  let value = random() * 0.6 - (suitOf(card) === 'rocket' ? 0.8 : 0);
  for (const t of open) value = rateTask(value, t, play);
  if (!open.some((t) => t.owner === seat)) value -= rankOf(card) * (winner === seat ? 0.08 : 0.02);
  const { rule } = planOf(state);
  return rule ? value + special(state, rule, seat, card, winner, list) : value;
}

// The owner wins right now with the number that the task needs. Do not take it away.
const takesAway = (t, { seat, winner, before }) => t.kind === 'with' && t.owner !== seat && winner === seat
  && before?.seat === t.owner && isIn(before.card, t.arg[0]);

// Adds what this card means for one task.
function rateTask(start, t, play) {
  const { state, seat, winner, list, last, after } = play;
  let value = takesAway(t, play) ? start - 10 : start;
  const now = after ? statusOf(t, after) : 'open';
  if (now !== 'open') return value + (now === 'done' ? 12 : -30);
  const like = lean(t, state, list);
  // Others may still win this trick. So it counts less if somebody plays after me.
  value += (winner === t.owner ? like : -like * 0.5) * (last ? 1 : 0.6);
  if (t.owner === seat) value += rankValue(like, play);
  return value - (RISKS[t.kind]?.(t, play) ? RISK_COST[t.kind] : 0);
}

// I like the trick, but I cannot win it: stay low. Else get rid of high cards.
function rankValue(like, { seat, card, winner, last }) {
  if (winner !== seat) return like > 0 ? -rankOf(card) * 0.05 : rankOf(card) * 0.12;
  return last ? 0 : Math.sign(like) * rankOf(card) * 0.12;
}

// The card of this task lies here, and the owner does not win it.
const givesAway = (t, { last, list, next, winner }) => !last && winner !== t.owner && next.some((p) => p.seat === t.owner)
  && list.some((c) => [t.arg].flat().some((what) => isIn(c, what)));

// Is this card bad for the task?
const RISKS = {
  lead: (t, { seat, card, trick }) => t.owner === seat && !trick.length && t.arg.some((what) => isIn(card, what)),
  bysub: givesAway,
  win: givesAway,
  with: (t, { seat, card, winner }) => t.owner === seat && isIn(card, t.arg[0]) && winner !== seat,
  final: (t, { state, card }) => card === t.arg && state.tricks > 1,
};
const RISK_COST = { lead: 30, bysub: 12, win: 12, with: 2, final: 20 };

function openValue(state, card) {
  if (!state.trick.length && ['pink', 'rocket'].includes(suitOf(card))) return -30;
  if (['pink', 'rocket'].includes(suitOf(card))) return 4;
  return 0;
}

function special(state, rule, seat, card, winner, list) {
  if (rule === 'open') return openValue(state, card);
  if (rule === 'yellow') return card === 'yellow-5' && state.tricks > 1 ? -30 : 0;
  if (rule === 'leader') return leaderValue(state, seat, card, winner);
  const n = rule === 'nines' ? 9 : 1;
  if (!list.some((c) => isIn(c, n))) return 0;
  const has = (id) => state.log.filter((t) => t.winner === id).flatMap((t) => t.cards).filter((c) => isIn(c, n)).length;
  return has(winner) > Math.min(...state.seats.map(has)) ? -10 : 2;
}

// The winner of the first trick must stay in front.
function leaderValue({ log }, seat, card, winner) {
  if (!log.length) return winner === seat ? rankOf(card) * 0.2 : 0;
  const leader = log[0].winner;
  return (winner === leader ? 3 : -2) * (seat === leader ? 1.5 : 1);
}

function copyOf(world) {
  return { ...world, hands: { ...world.hands }, columns: world.columns?.map((c) => ({ ...c })) ?? null, tasks: world.tasks.map((t) => ({ ...t })), log: [...world.log], trick: [...world.trick] };
}

function finish(state, random) {
  while (state.phase === 'play') {
    const cards = cardsAt(state, state.turn);
    if (!cards?.length) break;
    play(state, state.turn, simple(state, state.turn, playable(cards, state.trick), random));
  }
  if (state.won) return 1;
  const done = state.tasks.filter((t) => t.state === 'done').length;
  return (done / Math.max(1, state.tasks.length) + state.log.length / (state.log.length + state.tricks)) * 0.1;
}

// The chance that this seat can do these tasks, from what I know.
function chance(view, me, seat, tasks, memory, random, tries = LOOK.tries) {
  let sum = 0;
  for (let n = 0; n < tries; n++) {
    const world = deal(view, me, memory, random);
    Object.assign(world, { phase: 'play', turn: view.captain, trick: [], tasks: tasks.map((t) => ({ ...t, owner: seat, state: 'open' })) });
    sum += finish(world, random) >= 1 ? 1 : 0;
  }
  return sum / tries;
}

function winChance(id, me, all, view) {
  if (id === me || id === ROBOT) return all(id);
  if (view.answers[id]) return 0.55;
  return 0.1;
}

function cardWords(view, percent, random) {
  if (view.trick.length || percent > 97 || random() < 0.5) return null;
  if (percent < 50) return ['This is a hard one. Our chance is about {0} %.', percent];
  return ['I guess we make it with {0} %.', percent];
}

const NOT_EASY = ['None of these tasks is easy for this hand.'];
const byValue = (a, b) => b.value - a.value;
const withPlace = (view) => view.tasks.map((t, i) => ({ t, i }));

function talk({ view, me, rate, random }) {
  const plan = planOf(view);
  const all = (seat) => rate(seat, plan.give === 'two' ? view.tasks.slice(0, 1) : view.tasks, 16);
  const silent = silentOnes(view);
  if (silent.includes(me)) return { action: { t: 'answer', say: all(me) > 0.35 } };
  if (me !== view.captain || silent.length) return null;
  const [best] = view.seats.filter((id) => !view.takers.includes(id))
    .map((id) => ({ id, value: winChance(id, me, all, view) + random() * 0.02 })).sort(byValue);
  return { action: { t: 'choose', seat: best.id }, say: ['I decide by your answers.'] };
}

// Gives away a card in the middle. High and low cards are useful.
function passCard({ view, me }) {
  if (view.pass[me]) return null;
  const need = view.tasks.filter((t) => t.owner === me && t.kind === 'win').flatMap((t) => t.arg);
  const needed = (card) => need.some((w) => isIn(card, w));
  const [card] = view.hand.filter((c) => suitOf(c) !== 'rocket')
    .sort((a, b) => needed(a) - needed(b) || Math.abs(rankOf(a) - 5) - Math.abs(rankOf(b) - 5));
  return { action: { t: 'pass', card } };
}

// Takes the best open task. Who has the fewest tasks goes first.
function takeFreely({ view, me, rate }) {
  const open = withPlace(view).filter(({ t }) => !t.owner);
  if (!open.length) return me === view.captain ? { action: { t: 'start' } } : null;
  const has = (id) => view.tasks.filter((t) => t.owner === id).length;
  const people = view.seats.filter((id) => id !== ROBOT && open.some(({ t }) => canTake(view, id, t)));
  if (!people.includes(me) || people.some((id) => has(id) < has(me))) return null;
  const [best] = open.filter(({ t }) => canTake(view, me, t)).map(({ t, i }) => ({ i, value: rate(me, [t]) })).sort(byValue);
  return { action: { t: 'task', i: best.i } };
}

// The sonar: show a card that somebody needs, before a trick.
function useSonar({ view, me }) {
  if (view.phase !== 'play' || sonarError(view, me)) return null;
  const need = view.tasks.filter((t) => t.state === 'open' && t.owner !== me && ['win', 'bysub', 'final'].includes(t.kind)).flatMap((t) => t.arg);
  const card = view.hand.find((c) => need.some((what) => isIn(c, what)) && radioKind(view.hand, c));
  return card ? { action: { t: 'radio', card }, say: ['I use my sonar now, because this card matters for a task.'] } : null;
}

// What to do on the turn.
const ON_TURN = {
  tasks({ view, rate }) {
    const seat = view.turn;
    const own = view.tasks.filter((t) => t.owner === seat);
    const [best] = withPlace(view).filter(({ t }) => canTake(view, seat, t)).map(({ t, i }) => ({ i, value: rate(seat, [...own, t]) })).sort(byValue);
    if (!best || (canPass(view) && best.value < 0.35)) return { action: { t: 'skip' }, say: NOT_EASY };
    return { action: { t: 'task', i: best.i }, say: best.value < 0.25 ? NOT_EASY : null };
  },
  guess({ view, rate, random }) {
    const task = view.tasks.find((t) => t.kind === 'guess' && t.guess === null);
    const [top] = [0, 1, 2, 3, 4, 5, 6].map((n) => ({ n, value: rate(view.turn, [{ ...task, guess: n }], 24) + random() * 0.01 })).sort(byValue);
    return { action: { t: 'guess', n: top.n } };
  },
  play: playCard,
};

// Plays many possible deals to the end and takes the card that wins most.
function playCard({ view, me, memory, random }) {
  const seat = view.turn;
  const legal = playable(seat === ROBOT ? robotOf(view) : view.hand, view.trick);
  if (legal.length === 1) return { action: { t: 'play', card: legal[0] } };
  const sum = legal.map(() => 0);
  const stop = Date.now() + LOOK.ms;
  let deals = 0;
  while (deals < LOOK.deals && (deals < 3 || Date.now() < stop)) {
    const world = deal(view, me, memory, random);
    deals += 1;
    legal.forEach((card, i) => {
      const state = copyOf(world);
      play(state, seat, card);
      sum[i] += finish(state, random);
    });
  }
  const rated = legal.map((card, i) => ({ card, value: sum[i] / deals + (suitOf(card) === 'rocket' ? -0.01 : 0) })).sort(byValue);
  const percent = Math.min(99, Math.round(rated[0].value * 100));
  return {
    action: { t: 'play', card: rated[0].card },
    say: cardWords(view, percent, random),
  };
}

export function think(view, me, { memory, random = Math.random }) {
  if (!Object.hasOwn(view.counts, me) || view.phase === 'over') return null;
  if (!memory.gone) watch(view, me, memory);
  const seat = { view, me, memory, random, rate: (id, tasks, tries) => chance(view, me, id, tasks, memory, random, tries) };
  if (view.phase === 'ask') return talk(seat);
  if (view.phase === 'pass') return passCard(seat);
  if (view.phase === 'tasks' && isFree(view)) return takeFreely(seat);
  const sonar = useSonar(seat);
  if (sonar) return sonar;
  return actorOf(view) === me && Object.hasOwn(ON_TURN, view.phase) ? ON_TURN[view.phase](seat) : null;
}
