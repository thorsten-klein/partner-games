// The 96 tasks of Mission Deep Sea: [kind, details, level with 3, 4 and 5 players].
// Cards: 'pink-3'. Suits: 'pink'. 9 means the 9 of all four colors. Submarines are called 'rocket' like in The Crew.
const t = (kind, arg, a, b = a, c = b) => ({ kind, arg, level: [a, b, c] });
export const TASKS = [
  // win all these cards
  t('win', ['pink-3'], 1), t('win', ['yellow-1'], 1), t('win', ['blue-4'], 1), t('win', ['green-6'], 1), t('win', ['rocket-3'], 1),
  t('win', [3], 3, 4, 5), t('win', [9], 4, 5, 6),
  t('win', ['blue-1', 'blue-2', 'blue-3'], 2, 3, 3), t('win', ['green-3', 'yellow-4', 'yellow-5'], 3, 4, 4),
  t('win', ['blue-6', 'yellow-7'], 2, 2, 3), t('win', ['pink-5', 'yellow-6'], 2, 2, 3), t('win', ['green-5', 'blue-8'], 2, 2, 3),
  t('win', ['blue-5', 'pink-8'], 2, 2, 3), t('win', ['pink-9', 'yellow-8'], 2, 2, 3), t('win', ['pink-1', 'green-7'], 2), t('win', ['yellow-9', 'blue-7'], 2, 3, 3),
  // win none of these
  t('none', ['pink'], 2), t('none', ['green'], 2), t('none', ['yellow'], 2), t('none', ['pink', 'blue'], 3), t('none', ['yellow', 'green'], 3),
  t('none', ['rocket'], 1), t('none', [9], 1), t('none', [8, 9], 3, 3, 2), t('none', [5], 1, 2, 2), t('none', [1], 2), t('none', [1, 2, 3], 3),
  // never open a trick with these colors
  t('lead', ['pink', 'green'], 2, 1, 1), t('lead', ['pink', 'yellow', 'blue'], 4, 3, 3),
  // win a trick with this number (and another card in it)
  t('with', [6], 2, 3, 3), t('with', [5], 2, 3, 4), t('with', [3], 3, 4, 5), t('with', [2], 3, 4, 5),
  t('with', [7, 5], 1, 2, 2), t('with', [4, 8], 3, 4, 5), t('with', [6, 6], 2, 3, 4),
  t('bysub', 'pink-7', 3), t('bysub', 'green-9', 3), t('final', 'green-2', 3, 4, 5),
  // tricks compared with the captain
  t('captain', 'more', 2, 2, 3), t('captain', 'fewer', 2), t('captain', 'same', 4, 3, 3),
  // one trick of this sort
  t('trick', 'below7', 2, 3, 3), t('trick', 'above5', 2, 3, 4), t('trick', 'even', 2, 5, 6), t('trick', 'odd', 2, 4, 5),
  t('trick', 'high', 3, 3, 4), t('trick', 'low', 3, 3, 4), t('trick', 'exact', 3, 3, 4), t('trick', 'greenyellow', 2, 3, 3), t('trick', 'pinkblue', 2, 3, 3),
  // which tricks
  t('notfirst', 3, 1, 2, 2), t('notfirst', 4, 1, 2, 3), t('notfirst', 5, 2, 3, 3),
  t('place', { first: 1 }, 1), t('place', { first: 2 }, 1, 1, 2), t('place', { first: 3 }, 2, 3, 4), t('place', { last: 1 }, 2, 3, 3), t('place', { first: 1, last: 1 }, 3, 4, 4),
  t('place', { first: 1, only: true }, 4, 3, 3), t('place', { last: 1, only: true }, 4),
  // how many tricks
  t('tricks', 0, 4, 3, 3), t('tricks', 1, 3, 2, 2), t('tricks', 2, 2), t('tricks', 4, 2, 3, 5), t('guess', 'open', 3, 2, 2), t('guess', 'secret', 4, 3, 3),
  t('row', 2, 1), t('row', 3, 2, 3, 4), t('onlyrow', 2, 3), t('onlyrow', 3, 3, 3, 4), t('norow', 2, 3, 2, 2),
  t('most', 'each', 2, 3, 3), t('most', 'all', 3, 4, 5), t('fewest', 0, 2, 2, 3),
  // how many cards
  t('exact', { pink: 1, green: 1 }, 4), t('exact', { green: 2 }, 3, 4, 4), t('exact', { blue: 2 }, 3, 4, 4), t('exact', { pink: 1 }, 3, 3, 4),
  t('exact', { rocket: 1 }, 3), t('exact', { rocket: 2 }, 3, 3, 4), t('exact', { rocket: 3 }, 3, 4, 4), t('exact', { 6: 3 }, 3, 4, 4), t('exact', { 9: 2 }, 2, 3, 3),
  t('least', { yellow: 7 }, 3), t('least', { pink: 5 }, 2, 3, 3), t('least', { 5: 3 }, 3, 4, 5), t('least', { 9: 3 }, 3, 4, 5), t('least', { 7: 2 }, 2),
  t('least', { pink: 1, blue: 1, green: 1, yellow: 1 }, 2, 3, 4),
  t('onlysub', 1, 3), t('onlysub', 2, 3), t('color', 0, 3, 4, 5), t('equal', ['pink', 'yellow'], 4),
  t('more', ['yellow', 'blue'], 1), t('more', ['pink', 'green'], 1),
].map((task, id) => ({ id, ...task }));

