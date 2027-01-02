// Bomb Busters: find equal wires and cut them. Do not touch the red ones.
import { shuffle } from '../shared/random.js';
import { DRAWER, FIRST_LIMITS, GEAR, LIMITS, MISSIONS, OWN_TURN } from './missions.js';

export { MISSIONS };
const NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);

function wireOwners(pair, players) {
  if (pair) return [...players, ...players];
  if (players.length === 3) return [...players, players[0]];
  return [...players];
}

function detectorsFor(plan, rule, players) {
  if (plan.noDetector || rule === 'secret') return [];
  if (rule === 'careless') return players.slice(1);
  return [...players];
}

function minutesFor(plan, rule, pair) {
  if (plan.minutes) {
    if (rule === 'snip' && pair) return 12;
    return plan.minutes;
  }
  return 0;
}

// Wires are sorted by `size`: yellow 4.1 comes after blue 4, red 4.5 after that.
const TOP_SIZE = 11;
const blueWires = (blue) => Array.from({ length: blue * 4 }, (_, i) => Math.floor(i / 4) + 1).map((n) => ({ kind: 'blue', value: n, size: n }));

// In some missions a random player has a special role and starts.
function seatOrder(players, rule, random) {
  if (!['rookie', 'liar', 'careless'].includes(rule)) return players;
  const first = Math.floor(random() * players.length);
  return [...players.slice(first), ...players.slice(0, first)];
}

// The empty stands. `give` puts a wire on one of them.
function emptyStands(owners) {
  let id = 0;
  return {
    stands: owners.map((owner) => ({ owner, wires: [], has: [], none: [], labels: [] })),
    give: (stand, wire) => stand.wires.push({ ...wire, id: id++, cut: false, info: null, not: [], seen: [] }),
  };
}

// Picks the red or yellow wires and where their markers are. Some missions show more markers than wires.
function drawMarkers(kind, [count, shown = count], blue, random) {
  const extra = kind === 'yellow' ? 0.1 : 0.5;
  const sizes = shuffle(Array.from({ length: Math.min(blue, TOP_SIZE) }, (_, i) => i + 1), random).slice(0, shown).map((n) => n + extra);
  const inside = sizes.slice(0, count).map((size) => ({ kind, value: kind, size }));
  sizes.sort((a, b) => a - b);
  return { inside, marker: { sizes, count } };
}

// In two missions these wires go to fixed players. Returns their stands, or null.
function fixedStands(stands, players, rule, kind) {
  if (rule === 'trip' && kind === 'yellow') {
    const people = players.length === 5 ? players.slice(1) : players;
    return people.map((id) => stands.find((s) => s.owner === id));
  }
  // One for each player. With two, the captain gets one on each stand.
  return rule === 'three' && kind === 'red' ? stands : null;
}

// Gives all wires to the stands and returns the markers.
function dealWires({ stands, give }, { plan, rule, players, counts }, random) {
  const markers = {};
  const wires = blueWires(plan.blue);
  for (const kind of ['yellow', 'red']) {
    const { inside, marker } = drawMarkers(kind, counts[kind], plan.blue, random);
    markers[kind] = marker;
    const fixed = fixedStands(stands, players, rule, kind);
    if (fixed) inside.forEach((wire, i) => give(fixed[i], wire));
    else wires.push(...inside);
  }
  let rest = shuffle(wires, random);
  // In one mission, each stand first gets a blue wire for the right end.
  if (rule === 'locked') {
    for (const stand of stands) {
      const wire = rest.find((w) => w.kind === 'blue');
      rest = rest.filter((w) => w !== wire);
      give(stand, { ...wire, x: true });
    }
  }
  const shortest = () => stands.reduce((a, b) => (b.wires.length < a.wires.length ? b : a), stands[0]);
  for (const wire of rest) give(shortest(), wire);
  markUnsorted(stands, rule, random);
  stands.forEach(sortStand);
  return markers;
}

// Wires with an X are not sorted.
function markUnsorted(stands, rule, random) {
  if (rule === 'last') for (const stand of stands) stand.wires.at(-1).x = true;
  if (rule !== 'flip') return;
  const [{ wires }] = stands;
  Object.assign(wires[Math.floor(random() * wires.length)], { x: true, flip: true });
}

// The equipment on the table.
function layGear(state, plan) {
  if (plan.gear === 0) return;
  state.gear = state.boxes.splice(0, state.players.length).map((n) => ({ id: n, open: false, used: false }));
  if (plan.rule === 'tape') state.gear.forEach((g) => { g.tape = state.deck.pop(); });
  if (plan.rule === 'boxes') state.gear.forEach((g) => { g.hidden = true; });
}

const showCard = (state) => { state.cards = [state.deck.pop()]; };
const shuffleLimits = (state, plan, random) => { state.limits = shuffle(Object.keys(LIMITS), random); };

// The cards of the single missions.
const PREPARE = {
  four(state, plan) { state.boxes.splice(plan.deck); showCard(state); },
  order(state) { state.cards = state.deck.splice(0, 3); },
  arrow(state) { state.cards = state.deck.splice(0, 5); state.arrow = null; },
  cards(state) { state.cards = [...NUMBERS]; },
  boxes: showCard,
  noble(state, plan) { showCard(state); state.deck.splice(plan.deck); },
  guess(state) {
    const { players, deck } = state;
    state.held = Object.fromEntries(players.map((p, i) => [p, deck.splice(0, i === players.length - 1 ? 3 : 2)]));
    state.guess = null; // { by, card }
  },
  limits(state) { state.phase = 'limits'; state.limits = [...FIRST_LIMITS]; },
  prank: shuffleLimits,
  joker: shuffleLimits,
  secret(state, plan, random) {
    const cards = shuffle(FIRST_LIMITS, random);
    state.limit = Object.fromEntries(state.players.map((p, i) => [p, cards[i]]));
    state.weak = state.players[Math.floor(random() * state.players.length)];
  },
};

// Who shows no wire at the start?
function isQuiet({ quiet }, player, captain, pair) {
  if (quiet === 'all') return true;
  return player === captain && (quiet === 'captain' || (quiet === 'two' && pair));
}

