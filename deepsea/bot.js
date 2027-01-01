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

// A simple way to play, for everybody in the simulation.
function simple(state, seat, cards, random) {
  const { trick } = state;
  if (cards.length === 1) return cards[0];
  const last = trick.length === state.seats.length - 1;
  const open = state.tasks.filter((t) => t.state === 'open');
  const { rule } = planOf(state);
  const mine = open.filter((t) => t.owner === seat);
  const top = trick.length ? winnerOf(trick) : null;
  const before = trick.find((p) => p.seat === top);
  let best = null;
  for (const card of cards) {
    const next = [...trick, { seat, card }];
    const winner = winnerOf(next);
    const list = next.map((p) => p.card);
    let value = random() * 0.6 - (suitOf(card) === 'rocket' ? 0.8 : 0);
    const after = last ? { ...state, tricks: state.tricks - 1, log: [...state.log, { winner, card: next.find((p) => p.seat === winner).card, cards: list, lead: next[0].seat }] } : null;
    for (const t of open) {
      // The owner wins right now with the number that the task needs. Do not take it away.
      if (t.kind === 'with' && t.owner !== seat && winner === seat && before && before.seat === t.owner && isIn(before.card, t.arg[0])) value -= 10;
      if (after) {
        const now = statusOf(t, after);
        if (now !== 'open') { value += now === 'done' ? 12 : -30; continue; }
      }
      const like = lean(t, state, list);
      // Others may still win this trick. So it counts less if somebody plays after me.
      const sure = last ? 1 : 0.6;
      value += (winner === t.owner ? like : -like * 0.5) * sure;
      // I like the trick, but I cannot win it: stay low. Else get rid of high cards.
      if (t.owner === seat && winner !== seat) value += like > 0 ? -rankOf(card) * 0.05 : rankOf(card) * 0.12;
      if (t.owner === seat && winner === seat && !last) value += Math.sign(like) * rankOf(card) * 0.12;
      if (t.kind === 'lead' && t.owner === seat && !trick.length && t.arg.some((what) => isIn(card, what))) value -= 30;
      if ((t.kind === 'bysub' || t.kind === 'win') && !last && list.some((c) => [t.arg].flat().some((what) => isIn(c, what))) && next.some((p) => p.seat === t.owner) && winner !== t.owner) value -= 12;
      if (t.kind === 'with' && t.owner === seat && isIn(card, t.arg[0]) && winner !== seat) value -= 2;
      if (t.kind === 'final' && card === t.arg && state.tricks > 1) value -= 20;
    }
    if (!mine.length) value -= rankOf(card) * (winner === seat ? 0.08 : 0.02);
    if (rule) value += special(state, rule, seat, card, winner, list);
    if (!best || value > best.value) best = { card, value };
  }
  return best.card;
}

function openValue(state, card) {
  if (!state.trick.length && ['pink', 'rocket'].includes(suitOf(card))) return -30;
  if (['pink', 'rocket'].includes(suitOf(card))) return 4;
  return 0;
}

