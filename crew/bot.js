// The Crew: a computer player deals the unknown cards many times, in all ways that
// are still possible, plays the rest of each mission in its head and counts wins.
import { shuffle } from '../shared/random.js';
import { MISSIONS, ROBOT, SUITS, act, actorOf, canGet, playable, radioKind, rankOf, silentOnes, suitOf, winnerOf } from './rules.js';

const ALL = [...SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${s}-${n}`)), ...[1, 2, 3, 4].map((n) => `rocket-${n}`)];
const DEALS = 26;

// Everybody can remember the cards that were played, and who could not follow.
export function watch(view, me, memory) {
  if (view.phase !== 'over' && !view.played && !view.trick.length) { memory.gone = []; memory.voids = {}; }
  memory.gone ??= [];
  memory.voids ??= {};
  for (const trick of [view.lastTrick?.cards ?? [], view.trick]) {
    for (const { seat, card } of trick) {
      if (!memory.gone.includes(card)) memory.gone.push(card);
      const lead = suitOf(trick[0].card);
      if (seat === ROBOT || suitOf(card) === lead) continue;
      memory.voids[seat] ??= [];
      memory.voids[seat].push(lead);
    }
  }
}

function radioFits(radio, above) {
  if (radio.kind === 'highest') return !above;
  if (radio.kind === 'lowest') return above;
  return !radio.kind;
}

// One possible deal of all cards that I do not see.
export function deal(view, me, memory, random) {
  const robot = view.robot?.map((c) => c.up).filter(Boolean) ?? [];
  const known = new Set([...memory.gone, ...view.hand, ...robot]);
  const hands = { [me]: [...view.hand] };
  const others = Object.keys(view.counts).filter((id) => id !== me);
  others.forEach((id) => {
    hands[id] = [];
    const shown = view.radio[id]?.card;
    if (shown && !known.has(shown)) { hands[id].push(shown); known.add(shown); }
  });
  if (!memory.gone.includes('rocket-4') && !known.has('rocket-4') && hands[view.captain]) { hands[view.captain].push('rocket-4'); known.add('rocket-4'); }
  const can = (id, card) => {
    const suit = suitOf(card);
    if (memory.voids[id]?.includes(suit)) return false;
    const radio = view.radio[id];
    if (!radio || suitOf(radio.card) !== suit) return true;
    const above = rankOf(card) > rankOf(radio.card);
    return radioFits(radio, above);
  };
  const down = view.robot?.filter((c) => c.hidden).length ?? 0;
  // Cards with few possible owners first.
  const rest = shuffle(ALL.filter((c) => !known.has(c)), random)
    .sort((a, b) => others.filter((id) => can(id, a)).length - others.filter((id) => can(id, b)).length);
  const spare = [];
  for (const card of rest) {
    const open = others.filter((id) => hands[id].length < view.counts[id] && can(id, card));
    const room = open.reduce((n, id) => n + view.counts[id] - hands[id].length, 0) + (down - spare.length);
    let pick = random() * room;
    const owner = open.find((id) => { pick -= view.counts[id] - hands[id].length; return pick < 0; });
    if (owner) hands[owner].push(card);
    else spare.push(card);
  }
  // Too strict? Then somebody gets what is left.
  for (const id of others) while (hands[id].length < view.counts[id] && spare.length > down) hands[id].push(spare.pop());
  const columns = view.robot?.map(({ up, hidden }) => ({ up, down: hidden ? spare.pop() ?? null : null })) ?? null;
  return { ...structuredClone({ ...view, pass: {}, hand: null, robot: null, counts: null }), hands, columns };
}

function rightStartJob(played, last) {
  if (played < 4) return 'first';
  if (last) return 'last';
  return undefined;
}

function jobValue(job, played, last) {
  if (job === rightStartJob(played, last)) return 1;
  return -1;
}

// Does this seat want to win the trick? 1 yes, -1 no, 0 does not matter.
function wish(state, seat, next) {
  return jobWish(state, seat, next) ?? RULE_WISH[MISSIONS[state.mission - 1].rule]?.(state, seat, next) ?? 0;
}

// The wish because of a job, or undefined.
function jobWish({ jobs, played, tricks, score, question }, seat, next) {
  const last = tricks === 1;
  const job = jobs[seat];
  if (job === 'sick') return -1;
  if (question === 'sick') return Object.keys(jobs).some((id) => next.some((p) => p.seat === id)) ? 0.5 : 0;
  if (job === 'single') return score[seat] ? -1 : 1;
  if (question === 'ends') return (played === 0 || last) === (job === 'ends') ? 1 : -1;
  return question === 'start' ? jobValue(job, played, last) : undefined;
}

// The wish because of the special rule of the mission.
const RULE_WISH = {
  pink({ jobs }, seat, next) {
    if (!next.some((p) => suitOf(p.card) === 'pink')) return 0;
    return jobs[seat] === 'pink' ? 1 : -1;
  },
  even({ mission, captain, played, tricks, score }, seat) {
    if (MISSIONS[mission - 1].ends && (played === 0 || tricks === 1)) return seat === captain ? 1 : -1;
    const list = Object.values(score);
    if (score[seat] > Math.min(...list)) return -1;
    return Math.max(...list) > score[seat] ? 1 : 0.3;
  },
};

function ninesValue(win, card, winner, seat) {
  if (rankOf(win) === 9 && suitOf(win) !== 'rocket') return -12;
  if (rankOf(card) === 9 && winner !== seat) return 6;
  return 0;
}

// Points for the special rules of a mission.
function extra(state, seat, next, winner, card) {
  const { rule, order } = MISSIONS[state.mission - 1];
  const win = next.find((p) => p.seat === winner).card;
  let value = wish(state, seat, next) * (winner === seat ? 1 : -1) * 6;
  if (rule === 'nines') value += ninesValue(win, card, winner, seat);
  if (rule === 'one' || rule === 'ones') value += onesValue(win, card, next);
  if (rule === 'rockets' && suitOf(card) === 'rocket') {
    const rockets = next.filter((p) => suitOf(p.card) === 'rocket').length;
    value += rockets > 1 || (order && rankOf(card) !== state.rockets + 1) ? -14 : 4;
  }
  if (['single', 'ends'].includes(state.jobs[seat]) && winner === seat && suitOf(card) === 'rocket') value -= 14;
  return value;
}

const isOne = (card) => rankOf(card) === 1 && suitOf(card) !== 'rocket';

function onesValue(win, card, next) {
  if (isOne(win)) return 12;
  if (isOne(card)) return -8;
  // Get rid of the other cards of a color. Then a 1 can win.
  return next.some((p) => rankOf(p.card) === 1) ? -3 : 0;
}

function tokenAllowed(task, open, done) {
  if (task.token === 'last') return open.length === 1;
  if (typeof task.token === 'number') return task.token === done + 1;
  if (String(task.token).startsWith('a')) return !open.some((t) => String(t.token).startsWith('a') && t.token < task.token);
  return true;
}

function helpCost(lastPlayer, next, t) {
  if (lastPlayer) return 14;
  if (next.some((p) => p.seat === t.owner)) return 12;
  return 2;
}

// A simple way to play, for everybody in the simulation.
function simple(state, seat, cards, random) {
  const { trick, tasks } = state;
  const open = tasks.filter((t) => !t.done);
  const table = {
    seat, trick, open,
    mine: open.filter((t) => t.owner === seat),
    done: tasks.length - open.length,
    lastPlayer: trick.length === state.seats.length - 1,
    plain: !tasks.length,
  };
  let best = null;
  for (const card of cards) {
    const next = [...trick, { seat, card }];
    const winner = winnerOf(next);
    const hit = open.filter((t) => next.some((p) => p.card === t.card));
    const start = random() * 0.5 + extra(state, seat, next, winner, card);
    const value = hit.length ? rateTasks(start, table, hit, { next, winner, card }) : rateOther(start, table, winner, card);
    if (!best || value > best.value) best = { card, value };
  }
  return best.card;
}

// This trick decides about tasks.
function rateTasks(start, { open, done, lastPlayer }, hit, { next, winner, card }) {
  let value = start;
  for (const t of hit) {
    if (!tokenAllowed(t, open, done)) value -= 12;
    else if (winner === t.owner) value += lastPlayer ? 10 : 4 + rankOf(card) * 0.2;
    else value -= helpCost(lastPlayer, next, t);
  }
  return value;
}

// No task in this trick. Get the lead if I need tricks. Else stay low and keep rockets.
function rateOther(start, { seat, trick, mine, plain }, winner, card) {
  let value = start + (mine.length && winner === seat ? 1 : 0);
  value -= rankOf(card) * (mine.length || plain ? 0.02 : 0.08) + (suitOf(card) === 'rocket' && !plain ? 2 : 0);
  if (!trick.length && mine.some((t) => suitOf(t.card) === suitOf(card))) value += rankOf(card) * 0.25;
  return value;
}

function finish(state, random) {
  while (state.phase === 'play') {
    const seat = state.turn;
    const cards = seat === ROBOT ? state.columns.map((c) => c.up).filter(Boolean) : state.hands[seat];
    if (!cards?.length) break;
    if (act(state, actorOf(state), { t: 'play', card: simple(state, seat, playable(cards, state.trick), random) }, random)) break;
  }
  if (state.won) return 1;
  const { tasks, played, tricks } = state;
  return (tasks.length ? tasks.filter((t) => t.done).length / tasks.length : played / (played + tricks)) * 0.3;
}

const strength = (cards) => cards.reduce((sum, c) => sum + (suitOf(c) === 'rocket' ? 5 : Math.max(0, rankOf(c) - 6)), 0) / cards.length;

// The captain asks. Everybody knows only the own cards.
const answer = (view) => (view.question === 'start' ? wishOf(view) : saysYes(view));

function wishOf(view) {
  if (strength(view.hand) > 1.8) return 'first';
  return view.hand.some((c) => ['rocket-3', 'rocket-4'].includes(c)) ? 'last' : 'middle';
}

function saysYes(view) {
  const power = strength(view.hand); // about 1.3 on average
  if (view.phase === 'deal') {
    const { card } = view.tasks.find((t) => !t.owner);
    return canWin(view.hand, card) > 1;
  }
  if (view.question === 'sick') return power > 1.2; // true means: I feel good
  if (view.question === 'single') return power > 0.8 && power < 1.8;
  return power > 1.4;
}

function winValue(cards, card, same, top) {
  if (cards.includes(card)) return rankOf(card) - 5 + same.filter((r) => r > rankOf(card)).length * 2;
  if (top > rankOf(card)) return 2 + top - rankOf(card);
  return -3;
}

// How easily can these cards win this card?
function canWin(cards, card) {
  const suit = suitOf(card);
  const same = cards.filter((c) => suitOf(c) === suit).map(rankOf);
  const top = Math.max(0, ...same);
  const rockets = cards.filter((c) => suitOf(c) === 'rocket').length;
  return winValue(cards, card, same, top) + (same.length <= 2 ? rockets * 1.5 : 0);
}

function knownCards(id, captain, view, robotCards) {
  if (id === captain) return view.hand;
  if (id === ROBOT) return robotCards;
  return null;
}

function dealValue(cards, card, answers, id) {
  if (cards) return canWin(cards, card);
  if (answers[id]) return 3;
  return -2;
}

function robotAnswer(question, robotCards) {
  if (question === 'sick') {
    if (strength(robotCards) < 1) return 2;
    return -2;
  }
  return -1;
}

function startValue(answers, id, step) {
  if (answers[id] === step) return 3;
  if (answers[id] === 'middle') return -1;
  return 0;
}

function mayBeAsked(dealing, view, id, question, jobs, captain) {
  if (dealing) return canGet(view, id);
  if (question === 'start') return !jobs[id];
  return id !== captain;
}

// The captain picks by the answers. The robot is only a way out.
function choose(view, random) {
  const { answers, question, captain, seats, jobs } = view;
  const dealing = view.phase === 'deal';
  const card = dealing && view.tasks.find((t) => !t.owner).card;
  const robotCards = view.robot?.map((c) => c.up).filter(Boolean) ?? [];
  const step = Object.values(jobs).includes('first') ? 'last' : 'first';
  const rate = (id) => {
    const cards = knownCards(id, captain, view, robotCards);
    if (dealing) return dealValue(cards, card, answers, id);
    if (id === ROBOT) return robotAnswer(question, robotCards);
    if (question === 'start') return startValue(answers, id, step);
    if (question === 'silent') return 0;
    return (answers[id] ? 2 : 0) * (question === 'sick' ? -1 : 1);
  };
  const open = seats.filter((id) => mayBeAsked(dealing, view, id, question, jobs, captain));
  return open.map((id) => ({ id, value: rate(id) + random() * 0.1 })).sort((a, b) => b.value - a.value)[0].id;
}

function cardWords(view, percent, rated) {
  if (view.trick.length || percent > 97) return null;
  if (rated[0].value - rated[1].value < 0.02) return ['Two cards looked equally good, a 50:50 choice. I guess we make it with {0} %.', percent];
  if (percent < 50) return ['This is a hard one. Our chance is about {0} %.', percent];
  return null;
}

function talk(view, me, random) {
  const open = silentOnes(view);
  if (open.includes(me)) return { action: { t: 'answer', say: answer(view) } };
  if (me !== view.captain || open.length) return null;
  return { action: { t: 'choose', seat: choose(view, random) }, say: ['I decide by your answers.'] };
}

// Gives away a card in the middle. High and low cards are useful.
function passCard(view, me) {
  if (view.pass[me]) return null;
  const tasks = new Set(view.tasks.map((t) => t.card));
  const [card] = view.hand.filter((c) => suitOf(c) !== 'rocket')
    .sort((a, b) => tasks.has(a) - tasks.has(b) || Math.abs(rankOf(a) - 5) - Math.abs(rankOf(b) - 5));
  return { action: { t: 'pass', card } };
}

// What to do before the first trick, without a turn.
const BEFORE = {
  ask: talk,
  deal: talk,
  pass: passCard,
  tokens: (view, me) => (view.captain === me ? { action: { t: 'keep' } } : null),
};

// The radio: show a card that somebody else needs, before a trick.
function useRadio(view, me) {
  if (view.phase !== 'play' || view.trick.length || view.quiet || view.radio[me] || view.jobs[me] === 'silent') return null;
  const open = view.tasks.filter((t) => !t.done);
  const need = new Set(open.filter((t) => t.owner !== me).map((t) => t.card));
  const own = new Set(open.filter((t) => t.owner === me).map((t) => suitOf(t.card)));
  const card = view.hand.find((c) => need.has(c) && radioKind(view.hand, c))
    ?? view.hand.find((c) => rankOf(c) === 9 && own.has(suitOf(c)) && radioKind(view.hand, c));
  return card ? { action: { t: 'radio', card }, say: ['I use my radio now, because this card matters for a task.'] } : null;
}

function takeTask(view, cards) {
  const [best] = view.tasks.map((t, i) => ({ t, i })).filter(({ t }) => !t.owner)
    .map(({ t, i }) => ({ i, value: canWin(cards, t.card) })).sort((a, b) => b.value - a.value);
  return { action: { t: 'task', i: best.i }, say: best.value < 0 ? ['None of these tasks is easy for this hand.'] : null };
}

// Plays many possible deals to the end and takes the card that wins most.
function playCard(view, me, cards, memory, random) {
  const legal = playable(cards, view.trick);
  if (legal.length === 1) return { action: { t: 'play', card: legal[0] } };
  const sum = legal.map(() => 0);
  for (let n = 0; n < DEALS; n++) {
    const world = deal(view, me, memory, random);
    legal.forEach((card, i) => {
      const state = structuredClone(world);
      if (!act(state, me, { t: 'play', card }, random)) sum[i] += finish(state, random);
    });
  }
  const rated = legal.map((card, i) => ({ card, value: sum[i] / DEALS + (suitOf(card) === 'rocket' ? -0.01 : 0) })).sort((a, b) => b.value - a.value);
  const percent = Math.round(rated[0].value * 100);
  return {
    action: { t: 'play', card: rated[0].card },
    say: cardWords(view, percent, rated),
  };
}

export function think(view, me, { memory, random }) {
  if (!Object.hasOwn(view.counts, me) || view.phase === 'over') return null;
  if (!memory.gone) watch(view, me, memory);
  if (Object.hasOwn(BEFORE, view.phase)) return BEFORE[view.phase](view, me, random);
  const radio = useRadio(view, me);
  if (radio) return radio;
  if (actorOf(view) !== me) return null;
  const cards = view.turn === ROBOT ? view.robot.map((c) => c.up).filter(Boolean) : view.hand;
  return view.phase === 'tasks' ? takeTask(view, cards) : playCard(view, me, cards, memory, random);
}