// What each player shows before the first turn.
function firstTokens(state, plan, pair, random) {
  const { rule } = plan;
  for (const p of state.players) {
    if (isQuiet(plan, p, state.captain, pair)) continue;
    if (plan.random) putToken(state, p, 1 + Math.floor(random() * 12));
    else if (rule === 'missing') state.todo[p] = Math.min(2, NUMBERS.concat('yellow').filter((v) => !has(state, p, v)).length);
    else state.todo[p] = rule === 'liar' && p === state.captain ? 2 : 1;
  }
}

export function newGame({ players: people, mission = 1, relaxed = false, random = Math.random, now = Date.now() }) {
  const plan = MISSIONS[mission - 1];
  const { rule } = plan;
  const pair = people.length === 2;
  const counts = Object.fromEntries(['red', 'yellow'].map((kind) => [kind, (pair && plan.two?.[kind]) || plan[kind]]));
  if (rule === 'trip') counts.yellow = [Math.min(4, people.length)];
  const players = seatOrder(people, rule, random);
  // Two players have two stands each. With three, the captain has two.
  const table = emptyStands(wireOwners(pair, players));
  const markers = dealWires(table, { plan, rule, players, counts }, random);

  const lives = rule === 'trip' ? 1 : Math.max(3, players.length);
  const more = relaxed ? 3 : 0;
  const boxes = shuffle(GEAR.filter((n) => !plan.no?.includes(n) && (n !== DRAWER || mission > 8)), random);
  const deck = shuffle(NUMBERS, random);
  const state = {
    mission,
    blue: plan.blue,
    players,
    captain: players[0],
    stands: table.stands,
    markers,
    lives: lives + more,
    maxLives: (rule === 'trip' ? 5 : lives) + more,
    detector: detectorsFor(plan, rule, players), // who still has the double detector
    gear: [], // { id, open, used, tape, hidden }
    boxes, // equipment that is not on the table
    deck, // number cards
    cards: [], // number cards that everybody sees
    limits: [], // cards with limits
    limit: {}, // player -> limit
    phase: 'info', // limits -> info -> play (-> tokens, swap) -> over
    todo: {}, // player -> how many wires to show
    turn: players[0],
    last: null, // who played before, if anybody may go next
    news: null,
    stable: false, // the stabilizer is on
    swap: null, // { from, wire, to }
    queue: [], // who still takes a token
    offer: [], // tokens to pick from
    changed: false, // the limit changed in this turn
    skipped: 0,
    done: false, // the special job of the mission is done
    minutes: minutesFor(plan, rule, pair),
    ends: null,
    won: false,
    reason: null,
  };
  if (rule === 'deadly') {
    showCard(state);
    state.boxes = boxes.filter((n) => n !== state.cards[0]);
  }
  layGear(state, plan);
  PREPARE[rule]?.(state, plan, random);
  firstTokens(state, plan, pair, random);
  if (state.phase === 'info') ready(state, random, now);
  return state;
}

const sortStand = (stand) => stand.wires.sort((a, b) => Boolean(a.x) - Boolean(b.x) || a.size - b.size);
const ruleOf = (state) => MISSIONS[state.mission - 1].rule;
const allWires = (state) => state.stands.flatMap((stand) => stand.wires);
const wiresOf = (state, player) =>
  state.stands.filter((stand) => stand.owner === player).flatMap((stand) => stand.wires);
const uncut = (wires) => wires.filter((wire) => !wire.cut);
const has = (state, player, value) => uncut(wiresOf(state, player)).some((w) => w.value === value);
const total = (state, value) => (value === 'yellow' ? state.markers.yellow.count : 4);

// value -> number of cut wires
export function cutsOf(state) {
  if (state.cut) return state.cut;
  const cut = {};
  for (const wire of allWires(state)) if (wire.cut) cut[wire.value] = (cut[wire.value] ?? 0) + 1;
  return cut;
}

// How many closed wires of this value are left in the whole bomb?
const leftOf = (state, value) => (state.cut ? total(state, value) - (state.cut[value] ?? 0)
  : uncut(allWires(state)).filter((w) => w.value === value).length);

// A token shows the value. In some missions it shows something else.
function tokenFor(state, stand, wire) {
  if (ruleOf(state) === 'liar' && stand.owner === state.captain) return null;
  if (wire.value === 'yellow') return 'yellow';
  const { token } = MISSIONS[state.mission - 1];
  if (token === 'parity') return wire.value % 2 ? 'odd' : 'even';
  if (token === 'count') {
    const count = stand.wires.filter((w) => w.value === wire.value).length;
    return count < 4 ? `x${count}` : null;
  }
  return wire.value;
}

// Puts a token of this value on the stand, or next to it if the player has none.
function putToken(state, player, value) {
  const stand = state.stands.find((s) => s.owner === player && s.wires.some((w) => !w.cut && !w.info && !w.x && w.value === value));
  if (stand) {
    const wire = stand.wires.find((w) => !w.cut && !w.info && !w.x && w.value === value);
    wire.info = value;
  } else if (!has(state, player, value)) noneOf(state, player, value);
}

function noneOf(state, player, value) {
  const { none } = state.stands.find((s) => s.owner === player);
  if (!none.includes(value)) none.push(value);
  for (const wire of uncut(wiresOf(state, player))) if (!wire.x) wire.not.push(value);
}

// The limit that this player must follow now.
export function limitOf(state, player) {
  const rule = ruleOf(state);
  if (['prank', 'joker'].includes(rule)) return LIMITS[state.limits[0]] ?? {};
  if (rule === 'secret' && state.weak !== player) return {};
  return LIMITS[state.limit[player]] ?? {};
}

const notAtOnce = (state, at) => !state.done && at === 0 && 'All four wires of this number must be cut at once.';