function special(state, rule, seat, card, winner, list) {
  if (rule === 'open') return openValue(state, card);
  if (rule === 'yellow') return card === 'yellow-5' && state.tricks > 1 ? -30 : 0;
  if (rule === 'leader') {
    if (!state.log.length) return winner === seat ? rankOf(card) * 0.2 : 0;
    return (winner === state.log[0].winner ? 3 : -2) * (seat === state.log[0].winner ? 1.5 : 1);
  }
  const n = rule === 'nines' ? 9 : 1;
  if (!list.some((c) => isIn(c, n))) return 0;
  const has = (id) => state.log.filter((t) => t.winner === id).flatMap((t) => t.cards).filter((c) => isIn(c, n)).length;
  return has(winner) > Math.min(...state.seats.map(has)) ? -10 : 2;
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

export function think(view, me, { memory, random = Math.random }) {
  if (!Object.hasOwn(view.counts, me) || view.phase === 'over') return null;
  if (!memory.gone) watch(view, me, memory);
  const rate = (seat, tasks, tries) => chance(view, me, seat, tasks, memory, random, tries);

  if (view.phase === 'ask') {
    const plan = planOf(view);
    const all = (seat) => rate(seat, plan.give === 'two' ? view.tasks.slice(0, 1) : view.tasks, 16);
    const silent = silentOnes(view);
    if (silent.includes(me)) return { action: { t: 'answer', say: all(me) > 0.35 } };
    if (me !== view.captain || silent.length) return null;
    const people = view.seats.filter((id) => !view.takers.includes(id));
    const value = (id) => winChance(id, me, all, view) + random() * 0.02;
    return { action: { t: 'choose', seat: people.map((id) => [value(id), id]).sort((a, b) => b[0] - a[0])[0][1] }, say: ['I decide by your answers.'] };
  }
  if (view.phase === 'pass') {
    if (view.pass[me]) return null;
    const need = view.tasks.filter((t) => t.owner === me && t.kind === 'win').flatMap((t) => t.arg);
    // Give away a card in the middle. High and low cards are useful.
    const card = view.hand.filter((c) => suitOf(c) !== 'rocket')
      .sort((a, b) => need.some((w) => isIn(a, w)) - need.some((w) => isIn(b, w)) || Math.abs(rankOf(a) - 5) - Math.abs(rankOf(b) - 5))[0];
    return { action: { t: 'pass', card } };
  }
  const list = view.tasks.map((t, i) => ({ t, i }));
  if (view.phase === 'tasks' && isFree(view)) {
    const open = list.filter(({ t }) => !t.owner);
    if (!open.length) return me === view.captain ? { action: { t: 'start' } } : null;
    // Take the best open task. Who has the fewest tasks goes first.
    const has = (id) => view.tasks.filter((t) => t.owner === id).length;
    const people = view.seats.filter((id) => id !== ROBOT && open.some(({ t }) => canTake(view, id, t)));
    if (!people.includes(me) || people.some((id) => has(id) < has(me))) return null;
    const best = open.filter(({ t }) => canTake(view, me, t)).map(({ t, i }) => ({ i, value: rate(me, [t]) })).sort((a, b) => b.value - a.value)[0];
    return { action: { t: 'task', i: best.i } };
  }
  // The sonar: show a card that somebody needs, before a trick.
  if (view.phase === 'play' && !sonarError(view, me)) {
    const need = view.tasks.filter((t) => t.state === 'open' && t.owner !== me && ['win', 'bysub', 'final'].includes(t.kind)).flatMap((t) => t.arg);
    const card = view.hand.find((c) => need.some((what) => isIn(c, what)) && radioKind(view.hand, c));
    if (card) return { action: { t: 'radio', card }, say: ['I use my sonar now, because this card matters for a task.'] };
  }
  if (actorOf(view) !== me) return null;
  const seat = view.turn;
  if (view.phase === 'tasks') {
    const own = view.tasks.filter((t) => t.owner === seat);
    const open = list.filter(({ t }) => canTake(view, seat, t)).map(({ t, i }) => ({ i, value: rate(seat, [...own, t]) })).sort((a, b) => b.value - a.value);
    const pass = canPass(view);
    if (!open.length || (pass && open[0].value < 0.35)) return { action: { t: 'skip' }, say: ['None of these tasks is easy for this hand.'] };
    return { action: { t: 'task', i: open[0].i }, say: open[0].value < 0.25 ? ['None of these tasks is easy for this hand.'] : null };
  }
  if (view.phase === 'guess') {
    const task = view.tasks.find((t) => t.kind === 'guess' && t.guess === null);
    const top = [0, 1, 2, 3, 4, 5, 6].map((n) => ({ n, value: rate(seat, [{ ...task, guess: n }], 24) + random() * 0.01 })).sort((a, b) => b.value - a.value)[0];
    return { action: { t: 'guess', n: top.n } };
  }
  if (view.phase !== 'play') return null;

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
  const rated = legal.map((card, i) => ({ card, value: sum[i] / deals + (suitOf(card) === 'rocket' ? -0.01 : 0) })).sort((a, b) => b.value - a.value);
  const percent = Math.min(99, Math.round(rated[0].value * 100));
  return {
    action: { t: 'play', card: rated[0].card },
    say: cardWords(view, percent, random),
  };
}
