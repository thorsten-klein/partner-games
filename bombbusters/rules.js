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
export function newGame({ players, mission = 1, relaxed = false, random = Math.random, now = Date.now() }) {
  const plan = MISSIONS[mission - 1];
  const { rule } = plan;
  const pair = players.length === 2;
  const [red, yellow] = ['red', 'yellow'].map((kind) => (pair && plan.two?.[kind]) || plan[kind]);
  // In these missions a random player has a special role and starts.
  if (['rookie', 'liar', 'careless'].includes(rule)) {
    const first = Math.floor(random() * players.length);
    players = [...players.slice(first), ...players.slice(0, first)];
  }
  const wires = [];
  for (let n = 1; n <= plan.blue; n++) {
    for (let i = 0; i < 4; i++) wires.push({ kind: 'blue', value: n, size: n });
  }
  // Two players have two stands each. With three, the captain has two.
  const owners = wireOwners(pair, players);
  const stands = owners.map((owner) => ({ owner, wires: [], has: [], none: [], labels: [] }));
  let id = 0;
  const give = (stand, wire) => stand.wires.push({ ...wire, id: id++, cut: false, info: null, not: [], seen: [] });

  const markers = {};
  for (const [kind, extra, [count, shown = count]] of [['yellow', 0.1, rule === 'trip' ? [Math.min(4, players.length)] : yellow], ['red', 0.5, red]]) {
    const top = Math.min(plan.blue, 11);
    const sizes = shuffle(Array.from({ length: top }, (_, i) => i + 1), random).slice(0, shown).map((n) => n + extra);
    const inside = sizes.slice(0, count).map((size) => ({ kind, value: kind, size }));
    sizes.sort((a, b) => a - b);
    markers[kind] = { sizes, count };
    if (rule === 'trip' && kind === 'yellow') {
      const people = players.length === 5 ? players.slice(1) : players;
      inside.forEach((wire, i) => give(stands.find((s) => s.owner === people[i]), wire));
    } else if (rule === 'three' && kind === 'red') {
      // One for each player. With two, the captain gets one on each stand.
      inside.forEach((wire, i) => give(stands[i], wire));
    } else wires.push(...inside);
  }
  // In one mission, each stand first gets a blue wire for the right end.
  let rest = shuffle(wires, random);
  if (rule === 'locked') {
    for (const stand of stands) {
      const wire = rest.find((w) => w.kind === 'blue');
      rest = rest.filter((w) => w !== wire);
      give(stand, { ...wire, x: true });
    }
  }
  const shortest = () => stands.reduce((a, b) => (b.wires.length < a.wires.length ? b : a), stands[0]);
  for (const wire of rest) give(shortest(), wire);
  if (rule === 'last') for (const stand of stands) stand.wires.at(-1).x = true;
  if (rule === 'flip') {
    const stand = stands[0];
    Object.assign(stand.wires[Math.floor(random() * stand.wires.length)], { x: true, flip: true });
  }
  stands.forEach(sortStand);

  const lives = rule === 'trip' ? 1 : Math.max(3, players.length);
  const boxes = shuffle(GEAR.filter((n) => !plan.no?.includes(n) && (n !== DRAWER || mission > 8)), random);
  const deck = shuffle(NUMBERS, random);
  const state = {
    mission,
    blue: plan.blue,
    players,
    captain: players[0],
    stands,
    markers,
    lives: lives + (relaxed ? 3 : 0),
    maxLives: (rule === 'trip' ? 5 : lives) + (relaxed ? 3 : 0),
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
    state.cards = [deck.pop()];
    state.boxes = boxes.filter((n) => n !== state.cards[0]);
  }
  if (plan.gear !== 0) {
    state.gear = state.boxes.splice(0, players.length).map((n) => ({ id: n, open: false, used: false }));
    if (rule === 'tape') state.gear.forEach((g) => { g.tape = deck.pop(); });
    if (rule === 'boxes') state.gear.forEach((g) => { g.hidden = true; });
  }
  if (rule === 'four') state.boxes.splice(plan.deck);
  if (rule === 'order') state.cards = deck.splice(0, 3);
  if (rule === 'arrow') { state.cards = deck.splice(0, 5); state.arrow = null; }
  if (rule === 'cards') state.cards = [...NUMBERS];
  if (['boxes', 'four', 'noble'].includes(rule)) state.cards = [deck.pop()];
  if (rule === 'noble') deck.splice(plan.deck);
  if (rule === 'guess') {
    state.held = Object.fromEntries(players.map((p, i) => [p, deck.splice(0, i === players.length - 1 ? 3 : 2)]));
    state.guess = null; // { by, card }
  }
  if (rule === 'limits') { state.phase = 'limits'; state.limits = [...FIRST_LIMITS]; }
  if (['prank', 'joker'].includes(rule)) state.limits = shuffle(Object.keys(LIMITS), random);
  if (rule === 'secret') {
    const cards = shuffle(FIRST_LIMITS, random);
    state.limit = Object.fromEntries(players.map((p, i) => [p, cards[i]]));
    state.weak = players[Math.floor(random() * players.length)];
  }

  const quiet = (p) => plan.quiet === 'all' || (p === players[0] && (plan.quiet === 'captain' || (plan.quiet === 'two' && pair)));
  for (const p of players) {
    if (quiet(p)) continue;
    if (plan.random) putToken(state, p, 1 + Math.floor(random() * 12));
    else if (rule === 'missing') state.todo[p] = Math.min(2, NUMBERS.concat('yellow').filter((v) => !has(state, p, v)).length);
    else state.todo[p] = rule === 'liar' && p === players[0] ? 2 : 1;
  }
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

// Why this number cannot be cut now, or null.
export function whyNot(state, player, value) {
  const rule = ruleOf(state);
  if (value !== 'yellow' && limitOf(state, player).ok?.(value) === false) return 'Your limit does not allow this number.';
  const at = state.cards.indexOf(value);
  if (rule === 'order' && at > 0) return 'This number comes later in the row.';
  if (rule === 'arrow' && at >= 0 && at !== (state.arrow === 'left' ? 0 : state.cards.length - 1)) return 'This number comes later in the row.';
  if (rule === 'deadly' && at === 0) return 'This number is as bad as red.';
  if (rule === 'bat' && at !== 0) return 'Cut the number on the card.';
  if (rule === 'cards' && at < 0) return 'The card of this number is face down.';
  if (['four', 'noble'].includes(rule) && !state.done && at === 0) return 'All four wires of this number must be cut at once.';
  if (rule === 'trip' && value === 'yellow') return 'Point at yellow wires with the special button.';
  return null;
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
function begin(state, random) {
  const rule = ruleOf(state);
  Object.assign(state, { stable: false, changed: false });
  if (state.phase !== 'play') return;
  const me = state.turn;
  const stuck = () => !onlyReds(state, me) && !canCut(state, me);
  if (rule === 'order' && stuck()) end(state, 'stuck');
  if (rule === 'cards') {
    if (!state.cards.length) state.cards = NUMBERS.filter((n) => (cutsOf(state)[n] ?? 0) < 4);
    if (stuck()) next(state, random);
  }
  if (rule === 'limits' && state.limit[me] && stuck()) state.limit[me] = null;
  if (rule === 'secret' && me === state.weak && !state.done && stuck()) {
    reveal(state);
    state.news = { type: 'weak', by: me };
    lose(state, 2);
  }
  if (rule === 'guess') {
    // The player to the right plays a card face down.
    const order = state.players.indexOf(me);
    const by = state.players.map((_, i) => state.players[(order - 1 - i + 2 * state.players.length) % state.players.length]).find((p) => p !== me && state.held[p].length);
    state.guess = by ? { by, card: null } : null;
  }
  if (rule === 'bat') {
    state.active = me;
    state.cards = [];
    if (onlyReds(state, me)) return;
    const open = (n) => (cutsOf(state)[n] ?? 0) < 4;
    state.deck = state.deck.filter(open);
    if (!state.deck.length) state.deck = shuffle(NUMBERS.filter(open), random);
    state.cards = [state.deck.pop()];
    radar(state, state.cards[0], me);
    state.turn = null; // now the active player picks who cuts
  }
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
  let i = from;
  do i = (i + 1) % state.players.length; while (!people.includes(state.players[i]));
  if (to) i = state.players.indexOf(to);
  // The end of a round.
  if (i <= from && !to && !state.done) {
    if (rule === 'four') state.boxes.pop();
    if (rule === 'noble') state.deck.pop();
  }
  state.turn = state.players[i];
  begin(state, random);
}

// After wires are cut: open equipment, turn cards, and so on.
function afterCut(state, player, random) {
  const rule = ruleOf(state);
  const cut = cutsOf(state);
  const two = (v) => (cut[v] ?? 0) >= 2;
  for (const g of state.gear) {
    if (!g.hidden && !g.open) g.open = two(g.id === DRAWER ? 'yellow' : g.id) && (!g.tape || two(g.tape));
  }
  if (rule === 'order') while (state.cards.length && (cut[state.cards[0]] ?? 0) >= MISSIONS[state.mission - 1].need) state.cards.shift();
  if (rule === 'arrow') {
    const card = state.arrow === 'left' ? state.cards[0] : state.cards.at(-1);
    if (state.cards.length && two(card)) {
      state.cards = state.cards.filter((n) => n !== card);
      if (state.cards.length > 1) { state.arrow = null; state.chooser = player; }
    }
  }
  if (rule === 'boxes') {
    let gift = true;
    while (state.cards.length && cut[state.cards[0]] === 4) {
      const box = gift && state.gear.find((g) => g.hidden);
      if (box) Object.assign(box, { hidden: false, open: true });
      gift = false; // only the first card brings something
      state.cards = state.deck.length ? [state.deck.pop()] : [];
    }
  }
  if (rule === 'cards') state.cards = state.cards.filter((n) => (cut[n] ?? 0) < 4);
  if (['missing', 'tokens'].includes(rule) && !state.done && two('yellow')) {
    state.done = true;
    state.queue = [...state.players];
    if (rule === 'tokens') state.offer = shuffle([...NUMBERS, ...NUMBERS, 'yellow', 'yellow'], random).slice(0, state.players.length);
    state.phase = 'tokens';
  }
}

// The turn is over. `values`: what was cut.
function finish(state, random, values = [], to = null) {
  if (state.phase === 'over') return;
  const rule = ruleOf(state);
  const cut = cutsOf(state);
  if (rule === 'cards' && values.length) state.cards = state.cards.filter((n) => !values.includes(n));
  if (rule === 'joker') {
    if (values.some((v) => v !== 'yellow' && cut[v] === 4)) state.limits.shift();
    if (values.length) state.skipped = 0;
  }
  if (rule === 'guess' && state.guess) {
    const { card } = state.guess;
    if (values.includes(card)) { state.news.guess = card; lose(state, 1); }
    if (state.phase === 'over') return;
    state.held[state.turn].push(card);
    state.guess = null;
    const open = (n) => (cut[n] ?? 0) < 4;
    for (const p of state.players) {
      state.held[p] = uncut(wiresOf(state, p)).length ? state.held[p].filter(open) : [];
      while (state.held[p].length === 1 && state.deck.length) {
        const n = state.deck.pop();
        if (open(n)) state.held[p].push(n);
      }
    }
  }
  if (state.phase === 'tokens') { state.after = { to }; return; }
  next(state, random, to);
}

function doCut(state, player, action, random) {
  const { value, wires: ids, gear, ray } = action;
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length || !ids.length) return 'Pick a wire of another player.';
  const flip = action.flip && player === state.captain && wiresOf(state, player).find((w) => w.flip && !w.cut);
  if (action.flip && !flip) return 'Not now.';
  const own = usable(state, player).filter((wire) => wire.value === value);
  if (!own.length && !flip) return 'You must have that wire yourself.';
  const why = whyNot(state, player, value);
  if (why) return why;
  const values = [value];
  const stand = state.stands.find((s) => s.owner !== player && s.wires.some((w) => w.id === ids[0]));
  let targets = stand?.wires.filter((w) => ids.includes(w.id) && !w.cut) ?? [];
  if (targets.length !== ids.length) return 'Pick closed wires on one stand of another player.';
  const tools = [];
  const tool = (id) => {
    const g = state.gear.find((x) => x.id === id && x.open && !x.used);
    if (g) tools.push(g);
    return g && mayUseGear(state, player, id);
  };
  if (ray) {
    if (!tool(10)) return 'This equipment is not ready.';
    if (action.value2 === value || !usable(state, player).some((w) => w.value === action.value2)) return 'You must have both values.';
    const no = whyNot(state, player, action.value2);
    if (no) return no;
    values.push(action.value2);
  }
  if (gear === 5) targets = stand.wires.filter((w) => !w.cut && !w.x);
  if (gear !== undefined && gear !== null) {
    if (![3, 5].includes(gear) || !tool(gear)) return 'This equipment is not ready.';
    if (targets.length > 3 && gear === 3) return 'Too many wires.';
  } else if (targets.length === 2) {
    if (!mayDetect(state, player)) return 'You used your double detector.';
  } else if (targets.length > 2) return 'Too many wires.';
  if (targets.length > 1 && values.includes('yellow')) return 'Detectors work for numbers only.';
  if (flip && (targets.length > 1 || tools.length)) return 'No tools for this wire.';
  if ((targets.length > 1 || tools.length) && targets.some((w) => w.x)) return 'Tools do not work on this wire.';
  if (!targets.every((w) => canPoint(state, player, stand, w)) && gear !== 5) return 'You cannot point at this wire now.';
  if (gear === 5) targets = targets.filter((w) => canPoint(state, player, stand, w));
  if (gear === 5 && !targets.length) return 'You cannot point at this wire now.';

  // Now it counts.
  tools.forEach((g) => { g.used = true; });
  if (targets.length === 2 && !gear) state.detector = state.detector.filter((id) => id !== player);
  const hit = targets.find((wire) => values.includes(wire.value) && !isBad(state, wire));
  state.news = { type: hit ? 'hit' : 'miss', by: player, to: stand.owner, value: hit ? hit.value : value, value2: hit ? undefined : values[1], wires: targets.map((w) => w.id) };
  if (flip) {
    if (!hit || flip.value !== value) { state.news.type = 'miss'; end(state, 'flip'); return null; }
    hit.cut = true;
    flip.cut = true;
  } else if (hit) {
    hit.cut = true;
    // Use the wire that the others already know.
    const mine = usable(state, player).filter((w) => w.value === hit.value);
    (mine.find((wire) => wire.info) ?? mine[0]).cut = true;
  } else {
    const limit = limitOf(state, player);
    const safe = targets.filter((wire) => !isBad(state, wire));
    if (!safe.length && !state.stable) {
      state.news.type = 'red';
      end(state, 'red');
      return null;
    }
    if (mustHit(state, player) && !state.stable) { end(state, 'rookie'); return null; }
    // Everybody knows now that these wires have another value.
    for (const wire of targets) wire.not.push(...values.filter((v) => !wire.not.includes(v)));
    if (safe.length && !limit.noInfo) {
      const wire = safe.find((w) => !w.info) ?? safe[0];
      const liar = ruleOf(state) === 'liar' && stand.owner === state.captain;
      wire.info = liar ? `!${value}` : tokenFor(state, stand, wire) ?? wire.info;
      state.news.real = wire.info;
    }
    const mine = state.stands.filter((s) => s.owner === player);
    if (mine.length === 1) for (const v of values) mine[0].has.push({ value: v, ids: uncut(mine[0].wires).map((w) => w.id) });
    if (!state.stable) lose(state, limit.twice ? 2 : 1);
    if (state.phase === 'over') return null;
  }
  if (hit) afterCut(state, player, random);
  finish(state, random, hit ? [hit.value] : []);
  return null;
}

const LATER = 'Use it on your own turn.';

function useGear(state, player, action, random) {
  const box = state.gear.find((g) => g.id === action.id);
  if (!box?.open || box.used) return 'This equipment is not ready.';
  if (!mayUseGear(state, player, box.id)) return 'You cannot use this equipment now.';
  if (OWN_TURN.includes(box.id) && state.turn !== player) return LATER;
  const own = (id) => state.stands.find((s) => s.owner === player && s.wires.some((w) => w.id === id && !w.cut && !w.x));
  const wireOf = (id) => own(id)?.wires.find((w) => w.id === id);
  let news = { type: 'gear', by: player, gear: box.id };
  switch (box.id) {
    case 1: case 12: {
      const [a, b] = action.wires ?? [];
      const stand = own(a);
      const at = stand ? [a, b].map((id) => stand.wires.findIndex((w) => w.id === id && !w.x)).sort((x, y) => x - y) : [];
      if (!stand || at[0] < 0 || at[1] !== at[0] + 1) return 'Pick two of your wires that are side by side.';
      const [x, y] = at.map((i) => stand.wires[i]);
      if (box.id === 12 ? x.value !== y.value || x.kind !== 'blue' : x.value === y.value) return box.id === 12 ? 'Pick two equal blue wires.' : 'Pick two different wires.';
      stand.labels.push({ same: box.id === 12, ids: [x.id, y.id] });
      break;
    }
    case 2: {
      if (!wireOf(action.wire)) return 'Pick one of your own wires.';
      const off = ruleOf(state) === 'careless' && action.to === state.captain;
      if (action.to === player || off || !uncut(wiresOf(state, action.to)).some((w) => !w.x)) return 'Pick another player.';
      state.swap = { from: player, wire: action.wire, to: action.to };
      state.phase = 'swap';
      break;
    }
    case 4: {
      const wire = wireOf(action.wire);
      if (wire?.kind !== 'blue' || wire.info) return 'Pick one of your blue wires without a token.';
      const token = tokenFor(state, own(action.wire), wire);
      if (!token) return 'There is no token for this wire.';
      wire.info = token;
      break;
    }
    case 6:
      if (state.lives >= state.maxLives) return 'You have all lives.';
      state.lives += 1;
      break;
    case 7: {
      const back = action.who ?? [];
      if (!back.length || back.length > 2 || !back.every((p) => state.players.includes(p) && !state.detector.includes(p))) return 'Pick one or two players who used their detector.';
      if (ruleOf(state) === 'careless' && back.includes(state.captain)) return 'Pick another player.';
      state.detector.push(...new Set(back));
      break;
    }
    case 8:
      if (!NUMBERS.includes(action.value)) return 'Pick a number.';
      radar(state, action.value, player);
      news = state.news;
      break;
    case 9: state.stable = true; break;
    case 11:
      if (action.to === player || !uncut(wiresOf(state, action.to)).length) return 'Pick another player.';
      box.used = true;
      state.news = { ...news, to: action.to };
      finish(state, random, [], action.to);
      return null;
    case DRAWER:
      state.gear.push(...state.boxes.splice(0, 2).map((id) => ({ id, open: false, used: false })));
      box.used = true;
      afterCut(state, player, random);
      break;
    default: return 'Use it while you cut.';
  }
  box.used = true;
  state.news = { ...news, to: action.to };
  return null;
}

// Before the first turn.
function setup(state, player, action, random, now) {
  const rule = ruleOf(state);
  if (action.t === 'limit') {
    if (state.phase !== 'limits') return 'Not now.';
    const who = state.players.find((p) => !state.limit[p]);
    if (who !== player) return 'It is not your turn.';
    if (!state.limits.includes(action.card)) return 'Pick one of the cards.';
    state.limit[player] = action.card;
    state.limits = state.limits.filter((c) => c !== action.card);
    if (state.players.every((p) => state.limit[p])) { state.phase = 'info'; state.limits = []; }
    return null;
  }
  if (state.phase !== 'info') return 'Not now.';
  if (!state.todo[player]) return 'You are done. Wait for the others.';
  if (rule === 'missing') {
    const v = action.value;
    if (action.t !== 'none' || !(NUMBERS.includes(v) || v === 'yellow') || state.stands.some((s) => s.owner === player && s.none.includes(v))) return 'Pick a value that you do not have.';
    if (has(state, player, v)) return 'Pick a value that you do not have.';
    noneOf(state, player, v);
  } else {
    const stand = state.stands.find((s) => s.owner === player && s.wires.some((w) => w.id === action.wire));
    const wire = stand?.wires.find((w) => w.id === action.wire);
    if (action.t !== 'info' || !wire || wire.x) return 'Pick one of your own wires.';
    if (wire.kind === 'red' || (wire.kind !== 'blue' && rule !== 'liar')) return 'Show a blue wire.';
    if (wire.info) return 'This wire has a token.';
    if (rule === 'liar' && player === state.captain) {
      if (!NUMBERS.includes(action.value) || action.value === wire.value) return 'Pick a wrong number.';
      wire.info = `!${action.value}`;
    } else {
      const token = tokenFor(state, stand, wire);
      if (!token) return 'There is no token for this wire.';
      wire.info = token;
    }
  }
  state.todo[player] -= 1;
  ready(state, random, now);
  return null;
}

export function act(state, player, action, random = Math.random, now = Date.now()) {
  const rule = ruleOf(state);
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (state.phase === 'over') return 'The mission is over.';
  if (action.t === 'time') {
    if (state.ends && now >= state.ends) end(state, 'time');
    return null;
  }
  if (action.t === 'arrow') {
    if (rule !== 'arrow' || state.arrow || player !== (state.chooser ?? state.captain)) return 'Not now.';
    if (!['left', 'right'].includes(action.side)) return 'Unknown action.';
    state.arrow = action.side;
    if (state.phase === 'info') ready(state, random, now);
    return null;
  }
  if (['info', 'none', 'limit'].includes(action.t)) return setup(state, player, action, random, now);
  if (action.t === 'token') {
    if (state.phase !== 'tokens') return 'Not now.';
    if (state.queue[0] !== player) return 'It is not your turn.';
    const order = state.players.indexOf(player);
    if (rule === 'tokens') {
      if (!state.offer.includes(action.value)) return 'Pick one of the tokens.';
      state.offer.splice(state.offer.indexOf(action.value), 1);
      putToken(state, player, action.value);
    } else {
      if (!NUMBERS.includes(action.value) && action.value !== 'yellow') return 'Pick a number.';
      putToken(state, state.players[(order + 1) % state.players.length], action.value);
    }
    state.queue.shift();
    if (!state.queue.length) {
      state.phase = 'play';
      const { to } = state.after;
      state.after = null;
      next(state, random, to);
    }
    return null;
  }
  if (action.t === 'swap') {
    if (state.phase !== 'swap' || state.swap.to !== player) return 'Not now.';
    const stands = [state.swap.from, player].map((p, i) => state.stands.find((s) => s.owner === p && s.wires.some((w) => w.id === (i ? action.wire : state.swap.wire))));
    const wires = [state.swap.wire, action.wire].map((id, i) => stands[i]?.wires.find((w) => w.id === id && !w.cut && !w.x));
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
    state.news = { type: 'swap', by: state.swap.from, to: player };
    state.swap = null;
    state.phase = 'play';
    return null;
  }

  if (state.phase !== 'play') return 'Not now.';
  if (rule === 'arrow' && !state.arrow) return 'First put the arrow on one end.';
  if (action.t === 'gear') return useGear(state, player, action, random);
  if (action.t === 'said') {
    if (rule !== 'whisper') return 'Not now.';
    state.news = { type: 'said', by: player };
    lose(state, 1);
    return null;
  }
  if (action.t === 'guess') {
    if (!state.guess || state.guess.by !== player || state.guess.card) return 'Not now.';
    if (!state.held[player].includes(action.card)) return 'Pick one of the cards.';
    state.held[player] = state.held[player].filter((n) => n !== action.card);
    state.guess.card = action.card;
    return null;
  }
  if (action.t === 'snip') {
    if (rule !== 'snip' || state.turn) return 'Somebody else was faster.';
    if (state.last === player) return 'Now it is the turn of somebody else.';
    if (!uncut(wiresOf(state, player)).length) return 'You have no wires left.';
    state.turn = player;
    begin(state, random);
    return null;
  }
  if (action.t === 'cutter') {
    if (rule !== 'bat' || state.turn || state.active !== player) return 'Not now.';
    if (!has(state, action.who, state.cards[0])) return 'Pick a player who has this number.';
    state.turn = action.who;
    return null;
  }
  if (action.t === 'change') {
    if (rule !== 'prank' || player !== state.captain || state.changed || state.stable || !state.limits.length) return 'Not now.';
    state.limits.shift();
    state.changed = true;
    return null;
  }

  if (state.turn !== player) return 'It is not your turn.';
  if (state.guess && !state.guess.card) return 'Wait for the hidden card.';
  const mine = uncut(wiresOf(state, player));
  const picked = (count) => (Array.isArray(action.wires) && new Set(action.wires).size === count
    ? uncut(allWires(state)).filter((w) => action.wires.includes(w.id)) : []);

  switch (action.t) {
    case 'cut': return doCut(state, player, action, random);
    case 'solo': {
      const own = usable(state, player).filter((wire) => wire.value === action.value);
      const flip = action.flip && mine.find((w) => w.flip);
      const left = leftOf(state, action.value);
      if (flip) {
        if (own.length + 1 !== left || limitOf(state, player).noSolo) return 'You can only cut alone if you have all wires that are left of it.';
        if (flip.value !== action.value) { state.news = null; end(state, 'flip'); return null; }
        own.push(flip);
      } else if (!own.length) return 'Pick one of your values.';
      else {
        const why = whyNot(state, player, action.value);
        if (why) return why;
        if (limitOf(state, player).noSolo) return 'Your limit does not allow cutting alone.';
        if (!canSolo(state, player, action.value)) return 'You can only cut alone if you have all wires that are left of it.';
      }
      own.forEach((wire) => { wire.cut = true; });
      state.news = { type: 'solo', by: player, value: action.value, count: own.length };
      afterCut(state, player, random);
      finish(state, random, [action.value]);
      return null;
    }
    case 'reds':
      if (!onlyReds(state, player)) return 'You can do this when only red wires are left.';
      if (rule === 'three') return 'In this mission you must find all three red wires.';
      mine.forEach((wire) => { wire.cut = true; });
      state.news = { type: 'reds', by: player };
      finish(state, random);
      return null;
    case 'three': case 'four': {
      const three = action.t === 'three';
      if (three ? rule !== 'three' || state.done : !['four', 'noble'].includes(rule) || state.done) return 'Not now.';
      const wires = picked(three ? 3 : 4);
      if (wires.length !== (three ? 3 : 4)) return three ? 'Pick three closed wires.' : 'Pick four closed wires.';
      if (!wires.every((w) => (three ? w.kind === 'red' : w.value === state.cards[0]))) {
        state.news = null;
        end(state, action.t);
        return null;
      }
      wires.forEach((w) => { w.cut = true; });
      state.done = true;
      state.news = { type: action.t, by: player, value: three ? 'red' : state.cards[0] };
      if (!three) state.cards = [];
      if (rule === 'four') state.gear = state.boxes.splice(0).map((id) => ({ id, open: true, used: false }));
      if (rule === 'noble') {
        state.deck.splice(0).forEach((n, i) => {
          const p = state.players[i % state.players.length];
          if (has(state, p, n)) putToken(state, p, n);
        });
      }
      afterCut(state, player, random);
      finish(state, random);
      return null;
    }
    case 'trip': {
      if (rule !== 'trip') return 'Not now.';
      const stand = state.stands.find((s) => s.owner !== player && s.wires.some((w) => w.id === action.wire && !w.cut));
      const wire = stand?.wires.find((w) => w.id === action.wire);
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
    case 'accuse': {
      if (rule !== 'secret' || state.done || state.changed) return 'Not now.';
      if (player === action.who || !state.players.includes(action.who)) return 'Pick another player.';
      const right = state.weak === action.who && state.limit[action.who] === action.card;
      state.news = { type: right ? 'found' : 'accuse', by: player, to: action.who, card: action.card };
      state.changed = true; // once per turn
      if (right) reveal(state);
      else lose(state, 1);
      return null;
    }
    case 'skip': {
      const cost = passCost(state, player);
      if (cost === null) return 'You can still do something.';
      state.news = { type: 'skip', by: player };
      if (rule === 'joker') {
        state.skipped += 1;
        const people = state.players.filter((p) => uncut(wiresOf(state, p)).length).length;
        if (state.skipped >= people) { state.skipped = 0; state.limits.shift(); lose(state, 1); }
      }
      if (cost) lose(state, cost);
      finish(state, random);
      return null;
    }
    default:
      return 'Unknown action.';
  }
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