// What the cards of the single missions forbid. `at` is the place of the number in the row of cards.
const BLOCKED = {
  order: (state, at) => at > 0 && 'This number comes later in the row.',
  arrow: (state, at) => at >= 0 && at !== (state.arrow === 'left' ? 0 : state.cards.length - 1) && 'This number comes later in the row.',
  deadly: (state, at) => at === 0 && 'This number is as bad as red.',
  bat: (state, at) => at !== 0 && 'Cut the number on the card.',
  cards: (state, at) => at < 0 && 'The card of this number is face down.',
  four: notAtOnce,
  noble: notAtOnce,
  trip: (state, at, value) => value === 'yellow' && 'Point at yellow wires with the special button.',
};

// Why this number cannot be cut now, or null.
export function whyNot(state, player, value) {
  if (value !== 'yellow' && limitOf(state, player).ok?.(value) === false) return 'Your limit does not allow this number.';
  return BLOCKED[ruleOf(state)]?.(state, state.cards.indexOf(value), value) || null;
}
const lockedX = (state) => ruleOf(state) === 'locked' && (cutsOf(state).yellow ?? 0) < state.markers.yellow.count;

// Can this player point at this wire?
export function canPoint(state, player, stand, wire) {
  if (stand.owner === player || wire.cut || wire.flip || (wire.x && lockedX(state))) return false;
  const limit = limitOf(state, player);
  if (limit.noInfo && wire.info) return false;
  const row = uncut(stand.wires);
  return !(limit.noRight && wire.id === row.at(-1).id) && !(limit.noLeft && wire.id === row[0].id);
}
// The own wires that can be used for a cut.
export const usable = (state, player) => uncut(wiresOf(state, player))
  .filter((w) => w.value && w.kind !== 'red' && !w.flip && !(w.x && lockedX(state)));
export function canSolo(state, player, value) {
  if (limitOf(state, player).noSolo || whyNot(state, player, value)) return false;
  const own = usable(state, player).filter((w) => w.value === value).length;
  return own > 0 && own === leftOf(state, value);
}
// Is there anything this player can cut?
export function canCut(state, player) {
  const values = [...new Set(usable(state, player).map((w) => w.value))].filter((v) => !whyNot(state, player, v));
  const target = state.stands.some((s) => s.wires.some((w) => canPoint(state, player, s, w)));
  return values.some((v) => canSolo(state, player, v) || (target && !soleFlip(state, player, v)));
}
// Is the captain's turned wire the only other one of this number?
function soleFlip(state, player, value) {
  const flip = allWires(state).find((w) => w.flip && !w.cut);
  if (!flip || player === state.captain || (flip.value ?? flip.known) !== value) return false;
  return usable(state, player).filter((w) => w.value === value).length + 1 === leftOf(state, value);
}
const badOnly = (state, player) => uncut(wiresOf(state, player))
  .every((w) => w.kind === 'red' || (ruleOf(state) === 'deadly' && w.value === state.cards[0]));
export const onlyReds = (state, player) => uncut(wiresOf(state, player)).length > 0 && badOnly(state, player);
const isBad = (state, wire) => wire.kind === 'red' || (ruleOf(state) === 'deadly' && wire.value === state.cards[0]);
export const mayUseGear = (state, player, id) => !limitOf(state, player).noGear
  && !(['careless', 'liar'].includes(ruleOf(state)) && player === state.captain)
  && !(ruleOf(state) === 'rookie' && player === state.captain && id === 9)
  && !(limitOf(state, player).noInfo && id === 4);
export const mayDetect = (state, player) => state.detector.includes(player) && !limitOf(state, player).noGear;
// A wrong guess of this player is the end.
export const mustHit = (state, player) => ['rookie', 'careless'].includes(ruleOf(state)) && player === state.captain;

function stuckValue(state, player, rule) {
  if (canCut(state, player)) return null;
  if (rule === 'flip') return 1;
  return 0;
}

// May this player pass? Then `pass` costs that many lives.
export function passCost(state, player) {
  if (state.phase !== 'play' || state.turn !== player || onlyReds(state, player)) return null;
  const rule = ruleOf(state);
  if (rule === 'trip') return uncut(wiresOf(state, player)).every((w) => w.kind !== 'blue') ? 0 : null;
  if (!['prank', 'joker', 'arrow', 'flip'].includes(rule) || (rule === 'flip' && player === state.captain)) return null;
  return stuckValue(state, player, rule);
}

function end(state, reason) {
  state.phase = 'over';
  state.won = reason === 'done';
  state.reason = reason;
}

function lose(state, count) {
  state.lives = Math.max(0, state.lives - count);
  if (!state.lives) end(state, 'lives');
}

// All have shown their wires: start.
function ready(state, random, now) {
  if (Object.values(state.todo).some(Boolean) || (ruleOf(state) === 'arrow' && !state.arrow)) return;
  state.phase = 'play';
  if (state.minutes) state.ends = now + state.minutes * 60000;
  if (ruleOf(state) === 'snip') state.turn = null;
  else begin(state, random);
}

// A turn starts.
const isStuck = (state, player) => !onlyReds(state, player) && !canCut(state, player);
const isOpenNumber = (state) => { const cut = cutsOf(state); return (n) => (cut[n] ?? 0) < 4; };

// What the single missions do when a turn starts.
const BEGIN = {
  order(state, me) { if (isStuck(state, me)) end(state, 'stuck'); },
  cards(state, me, random) {
    if (!state.cards.length) state.cards = NUMBERS.filter(isOpenNumber(state));
    if (isStuck(state, me)) next(state, random);
  },
  limits(state, me) { if (state.limit[me] && isStuck(state, me)) state.limit[me] = null; },
  secret(state, me) {
    if (me !== state.weak || state.done || !isStuck(state, me)) return;
    reveal(state);
    state.news = { type: 'weak', by: me };
    lose(state, 2);
  },
  guess(state, me) {
    // The player to the right plays a card face down.
    const { players } = state;
    const order = players.indexOf(me);
    const by = players.map((_, i) => players[(order - 1 - i + 2 * players.length) % players.length]).find((p) => p !== me && state.held[p].length);
    state.guess = by ? { by, card: null } : null;
  },
  bat(state, me, random) {
    state.active = me;
    state.cards = [];
    if (onlyReds(state, me)) return;
    const open = isOpenNumber(state);
    state.deck = state.deck.filter(open);
    if (!state.deck.length) state.deck = shuffle(NUMBERS.filter(open), random);
    showCard(state);
    radar(state, state.cards[0], me);
    state.turn = null; // now the active player picks who cuts
  },
};