// ---- Is a task done? ----
// `state.log` has all tricks: { winner, card (the best one), cards, lead (who opened it) }.

const SUITS = ['pink', 'blue', 'green', 'yellow'];
const suitOf = (card) => card.slice(0, card.indexOf('-'));
const rankOf = (card) => Number(card.slice(card.indexOf('-') + 1));
// Submarines do not count as numbers.
const numberOf = (card) => (card.startsWith('rocket') ? 0 : rankOf(card));

function fitsCard(what, card) {
  if (typeof what === 'number') return numberOf(card) === what;
  if (what.includes('-')) return card === what;
  return suitOf(card) === what;
}

export const isIn = (card, what) => fitsCard(what, card);
const isAny = (card, list) => list.some((what) => isIn(card, what));
const counts = (cards, what) => { const w = /^\d$/.test(what) ? Number(what) : what; return cards.reduce((n, c) => n + isIn(c, w), 0); };

function cardsLike(what) {
  if (typeof what === 'number') return 4;
  if (what.includes('-')) return 1;
  if (what === 'rocket') return 4;
  return 9;
}

const sizeOf = (what) => cardsLike(what);
const ALL = { pink: 9, blue: 9, green: 9, yellow: 9, rocket: 4 };
const allOf = (what) => ALL[what] ?? 4;

const LIMITS = { high: [23, 28, 31], low: [8, 12, 16] };
export const limitOf = (sort, seats) => LIMITS[sort]?.[seats - 3];
const same = (cards, a, b) => { const n = counts(cards, a); return n > 0 && n === counts(cards, b); };
export function isTrick(sort, cards, seats) {
  if (sort === 'greenyellow') return same(cards, 'green', 'yellow');
  if (sort === 'pinkblue') return same(cards, 'pink', 'blue');
  const list = cards.map(numberOf);
  if (list.includes(0)) return false;
  const sum = list.reduce((a, b) => a + b, 0);
  return {
    below7: () => list.every((n) => n < 7), above5: () => list.every((n) => n > 5), even: () => list.every((n) => n % 2 === 0), odd: () => list.every((n) => n % 2 === 1),
    high: () => sum > limitOf(sort, seats), low: () => sum < limitOf(sort, seats), exact: () => sum === 22 || sum === 23,
  }[sort]();
}

function stateOf(failed, done) {
  if (failed) return 'failed';
  if (done) return 'done';
  return 'open';
}

const yes = (done, failed) => stateOf(failed, done);
const exactly = (n, { over, won, tricks }) => yes(over && won === n, won > n || won + tricks < n);
// Several goals, each as [done, failed].
const both = (list) => yes(list.every(([ok]) => ok), list.some(([, bad]) => bad));
const allPlayed = (arg, { over, rest }) => over || arg.every((what) => rest(what) === 0);

// The longest row of own tricks, and the row that runs now.
function rows({ log, owner }) {
  let run = 0;
  let best = 0;
  for (const t of log) { run = t.winner === owner ? run + 1 : 0; best = Math.max(best, run); }
  return { run, best };
}