function begin(state, random) {
  Object.assign(state, { stable: false, changed: false });
  if (state.phase === 'play') BEGIN[ruleOf(state)]?.(state, state.turn, random);
}

function reveal(state) {
  state.done = true;
  state.shown = { weak: state.weak, limit: state.limit[state.weak] };
  state.weak = null;
  state.limit = {};
  state.detector = [...state.players];
}

// Says for each stand if it has this number.
function radar(state, value, by) {
  const silent = ruleOf(state) === 'careless' ? state.captain : null;
  const answers = state.stands.map((stand) => {
    if (stand.owner === silent) return null;
    const list = uncut(stand.wires).filter((w) => !w.x);
    const yes = list.some((w) => w.value === value);
    if (yes) stand.has.push({ value, ids: list.map((w) => w.id) });
    else list.forEach((w) => w.not.push(value));
    return yes;
  });
  state.news = { type: 'radar', by, value, answers };
}

// The next player who still has wires.
function playerAfter(state, from, people) {
  let i = from;
  do i = (i + 1) % state.players.length; while (!people.includes(state.players[i]));
  return i;
}

function endRound(state, rule) {
  if (rule === 'four') state.boxes.pop();
  if (rule === 'noble') state.deck.pop();
}

function next(state, random, to = null) {
  if (state.phase !== 'play') return;
  const people = state.players.filter((p) => uncut(wiresOf(state, p)).length);
  if (!people.length) return end(state, 'done');
  const rule = ruleOf(state);
  if (rule === 'trip' && people.length === 1 && has(state, people[0], 'yellow')) return end(state, 'alone');
  if (rule === 'snip') {
    state.last = people.length === 1 || state.players.length === 2 ? null : state.turn;
    state.turn = null;
    return;
  }
  const from = state.players.indexOf(state.active ?? state.turn);
  const i = playerAfter(state, from, people);
  if (i <= from && !to && !state.done) endRound(state, rule);
  state.turn = to || state.players[i];
  begin(state, random);
}

// After wires are cut: open equipment, turn cards, and so on.
function getTokens(state, random) {
  if (state.done || (cutsOf(state).yellow ?? 0) < 2) return;
  state.done = true;
  state.queue = [...state.players];
  if (ruleOf(state) === 'tokens') state.offer = shuffle([...NUMBERS, ...NUMBERS, 'yellow', 'yellow'], random).slice(0, state.players.length);
  state.phase = 'tokens';
}

// What the single missions do after a cut. `cut`: how many wires of each value are cut.
const AFTER = {
  order(state, { cut }) {
    while (state.cards.length && (cut[state.cards[0]] ?? 0) >= MISSIONS[state.mission - 1].need) state.cards.shift();
  },
  arrow(state, { player, cut }) {
    const card = state.arrow === 'left' ? state.cards[0] : state.cards.at(-1);
    if (!state.cards.length || (cut[card] ?? 0) < 2) return;
    state.cards = state.cards.filter((n) => n !== card);
    if (state.cards.length > 1) { state.arrow = null; state.chooser = player; }
  },
  boxes(state, { cut }) {
    let gift = true;
    while (state.cards.length && cut[state.cards[0]] === 4) {
      const box = gift && state.gear.find((g) => g.hidden);
      if (box) Object.assign(box, { hidden: false, open: true });
      gift = false; // only the first card brings something
      state.cards = state.deck.length ? [state.deck.pop()] : [];
    }
  },
  cards(state) { state.cards = state.cards.filter(isOpenNumber(state)); },
  missing: (state, { random }) => getTokens(state, random),
  tokens: (state, { random }) => getTokens(state, random),
};

function afterCut(state, player, random) {
  const cut = cutsOf(state);
  const two = (v) => (cut[v] ?? 0) >= 2;
  for (const g of state.gear) {
    if (!g.hidden && !g.open) g.open = two(g.id === DRAWER ? 'yellow' : g.id) && (!g.tape || two(g.tape));
  }
  AFTER[ruleOf(state)]?.(state, { player, cut, random });
}

// The turn is over. `values`: what was cut.
// New number cards. Nobody keeps cards of numbers that are all cut.
function refillHeld(state) {
  const open = isOpenNumber(state);
  for (const p of state.players) {
    state.held[p] = uncut(wiresOf(state, p)).length ? state.held[p].filter(open) : [];
    while (state.held[p].length === 1 && state.deck.length) {
      const n = state.deck.pop();
      if (open(n)) state.held[p].push(n);
    }
  }
}

// What the single missions do when a turn ends. `values`: what was cut.
const FINISH = {
  cards(state, values) { if (values.length) state.cards = state.cards.filter((n) => !values.includes(n)); },
  joker(state, values) {
    const cut = cutsOf(state);
    if (values.some((v) => v !== 'yellow' && cut[v] === 4)) state.limits.shift();
    if (values.length) state.skipped = 0;
  },
  guess(state, values) {
    if (!state.guess) return;
    const { card } = state.guess;
    if (values.includes(card)) { state.news.guess = card; lose(state, 1); }
    if (state.phase === 'over') return;
    state.held[state.turn].push(card);
    state.guess = null;
    refillHeld(state);
  },
};

function finish(state, random, values = [], to = null) {
  if (state.phase === 'over') return;
  FINISH[ruleOf(state)]?.(state, values);
  if (state.phase === 'tokens') state.after = { to };
  else next(state, random, to);
}

const NOT_READY = 'This equipment is not ready.';
const NOT_THIS_WIRE = 'You cannot point at this wire now.';
const openGear = (state, id) => state.gear.find((g) => g.id === id && g.open && !g.used);
const isReady = (state, player, id) => openGear(state, id) && mayUseGear(state, player, id);

// Why the X-ray for two values does not work, or null.
function whyNoRay(state, player, { value, value2 }) {
  if (!isReady(state, player, 10)) return NOT_READY;
  if (value2 === value || !usable(state, player).some((w) => w.value === value2)) return 'You must have both values.';
  return whyNot(state, player, value2);
}

// Is the number of wires fine for this tool?
function whyNotSoMany(state, player, gear, count) {
  if (gear !== undefined && gear !== null) {
    if (![3, 5].includes(gear) || !isReady(state, player, gear)) return NOT_READY;
    return count > 3 && gear === 3 ? 'Too many wires.' : null;
  }
  if (count === 2 && !mayDetect(state, player)) return 'You used your double detector.';
  return count > 2 ? 'Too many wires.' : null;
}

function whyNotTargets(state, player, { stand, targets, tools, values, gear, flip }) {
  const many = targets.length > 1;
  const canAll = targets.every((w) => canPoint(state, player, stand, w));
  const wrong = whyNotSoMany(state, player, gear, targets.length);
  if (wrong) return wrong;
  if (many && values.includes('yellow')) return 'Detectors work for numbers only.';
  if (flip && (many || tools.length)) return 'No tools for this wire.';
  if ((many || tools.length) && targets.some((w) => w.x)) return 'Tools do not work on this wire.';
  return canAll || gear === 5 ? null : NOT_THIS_WIRE;
}

const isList = (ids) => Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length;

const turnedWire = (state, player) => player === state.captain && wiresOf(state, player).find((w) => w.flip && !w.cut);

// What is wrong before we look at the other stand, or null.
function whyNotStart(state, player, { value, wires, flip: wantsFlip }, flip) {
  if (!isList(wires)) return 'Pick a wire of another player.';
  if (wantsFlip && !flip) return 'Not now.';
  if (!flip && !usable(state, player).some((w) => w.value === value)) return 'You must have that wire yourself.';
  return whyNot(state, player, value);
}

// Checks a cut. Returns all that the cut needs, or { error }.
function planCut(state, player, action) {
  const { value, wires: ids, gear, ray } = action;
  const flip = action.flip ? turnedWire(state, player) : null;
  const error = whyNotStart(state, player, action, flip);
  if (error) return { error };
  const stand = state.stands.find((s) => s.owner !== player && s.wires.some((w) => w.id === ids[0]));
  let targets = stand?.wires.filter((w) => ids.includes(w.id) && !w.cut) ?? [];
  if (targets.length !== ids.length) return { error: 'Pick closed wires on one stand of another player.' };
  const noRay = ray ? whyNoRay(state, player, action) : null;
  if (noRay) return { error: noRay };
  if (gear === 5) targets = stand.wires.filter((w) => !w.cut && !w.x);
  const tools = [ray && 10, gear].map((id) => id && openGear(state, id)).filter(Boolean);
  const cut = { value, values: ray ? [value, action.value2] : [value], gear, flip, stand, targets, tools };
  const wrong = whyNotTargets(state, player, cut);
  if (wrong) return { error: wrong };
  if (gear === 5) cut.targets = targets.filter((w) => canPoint(state, player, stand, w));
  return cut.targets.length ? cut : { error: NOT_THIS_WIRE };
}

// The turned wire of the captain and its partner. A mistake is the end.
function cutFlip(state, { flip, value }, hit) {
  if (!hit || flip.value !== value) {
    state.news.type = 'miss';
    end(state, 'flip');
    return;
  }
  hit.cut = true;
  flip.cut = true;
}

function cutPair(state, player, hit) {
  hit.cut = true;
  // Use the wire that the others already know.
  const mine = usable(state, player).filter((w) => w.value === hit.value);
  (mine.find((wire) => wire.info) ?? mine[0]).cut = true;
}

// After a miss, one of the wires gets a token.
function showMissed(state, { stand, value }, safe) {
  const wire = safe.find((w) => !w.info) ?? safe[0];
  const liar = ruleOf(state) === 'liar' && stand.owner === state.captain;
  wire.info = liar ? `!${value}` : tokenFor(state, stand, wire) ?? wire.info;
  state.news.real = wire.info;
}

function missCut(state, player, cut) {
  const { targets, values } = cut;
  const limit = limitOf(state, player);
  const safe = targets.filter((wire) => !isBad(state, wire));
  if (!safe.length && !state.stable) {
    state.news.type = 'red';
    end(state, 'red');
    return;
  }
  if (mustHit(state, player) && !state.stable) { end(state, 'rookie'); return; }
  // Everybody knows now that these wires have another value.
  for (const wire of targets) wire.not.push(...values.filter((v) => !wire.not.includes(v)));
  if (safe.length && !limit.noInfo) showMissed(state, cut, safe);
  const mine = state.stands.filter((s) => s.owner === player);
  if (mine.length === 1) for (const v of values) mine[0].has.push({ value: v, ids: uncut(mine[0].wires).map((w) => w.id) });
  if (!state.stable) lose(state, limit.twice ? 2 : 1);
}

function doCut(state, player, action, random) {
  const cut = planCut(state, player, action);
  if (cut.error) return cut.error;
  const { value, values, gear, flip, stand, targets, tools } = cut;
  // Now it counts.
  tools.forEach((g) => { g.used = true; });
  if (targets.length === 2 && !gear) state.detector = state.detector.filter((id) => id !== player);
  const hit = targets.find((wire) => values.includes(wire.value) && !isBad(state, wire));
  state.news = { type: hit ? 'hit' : 'miss', by: player, to: stand.owner, value: hit ? hit.value : value, value2: hit ? undefined : values[1], wires: targets.map((w) => w.id) };
  if (flip) cutFlip(state, cut, hit);
  else if (hit) cutPair(state, player, hit);
  else missCut(state, player, cut);
  if (state.phase === 'over') return null;
  if (hit) afterCut(state, player, random);
  finish(state, random, hit ? [hit.value] : []);
  return null;
}

const LATER = 'Use it on your own turn.';