// The state of each kind of task.
const STATUS = {
  win(arg, { got, over, away }) {
    const need = arg.reduce((n, what) => n + sizeOf(what), 0);
    const have = got.filter((c) => isAny(c, arg)).length;
    return yes(have === need, over ? have < need : away().some((c) => isAny(c, arg)));
  },
  none: (arg, c) => yes(allPlayed(arg, c), c.got.some((card) => isAny(card, arg))),
  lead: (arg, c) => yes(allPlayed(arg, c), c.log.some((t) => t.lead === c.owner && isAny(t.cards[0], arg))),
  with([by, other], { mine, over, rest }) {
    const hit = (t) => numberOf(t.card) === by && (!other || t.cards.some((c) => c !== t.card && numberOf(c) === other));
    return yes(mine.some(hit), over || rest(by) === 0);
  },
  bysub(arg, { log, owner, over }) {
    const hit = log.find((t) => t.cards.includes(arg));
    const fine = hit?.winner === owner && suitOf(hit.card) === 'rocket';
    return yes(fine, hit ? !fine : over);
  },
  final(arg, { log, owner, over }) {
    const i = log.findIndex((t) => t.cards.includes(arg));
    const fine = over && i === log.length - 1 && log[i]?.winner === owner;
    return yes(fine, (over || i >= 0) && !fine);
  },
  captain(arg, { won, wonBy, captain, tricks, over }) {
    const gap = won - wonBy(captain);
    if (arg === 'more') return yes(gap > tricks, gap + tricks <= 0);
    if (arg === 'fewer') return yes(-gap > tricks, tricks - gap <= 0);
    return yes(over && gap === 0, Math.abs(gap) > tricks);
  },
  trick: (arg, { mine, seats, over }) => yes(mine.some((t) => isTrick(arg, t.cards, seats.length)), over),
  notfirst: (arg, { log, at }) => yes(log.length >= arg, at().some((i) => i < arg)),
  place({ first = 0, last = 0, only }, { log, tricks, owner, over, at }) {
    const total = log.length + tricks;
    const must = [...Array.from({ length: first }, (_, i) => i), ...Array.from({ length: last }, (_, i) => total - 1 - i)];
    const wrong = must.some((i) => i < log.length && log[i].winner !== owner) || (only && at().some((i) => !must.includes(i)));
    return yes(must.every((i) => i < log.length) && (!only || over), wrong);
  },
  tricks: exactly,
  guess: (arg, c) => (typeof c.guess === 'number' ? exactly(c.guess, c) : 'open'),
  norow: (arg, c) => yes(c.over, rows(c).best > 1),
  row(arg, c) {
    const { run, best } = rows(c);
    return yes(best >= arg, run + c.tricks < arg);
  },
  // All own tricks must be one row.
  onlyrow(arg, c) {
    const { won, tricks, over } = c;
    const { run, best } = rows(c);
    const torn = best !== won || (won > 0 && won < arg && run !== won);
    return yes(over && won === arg && best === arg, torn || won > arg || won + tricks < arg);
  },
  most(arg, { won, tricks, others }) {
    const top = arg === 'all' ? others().reduce((a, b) => a + b, 0) : Math.max(...others());
    return yes(won > top + tricks, won + tricks <= top);
  },
  fewest(arg, { won, tricks, others, over }) {
    const low = Math.min(...others());
    return yes(won + tricks < low, over && won >= low);
  },
  exact: (arg, { got, rest }) => both(Object.entries(arg).map(([what, n]) => {
    const have = counts(got, what);
    const left = rest(what);
    return [have === n && !left, have > n || have + left < n];
  })),
  least: (arg, { got, rest }) => both(Object.entries(arg).map(([what, n]) => {
    const have = counts(got, what);
    return [have >= n, have + rest(what) < n];
  })),
  onlysub(arg, { got, rest, over, away }) {
    const subs = got.filter((c) => suitOf(c) === 'rocket');
    const wanted = subs.includes(`rocket-${arg}`);
    return yes(wanted && !rest('rocket'), subs.length > Number(wanted) || (!wanted && (over || away().includes(`rocket-${arg}`))));
  },
  color(arg, { got, over, away }) {
    const lost = away();
    return yes(SUITS.some((suit) => counts(got, suit) === 9), over || SUITS.every((suit) => counts(lost, suit) > 0));
  },
  equal(arg, { got, rest }) {
    const [a, b] = arg.map((suit) => counts(got, suit));
    const [ra, rb] = arg.map(rest);
    return yes(a === b && a > 0 && !ra && !rb, a > b + rb || b > a + ra || a + ra === 0 || b + rb === 0);
  },
  more(arg, { got, rest }) {
    const [a, b] = arg.map((suit) => counts(got, suit));
    return yes(a > b + rest(arg[1]), a + rest(arg[0]) <= b);
  },
};

// Gives 'done' or 'failed' when nothing can change it any more, else 'open'.
export function statusOf({ kind, arg, owner, guess }, { log, tricks, seats, captain }) {
  if (!Object.hasOwn(STATUS, kind)) throw new Error(`unknown task ${kind}`);
  const over = tricks === 0;
  const mine = log.filter((t) => t.winner === owner);
  const wonBy = (id) => log.reduce((n, t) => n + (t.winner === id), 0);
  return STATUS[kind](arg, {
    log, tricks, seats, captain, owner, guess, over, mine, wonBy,
    won: mine.length,
    got: mine.flatMap((t) => t.cards),
    away: () => log.filter((t) => t.winner !== owner).flatMap((t) => t.cards),
    // Cards of this sort that are not played yet. In the end none of them counts.
    rest: (what) => (over ? 0 : allOf(what) - log.reduce((n, t) => n + counts(t.cards, what), 0)),
    others: () => seats.filter((id) => id !== owner).map(wonBy),
    at: () => log.flatMap((t, i) => (t.winner === owner ? [i] : [])), // the places of the own tricks
  });
}