const ownStand = (state, player, id) => state.stands.find((s) => s.owner === player && s.wires.some((w) => w.id === id && !w.cut && !w.x));
const ownWire = (state, player, id) => ownStand(state, player, id)?.wires.find((w) => w.id === id);

// A label joins two wires side by side. They are equal, or they are not.
function putLabel(state, player, wires, same) {
  const [a, b] = wires ?? [];
  const stand = ownStand(state, player, a);
  const at = stand ? [a, b].map((id) => stand.wires.findIndex((w) => w.id === id && !w.x)).sort((x, y) => x - y) : [];
  if (!stand || at[0] < 0 || at[1] !== at[0] + 1) return 'Pick two of your wires that are side by side.';
  const [x, y] = at.map((i) => stand.wires[i]);
  if (same && (x.value !== y.value || x.kind !== 'blue')) return 'Pick two equal blue wires.';
  if (!same && x.value === y.value) return 'Pick two different wires.';
  stand.labels.push({ same, ids: [x.id, y.id] });
  return null;
}

// What each equipment does. They return what is wrong, or nothing.
const GEAR_WORKS = {
  1: (state, player, { wires }) => putLabel(state, player, wires, false),
  12: (state, player, { wires }) => putLabel(state, player, wires, true),
  2(state, player, { wire, to }) {
    if (!ownWire(state, player, wire)) return 'Pick one of your own wires.';
    const off = ruleOf(state) === 'careless' && to === state.captain;
    if (to === player || off || !uncut(wiresOf(state, to)).some((w) => !w.x)) return 'Pick another player.';
    state.swap = { from: player, wire, to };
    state.phase = 'swap';
    return null;
  },
  4(state, player, { wire: id }) {
    const wire = ownWire(state, player, id);
    if (wire?.kind !== 'blue' || wire.info) return 'Pick one of your blue wires without a token.';
    const token = tokenFor(state, ownStand(state, player, id), wire);
    if (!token) return 'There is no token for this wire.';
    wire.info = token;
    return null;
  },
  6(state) {
    if (state.lives >= state.maxLives) return 'You have all lives.';
    state.lives += 1;
    return null;
  },
  7(state, player, { who }) {
    const back = who ?? [];
    if (!back.length || back.length > 2 || !back.every((p) => state.players.includes(p) && !state.detector.includes(p))) return 'Pick one or two players who used their detector.';
    if (ruleOf(state) === 'careless' && back.includes(state.captain)) return 'Pick another player.';
    state.detector.push(...new Set(back));
    return null;
  },
  8(state, player, { value }) {
    if (!NUMBERS.includes(value)) return 'Pick a number.';
    radar(state, value, player);
    return null;
  },
  9(state) { state.stable = true; return null; },
  11: (state, player, { to }) => (to === player || !uncut(wiresOf(state, to)).length ? 'Pick another player.' : null),
  [DRAWER](state, player, action, random) {
    state.gear.push(...state.boxes.splice(0, 2).map((id) => ({ id, open: false, used: false })));
    openGear(state, DRAWER).used = true;
    afterCut(state, player, random);
    return null;
  },
};

function useGear(state, player, action, random) {
  const box = state.gear.find((g) => g.id === action.id);
  if (!box?.open || box.used) return NOT_READY;
  if (!mayUseGear(state, player, box.id)) return 'You cannot use this equipment now.';
  if (OWN_TURN.includes(box.id) && state.turn !== player) return LATER;
  if (!GEAR_WORKS[box.id]) return 'Use it while you cut.';
  const error = GEAR_WORKS[box.id](state, player, action, random);
  if (error) return error;
  box.used = true;
  const news = box.id === 8 ? state.news : { type: 'gear', by: player, gear: box.id };
  state.news = { ...news, to: action.to };
  if (box.id === 11) finish(state, random, [], action.to); // it is the turn of that player now
  return null;
}

// Before the first turn.
function takeLimit(state, player, card) {
  if (state.phase !== 'limits') return 'Not now.';
  if (state.players.find((p) => !state.limit[p]) !== player) return 'It is not your turn.';
  if (!state.limits.includes(card)) return 'Pick one of the cards.';
  state.limit[player] = card;
  state.limits = state.limits.filter((c) => c !== card);
  if (state.players.every((p) => state.limit[p])) { state.phase = 'info'; state.limits = []; }
  return null;
}

function showMissing(state, player, { t, value }) {
  const known = state.stands.some((s) => s.owner === player && s.none.includes(value));
  const isValue = NUMBERS.includes(value) || value === 'yellow';
  if (t !== 'none' || !isValue || known || has(state, player, value)) return 'Pick a value that you do not have.';
  noneOf(state, player, value);
  return null;
}

// The first token of a player. The liar shows a wrong number.
function showWire(state, player, { t, wire: id, value }) {
  const stand = state.stands.find((s) => s.owner === player && s.wires.some((w) => w.id === id));
  const wire = stand?.wires.find((w) => w.id === id);
  const rule = ruleOf(state);
  if (t !== 'info' || !wire || wire.x) return 'Pick one of your own wires.';
  if (wire.kind === 'red' || (wire.kind !== 'blue' && rule !== 'liar')) return 'Show a blue wire.';
  if (wire.info) return 'This wire has a token.';
  const lies = rule === 'liar' && player === state.captain;
  if (lies && (!NUMBERS.includes(value) || value === wire.value)) return 'Pick a wrong number.';
  const token = lies ? `!${value}` : tokenFor(state, stand, wire);
  if (!token) return 'There is no token for this wire.';
  wire.info = token;
  return null;
}

function setup(state, player, action, random, now) {
  if (action.t === 'limit') return takeLimit(state, player, action.card);
  if (state.phase !== 'info') return 'Not now.';
  if (!state.todo[player]) return 'You are done. Wait for the others.';
  const error = ruleOf(state) === 'missing' ? showMissing(state, player, action) : showWire(state, player, action);
  if (error) return error;
  state.todo[player] -= 1;
  ready(state, random, now);
  return null;
}

// Two players swap one wire each.
function swapWires(state, player, id) {
  const { from, wire: first } = state.swap;
  const stands = [[from, first], [player, id]].map(([p, x]) => state.stands.find((s) => s.owner === p && s.wires.some((w) => w.id === x)));
  const wires = [first, id].map((x, i) => stands[i]?.wires.find((w) => w.id === x && !w.cut && !w.x));
  if (!wires[1]) return 'Pick one of your own wires.';
  wires.forEach((wire, i) => {
    stands[i].wires = stands[i].wires.filter((w) => w !== wire);
    stands[i].labels = stands[i].labels.filter((l) => !l.ids.includes(wire.id));
  });
  wires.forEach((wire, i) => {
    wire.seen.push(stands[i].owner);
    if (MISSIONS[state.mission - 1].token === 'count') wire.info = null;
    stands[1 - i].wires.push(wire);
  });
  for (const s of stands) { sortStand(s); s.has = []; s.none = []; }
  Object.assign(state, { news: { type: 'swap', by: from, to: player }, swap: null, phase: 'play' });
  return null;
}

// Takes a token, or asks the next player for a value.
function takeToken(state, player, value, random) {
  if (state.phase !== 'tokens') return 'Not now.';
  if (state.queue[0] !== player) return 'It is not your turn.';
  if (ruleOf(state) === 'tokens') {
    if (!state.offer.includes(value)) return 'Pick one of the tokens.';
    state.offer.splice(state.offer.indexOf(value), 1);
    putToken(state, player, value);
  } else {
    if (!NUMBERS.includes(value) && value !== 'yellow') return 'Pick a number.';
    putToken(state, state.players[(state.players.indexOf(player) + 1) % state.players.length], value);
  }
  state.queue.shift();
  if (state.queue.length) return null;
  state.phase = 'play';
  const { to } = state.after;
  state.after = null;
  next(state, random, to);
  return null;
}

// Moves that work in any part of the game.
const ANYTIME = {
  time(state, player, action, { now }) {
    if (state.ends && now >= state.ends) end(state, 'time');
    return null;
  },
  arrow(state, player, { side }, { rule, random, now }) {
    if (rule !== 'arrow' || state.arrow || player !== (state.chooser ?? state.captain)) return 'Not now.';
    if (!['left', 'right'].includes(side)) return 'Unknown action.';
    state.arrow = side;
    if (state.phase === 'info') ready(state, random, now);
    return null;
  },
  info: (state, player, action, { random, now }) => setup(state, player, action, random, now),
  none: (state, player, action, { random, now }) => setup(state, player, action, random, now),
  limit: (state, player, action, { random, now }) => setup(state, player, action, random, now),
  token: (state, player, { value }, { random }) => takeToken(state, player, value, random),
  swap: (state, player, { wire }) => (state.phase !== 'swap' || state.swap.to !== player ? 'Not now.' : swapWires(state, player, wire)),
};

// Moves while the bomb is open, also on the turn of somebody else.
const PLAYING = {
  gear: (state, player, action, { random }) => useGear(state, player, action, random),
  said(state, player, action, { rule }) {
    if (rule !== 'whisper') return 'Not now.';
    state.news = { type: 'said', by: player };
    lose(state, 1);
    return null;
  },
  guess(state, player, { card }) {
    if (!state.guess || state.guess.by !== player || state.guess.card) return 'Not now.';
    if (!state.held[player].includes(card)) return 'Pick one of the cards.';
    state.held[player] = state.held[player].filter((n) => n !== card);
    state.guess.card = card;
    return null;
  },
  snip(state, player, action, { rule, random }) {
    if (rule !== 'snip' || state.turn) return 'Somebody else was faster.';
    if (state.last === player) return 'Now it is the turn of somebody else.';
    if (!uncut(wiresOf(state, player)).length) return 'You have no wires left.';
    state.turn = player;
    begin(state, random);
    return null;
  },
  cutter(state, player, { who }, { rule }) {
    if (rule !== 'bat' || state.turn || state.active !== player) return 'Not now.';
    if (!has(state, who, state.cards[0])) return 'Pick a player who has this number.';
    state.turn = who;
    return null;
  },
  change(state, player, action, { rule }) {
    if (rule !== 'prank' || player !== state.captain || state.changed || state.stable || !state.limits.length) return 'Not now.';
    state.limits.shift();
    state.changed = true;
    return null;
  },
};

const NOT_ALL = 'You can only cut alone if you have all wires that are left of it.';

// Why this player cannot cut this value alone, or null.
function whyNotSolo(state, player, value) {
  if (!usable(state, player).some((w) => w.value === value)) return 'Pick one of your values.';
  const why = whyNot(state, player, value);
  if (why) return why;
  if (limitOf(state, player).noSolo) return 'Your limit does not allow cutting alone.';
  return canSolo(state, player, value) ? null : NOT_ALL;
}

function cutAlone(state, player, { value, flip: turned }, random) {
  const own = usable(state, player).filter((wire) => wire.value === value);
  const flip = turned && uncut(wiresOf(state, player)).find((w) => w.flip);
  if (flip) {
    if (own.length + 1 !== leftOf(state, value) || limitOf(state, player).noSolo) return NOT_ALL;
    if (flip.value !== value) { state.news = null; end(state, 'flip'); return null; }
    own.push(flip);
  } else {
    const why = whyNotSolo(state, player, value);
    if (why) return why;
  }
  own.forEach((wire) => { wire.cut = true; });
  state.news = { type: 'solo', by: player, value, count: own.length };
  afterCut(state, player, random);
  finish(state, random, [value]);
  return null;
}

// The special jobs: cut three red wires, or four equal ones, at once.
const JOBS = {
  three: { rules: ['three'], count: 3, few: 'Pick three closed wires.', value: () => 'red' },
  four: { rules: ['four', 'noble'], count: 4, few: 'Pick four closed wires.', value: (state) => state.cards[0] },
};

function getRewards(state, rule) {
  if (rule === 'four') state.gear = state.boxes.splice(0).map((id) => ({ id, open: true, used: false }));
  if (rule !== 'noble') return;
  state.deck.splice(0).forEach((n, i) => {
    const p = state.players[i % state.players.length];
    if (has(state, p, n)) putToken(state, p, n);
  });
}

function doJob(state, player, { t, wires: ids }, { rule, random }) {
  const job = JOBS[t];
  if (!job.rules.includes(rule) || state.done) return 'Not now.';
  const picked = Array.isArray(ids) && new Set(ids).size === job.count ? uncut(allWires(state)).filter((w) => ids.includes(w.id)) : [];
  if (picked.length !== job.count) return job.few;
  const value = job.value(state);
  if (!picked.every((w) => w.value === value)) {
    state.news = null;
    end(state, t);
    return null;
  }
  picked.forEach((w) => { w.cut = true; });
  state.done = true;
  state.news = { type: t, by: player, value };
  if (t === 'four') state.cards = [];
  getRewards(state, rule);
  afterCut(state, player, random);
  finish(state, random);
  return null;
}

// Points at a wire that should be yellow.
function trip(state, player, id, random) {
  const stand = state.stands.find((s) => s.owner !== player && s.wires.some((w) => w.id === id && !w.cut));
  const wire = stand?.wires.find((w) => w.id === id);
  if (!wire) return 'Pick a wire of another player.';
  state.news = { type: 'trip', by: player, to: stand.owner, wires: [wire.id] };
  if (wire.kind === 'red') { state.news.type = 'red'; end(state, 'red'); return null; }
  if (wire.kind === 'yellow') {
    wire.cut = true;
    state.lives = Math.min(state.maxLives, state.lives + 1);
    afterCut(state, player, random);
  } else {
    wire.info = wire.value;
    state.news.real = wire.value;
    if (!state.stable) lose(state, 1);
  }
  finish(state, random);
  return null;
}

// If everybody passes, one limit is gone. That costs a life.
function countSkips(state) {
  state.skipped += 1;
  if (state.skipped < state.players.filter((p) => uncut(wiresOf(state, p)).length).length) return;
  state.skipped = 0;
  state.limits.shift();
  lose(state, 1);
}

// Moves on the own turn.
const ON_TURN = {
  cut: (state, player, action, { random }) => doCut(state, player, action, random),
  solo: (state, player, action, { random }) => cutAlone(state, player, action, random),
  reds(state, player, action, { rule, random }) {
    if (!onlyReds(state, player)) return 'You can do this when only red wires are left.';
    if (rule === 'three') return 'In this mission you must find all three red wires.';
    uncut(wiresOf(state, player)).forEach((wire) => { wire.cut = true; });
    state.news = { type: 'reds', by: player };
    finish(state, random);
    return null;
  },
  three: doJob,
  four: doJob,
  trip: (state, player, { wire }, { rule, random }) => (rule === 'trip' ? trip(state, player, wire, random) : 'Not now.'),
  accuse(state, player, { who, card }, { rule }) {
    if (rule !== 'secret' || state.done || state.changed) return 'Not now.';
    if (player === who || !state.players.includes(who)) return 'Pick another player.';
    const right = state.weak === who && state.limit[who] === card;
    state.news = { type: right ? 'found' : 'accuse', by: player, to: who, card };
    state.changed = true; // once per turn
    if (right) reveal(state);
    else lose(state, 1);
    return null;
  },
  skip(state, player, action, { rule, random }) {
    const cost = passCost(state, player);
    if (cost === null) return 'You can still do something.';
    state.news = { type: 'skip', by: player };
    if (rule === 'joker') countSkips(state);
    if (cost) lose(state, cost);
    finish(state, random);
    return null;
  },
};

export function act(state, player, action, random = Math.random, now = Date.now()) {
  const { t } = action;
  const more = { rule: ruleOf(state), random, now };
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (state.phase === 'over') return 'The mission is over.';
  if (Object.hasOwn(ANYTIME, t)) return ANYTIME[t](state, player, action, more);
  if (state.phase !== 'play') return 'Not now.';
  if (more.rule === 'arrow' && !state.arrow) return 'First put the arrow on one end.';
  if (Object.hasOwn(PLAYING, t)) return PLAYING[t](state, player, action, more);
  if (state.turn !== player) return 'It is not your turn.';
  if (state.guess && !state.guess.card) return 'Wait for the hidden card.';
  return Object.hasOwn(ON_TURN, t) ? ON_TURN[t](state, player, action, more) : 'Unknown action.';
}

function weakSeat(secret, weak, player) {
  if (!secret) return weak;
  if (weak === player) return weak;
  return null;
}

export function viewFor(state, player, now = Date.now()) {
  const over = state.phase === 'over';
  const { boxes, deck, held, ends, weak, limit, ...open } = state;
  // With only red wires left, the captain may know if the turned wire is red, too.
  const allRed = uncut(wiresOf(state, player)).every((w) => w.kind === 'red');
  const secret = ruleOf(state) === 'secret' && !over && !state.done;
  return {
    ...open,
    cut: cutsOf(state),
    left: ends && !over ? Math.max(0, ends - now) : null,
    boxes: boxes.length,
    deck: deck.length,
    gear: state.gear.map((g) => (g.hidden && !over ? { id: null, open: false, used: false, hidden: true } : g)),
    held: held && (over ? held : { [player]: held[player] }),
    guess: state.guess && { by: state.guess.by, card: over || state.guess.by === player ? state.guess.card : Boolean(state.guess.card) },
    limit: secret ? { [player]: limit[player] } : limit,
    weak: weakSeat(secret, weak, player),
    stands: state.stands.map(({ owner, wires, ...stand }) => ({
      ...stand,
      owner,
      wires: wires.map(({ seen, ...wire }) => {
        if (over || wire.cut || (owner === player && !wire.flip)) return wire;
        const known = (wire.flip && owner !== player) || seen.includes(player) ? { known: wire.value } : {};
        return { id: wire.id, cut: false, info: wire.info, not: wire.not, ...(wire.x && { x: true }), ...(wire.flip && { flip: true, ...(allRed && owner === player && { kind: 'red', value: 'red' }) }), ...known };
      }),
    })),
  };
}
