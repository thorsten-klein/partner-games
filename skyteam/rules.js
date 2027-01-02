// Sky Team: pilot and copilot land a plane with dice, in silence.
export const ROLES = ['pilot', 'copilot'];
export const ROUNDS = 7;
export const MAX_COFFEE = 3;
export const LEAK = 6; // fuel that is lost if nobody looks after it
export const TIME = 60000; // for the dice, on flights with a clock
const FUEL = 20;
const MAX_PLANES = 12;
const TRAFFIC = [2, 3, 3, 4, 4, 5]; // faces of the traffic die
const WIND = [3, 3, 2, 2, 1, 0, -1, -2, -2, -3, -3]; // from the front to the back

// Our own airports. The last space is the airport.
//   planes   planes on each space of the way
//   traffic  dice that bring new planes, if a round starts on this space
//   turns    space: how the axis must lean to fly on from here, above 0 is to the pilot
//   more     fuel, leak, wind, ice, trainee, clock
//   skills   number of special skills
//   hard     only one new roll
export const AIRPORTS = [
  { name: 'Quiet Bay', planes: [0, 0, 1, 0, 1, 1, 1] },
  { name: 'Green Hills', planes: [0, 0, 1, 2, 1, 1, 1] },
  { name: 'Old Harbor', planes: [0, 1, 1, 2, 1, 2, 1] },
  { name: 'Big City', planes: [0, 1, 2, 2, 2, 1, 2] },
  { name: 'Busy Coast', planes: [0, 1, 1, 1, 1, 1], traffic: [1, 0, 1, 0, 1, 0] },
  { name: 'Foggy Island', planes: [0, 0, 1, 0, 1, 1, 1], more: ['fuel'] },
  { name: 'Winding River', planes: [0, 1, 1, 1, 0, 1, 1], traffic: [1], turns: { 2: [0, 1], 4: [0, 1, 2] } },
  { name: 'Flight School', planes: [0, 0, 1, 0, 1, 1, 1], traffic: [2], more: ['trainee'] },
  { name: 'Long Valley', planes: [0, 0, 1, 1, 0, 1, 1], traffic: [1, 0, 1], turns: { 1: [0, 1], 3: [-1, 0] }, more: ['fuel'], skills: 2 },
  { name: 'Training Field', planes: [1, 1, 1, 1, 1, 1], traffic: [1, 0, 1], more: ['trainee'] },
  { name: 'Storm Peak', planes: [0, 1, 1, 1, 1], traffic: [2], turns: { 1: [1, 2], 2: [0, 1] }, more: ['fuel'], skills: 2 },
  { name: 'Windy Cape', planes: [0, 0, 1, 1, 1, 1, 1], traffic: [1, 0, 0, 1], more: ['wind'], skills: 1 },
  { name: 'Ice Lake', planes: [0, 0, 1, 1, 0, 0], traffic: [1, 0, 1], more: ['ice'], skills: 1 },
  { name: 'Rusty Pier', planes: [0, 0, 1, 1, 0, 1, 1], traffic: [0, 0, 1, 0, 1], more: ['leak'], skills: 2 },
  { name: 'Jungle Strip', planes: [0, 0, 1, 1, 0, 1, 1], traffic: [1, 0, 0, 1], turns: { 1: [-1, 0], 4: [-2, -1] }, more: ['fuel'], skills: 1 },
  { name: 'Red Canyon', planes: [0, 1, 0, 1, 1, 1, 1], traffic: [1, 0, 0, 1], turns: { 2: [-1, 0, 1], 5: [-2, -1] }, more: ['leak'], skills: 1 },
  { name: 'Mountain Gate', planes: [0, 1, 1, 1, 1, 1], traffic: [2, 0, 0, 1], turns: { 2: [1, 2], 3: [0, 1, 2] }, more: ['fuel', 'clock'], skills: 2, hard: true },
  { name: 'Night School', planes: [0, 0, 1, 1, 1, 1, 1], traffic: [2, 0, 0, 1], turns: { 1: [0, 1], 4: [0, 1] }, more: ['fuel', 'trainee'], skills: 1, hard: true },
  { name: 'Storm Coast', planes: [0, 1, 1, 1, 1, 0, 1], traffic: [2, 0, 1], more: ['wind', 'leak'], skills: 2, hard: true },
  { name: 'Frozen Pier', planes: [0, 0, 1, 0, 0, 1, 0], traffic: [1, 0, 1], more: ['leak', 'ice'], skills: 2, hard: true },
  { name: 'Eagle Rock', planes: [0, 0, 1, 1, 1, 1], traffic: [1, 0, 1], turns: { 1: [0, 1, 2], 3: [0, 1] }, more: ['fuel', 'wind'], skills: 2, hard: true },
  { name: 'Polar Night', planes: [0, 0, 1, 1, 1, 0], traffic: [2, 0, 1], turns: { 1: [0, 1, 2], 3: [-2, -1, 0] }, more: ['wind', 'ice'], skills: 2, hard: true },
  { name: 'Sky Fortress', planes: [0, 0, 1, 1, 1, 1], traffic: [3, 0, 1, 1], turns: { 2: [1, 2], 3: [-1, 0], 4: [0, 1] }, more: ['fuel', 'clock'], skills: 2, hard: true },
];
export const SKILLS = ['first', 'level', 'flip', 'power', 'extra', 'swap'];

const slot = (id, role, values, group) => ({ id, role, values, group });
const ANY = [1, 2, 3, 4, 5, 6];
export const SLOTS = [
  slot('axis-p', 'pilot', ANY, 'axis'), slot('axis-c', 'copilot', ANY, 'axis'),
  slot('engine-p', 'pilot', ANY, 'engine'), slot('engine-c', 'copilot', ANY, 'engine'),
  slot('radio-p', 'pilot', ANY, 'radio'), slot('radio-c1', 'copilot', ANY, 'radio'), slot('radio-c2', 'copilot', ANY, 'radio'),
  slot('gear-1', 'pilot', [1, 2], 'gear'), slot('gear-2', 'pilot', [3, 4], 'gear'), slot('gear-3', 'pilot', [5, 6], 'gear'),
  slot('flap-1', 'copilot', [1, 2], 'flaps'), slot('flap-2', 'copilot', [2, 3], 'flaps'),
  slot('flap-3', 'copilot', [4, 5], 'flaps'), slot('flap-4', 'copilot', [5, 6], 'flaps'),
  slot('brake-1', 'pilot', [2], 'brakes'), slot('brake-2', 'pilot', [4], 'brakes'), slot('brake-3', 'pilot', [6], 'brakes'),
  ...[1, 2, 3, 4].flatMap((n) => [slot(`ice-p${n}`, 'pilot', [n + 1], 'ice'), slot(`ice-c${n}`, 'copilot', [n + 1], 'ice')]),
  slot('coffee-1', null, ANY, 'coffee'), slot('coffee-2', null, ANY, 'coffee'), slot('coffee-3', null, ANY, 'coffee'),
  slot('fuel-1', null, ANY, 'fuel'),
  slot('trainee-p', 'pilot', ANY, 'trainee'), slot('trainee-c', 'copilot', ANY, 'trainee'),
];
const slotOf = (id) => SLOTS.find((s) => s.id === id);

const other = (role) => ROLES.find((r) => r !== role);
export const has = (state, part) => (AIRPORTS[state.airport - 1].more ?? []).includes(part);
export const windOf = (state) => (state.wind === null ? 0 : WIND[Math.min(state.wind, 20 - state.wind)]);
const roll = (random, faces = ANY) => faces[Math.floor(random() * faces.length)];
const open = (state, role) => state.dice[role].filter((d) => !d.used);
const skill = (state, id) => state.skills.includes(id);

export function newGame({ pilot, copilot, airport = 1, rerolls = 0, random = Math.random }) {
  const plan = AIRPORTS[airport - 1];
  const more = plan.more ?? [];
  const state = {
    roles: { [pilot]: 'pilot', [copilot]: 'copilot' },
    airport,
    planes: [...plan.planes],
    traffic: plan.planes.map((_, i) => plan.traffic?.[i] ?? 0),
    turns: plan.planes.map((_, i) => plan.turns?.[i] ?? null),
    position: 0, // space of the plane, the airport is the last one
    round: 0,
    axis: 0, // above 0 leans to the pilot, 3 is a crash
    wind: more.includes('wind') ? 0 : null, // place on the ring of 20
    switches: {}, // open gear, flaps and brakes
    coffee: 0,
    fuel: more.includes('fuel') || more.includes('leak') ? FUEL : null, // only on some airports
    tokens: [], // of the trainee, the first one is next to the pilot
    skills: [],
    spent: [], // skills that are used up, like "flip-pilot"
    rerolls,
    extraRolls: rerolls,
    phase: 'talk', // talk -> dice -> talk ... -> over
    ready: [],
    won: false,
    reason: null,
    speed: null,
    news: [],
  };
  if (more.includes('trainee')) {
    const rest = [...ANY];
    while (rest.length) state.tokens.push(...rest.splice(Math.floor(random() * rest.length), 1));
  }
  state.skills = SKILLS.slice(0, plan.skills ?? 0);
  startRound(state, random);
  return state;
}

function startRound(state, random) {
  state.round += 1;
  Object.assign(state, {
    phase: 'talk',
    ready: [],
    placed: {}, // slot -> { role, value }
    dice: Object.fromEntries(ROLES.map((role) => [role,
      Array.from({ length: 4 }, (_, id) => ({ id, value: roll(random), used: false }))])),
    turn: state.round % 2 ? 'pilot' : 'copilot',
    reroll: null, // role -> dice ids, while a reroll is open
    trade: null, // { role, die }: wants to swap this die
    held: null, // { role, value }: a token of the trainee that must be placed
    bonus: null, // value of the extra die, the copilot places it
    used: [], // skills used in this round
    ends: null,
    arrivals: [],
    speed: null,
  });
  if (rerollRounds(state).includes(state.round)) state.rerolls += 1;
  // New planes come in.
  for (let i = 0; i < state.traffic[state.position]; i++) {
    if (state.planes.reduce((a, b) => a + b, 0) >= MAX_PLANES) break;
    const space = Math.min(state.planes.length - 1, state.position + roll(random, TRAFFIC) - 1);
    state.planes[space] += 1;
    state.arrivals.push(space);
  }
}
const rerollRounds = (state) => (AIRPORTS[state.airport - 1].hard ? [1] : [1, 5]);

const switched = (state, group) => SLOTS.filter((s) => s.group === group && state.switches[s.id]).length;
// Between these two the plane moves one space.
export const lowMark = (state) => 4 + switched(state, 'gear');
export const highMark = (state) => 8 + switched(state, 'flaps');
export const brakeMark = (state) => (has(state, 'ice') ? [0, 2, 3, 4, 5][switched(state, 'ice') / 2] : 2 * switched(state, 'brakes'));

function crash(state, reason) {
  state.phase = 'over';
  state.reason = reason;
}

// Flaps and brakes go in order. Does this field have to wait for the one before?
export function isLater(state, { id, group }) {
  const n = Number(id.at(-1));
  return ['flaps', 'brakes', 'ice'].includes(group) && n > 1 && !state.switches[`${id.slice(0, -1)}${n - 1}`];
}

// The special rules of some fields.
const FITS = {
  fuel: (state) => has(state, 'fuel'),
  coffee: (state, s, value, extra) => extra !== 'token',
  brakes: (state) => !has(state, 'ice'),
  ice: (state, { id }) => has(state, 'ice') && !state.switches[id],
  trainee: ({ tokens }, { role }, value, extra) => !extra && tokens.length > 0 && value !== (role === 'pilot' ? tokens[0] : tokens.at(-1)),
};

// `extra` is 'token' for a token of the trainee and 'bonus' for the extra die.
export function canPlace(state, role, id, value, extra = null) {
  const s = slotOf(id);
  if (!s || state.placed[id] || !s.values.includes(value)) return false;
  if (s.role && s.role !== role && extra !== 'bonus') return false;
  if (FITS[s.group] && !FITS[s.group](state, s, value, extra)) return false;
  return !isLater(state, s);
}

function stepsFor(state) {
  if (state.speed <= lowMark(state)) return 0;
  if (state.speed <= highMark(state)) return 1;
  return 2;
}

// Both dice of the axis or the engines, or null.
function bothOf({ placed }, name) {
  const [p, c] = [placed[`${name}-p`], placed[`${name}-c`]];
  return p && c ? [p.value, c.value] : null;
}

function addCoffee(state) { state.coffee = Math.min(MAX_COFFEE, state.coffee + 1); }

// The plane flies on, space by space.
function fly(state, steps) {
  for (let i = 0; i < steps; i++) {
    if (state.planes[state.position]) return crash(state, 'collision');
    if (state.position === state.planes.length - 1) return crash(state, 'overshoot');
    if (state.turns[state.position]?.includes(state.axis) === false) return crash(state, 'turn');
    state.position += 1;
  }
}

// Equal engine dice bring a new roll, but not more than there are.
function addReroll(state) {
  const rounds = rerollRounds(state);
  const coming = rounds.filter((r) => r > state.round).length;
  if (state.rerolls + coming < rounds.length + state.extraRolls) state.rerolls += 1;
}

const setSwitch = (state, s) => { state.switches[s.id] = true; };

// What a die does, for each group of fields.
const WORKS = {
  axis(state) {
    const both = bothOf(state, 'axis');
    if (!both) return;
    const [p, c] = both;
    state.axis += p - c;
    if (Math.abs(state.axis) >= 3) { crash(state, 'spin'); return; }
    if (state.wind !== null) state.wind = (state.wind + state.axis + 20) % 20;
    if (p === c && skill(state, 'level')) addCoffee(state);
  },
  engine(state) {
    const both = bothOf(state, 'engine');
    if (!both) return;
    const [p, c] = both;
    state.speed = p + c + windOf(state);
    if (p === c && skill(state, 'power')) addReroll(state);
    if (has(state, 'leak')) state.fuel -= Math.abs(p - c) + 1;
    if (has(state, 'leak') && state.fuel < 0) { crash(state, 'fuel'); return; }
    if (state.round === ROUNDS) return; // the last round is about the brakes
    const steps = stepsFor(state);
    state.news = [`moved-${steps}`];
    fly(state, steps);
  },
  radio(state, s, value) {
    const target = state.position + value - 1;
    const hit = state.planes[target] > 0;
    if (hit) state.planes[target] -= 1;
    state.news = [hit ? 'radio-hit' : 'radio-miss'];
  },
  gear: setSwitch,
  flaps: setSwitch,
  brakes: setSwitch,
  ice(state, { id }) {
    const pair = ['p', 'c'].map((side) => `ice-${side}${id.at(-1)}`);
    if (pair.every((x) => state.placed[x])) for (const x of pair) state.switches[x] = true;
  },
  fuel(state, s, value) { state.fuel -= value; },
  coffee: addCoffee,
};

function apply(state, s, value, random) {
  state.news = [];
  WORKS[s.group]?.(state, s, value);
  if (state.phase === 'over') return;
  const placed = (group) => SLOTS.some((x) => x.group === group && state.placed[x.id]);
  if (skill(state, 'extra') && !state.used.includes('extra') && placed('gear') && placed('flaps')) {
    state.used.push('extra');
    state.bonus = roll(random, TRAFFIC);
  }
}

// After a die: the next player, or the end of the round.
function advance(state, random) {
  if (state.phase === 'over' || state.held || state.bonus) return;
  const next = [other(state.turn), state.turn].find((role) => open(state, role).length);
  if (next) state.turn = next;
  else endRound(state, random);
}

function failReason(state) {
  if (state.planes.some(Boolean)) return 'traffic';
  if (switched(state, 'gear') < 3 || switched(state, 'flaps') < 4) return 'switches';
  if (state.axis !== 0) return 'tilted';
  if (state.tokens.length) return 'trainee';
  if (has(state, 'ice') && switched(state, 'ice') < 8) return 'ice';
  if (state.speed > brakeMark(state)) return 'fast';
  return null;
}

function endRound(state, random) {
  for (const name of ['axis', 'engine']) {
    if (!state.placed[`${name}-p`] || !state.placed[`${name}-c`]) return crash(state, 'missing');
  }
  if (has(state, 'fuel')) {
    if (!state.placed['fuel-1']) state.fuel -= LEAK;
    if (state.fuel < 0) return crash(state, 'fuel');
  }
  const last = state.planes.length - 1;
  if (state.round === ROUNDS) {
    const fail = failReason(state);
    if (fail) return crash(state, fail);
    state.phase = 'over';
    state.won = true;
    return;
  }
  if (state.round === ROUNDS - 1 && state.position < last) return crash(state, 'short');
  startRound(state, random);
}

function roleToAct(state) {
  if (state.trade) return other(state.trade.role);
  return state.held?.role ?? (state.bonus ? 'copilot' : state.turn);
}

// Who has to do something now?
export const toAct = (state) => roleToAct(state);

function put(state, role, id, value, extra) {
  if (!canPlace(state, role, id, value, extra)) return 'This die does not fit there.';
  state.placed[id] = { role: extra === 'bonus' ? slotOf(id).role ?? role : role, value, ...(extra && { extra }) };
  return null;
}

function useSkill(state, role, action, random) {
  const { id } = action;
  if (!skill(state, id)) return 'You do not have this skill.';
  if (state.held || state.bonus || state.trade) return 'Not now.';
  const die = open(state, role).find((d) => d.id === action.die);
  if (!die) return 'Pick one of your dice.';
  if (id === 'first') {
    if (state.used.includes('first') || state.turn !== role || Object.keys(state.placed).length) return 'Only before the first die of the round.';
    state.used.push('first');
    die.value = roll(random);
  } else if (id === 'flip') {
    if (state.spent.includes(`flip-${role}`)) return 'You used this skill.';
    state.spent.push(`flip-${role}`);
    die.value = 7 - die.value;
  } else if (id === 'swap') {
    if (state.used.includes('swap')) return 'You used this skill.';
    if (!open(state, other(role)).length) return 'The other one has no dice.';
    state.used.push('swap');
    state.trade = { role, die: die.id };
  } else return 'This skill works alone.';
  return null;
}

// Moves before the dice are rolled.
const TALK = {
  ready(state, role, action, now) {
    if (state.phase !== 'talk') return 'Not now.';
    if (!state.ready.includes(role)) state.ready.push(role);
    if (state.ready.length === 2) {
      state.phase = 'dice';
      if (has(state, 'clock')) state.ends = now + TIME;
    }
    return null;
  },
  // Before the flight: take another skill. The oldest one goes away.
  choose(state, role, { id }) {
    if (state.phase !== 'talk' || state.round !== 1 || !state.skills.length || !SKILLS.includes(id)) return 'Not now.';
    if (!skill(state, id)) state.skills = [...state.skills.slice(1), id];
    state.ready = [];
    return null;
  },
};

// Both pick dice for the new roll.
function pickDice(state, role, { t, dice }, random) {
  if (t !== 'pick' || state.reroll[role]) return 'Choose the dice for the new roll.';
  const ids = Array.isArray(dice) ? dice : [];
  if (!ids.every((id) => open(state, role).some((d) => d.id === id))) return 'Choose your own open dice.';
  state.reroll[role] = ids;
  if (!ROLES.every((r) => state.reroll[r])) return null;
  for (const r of ROLES) {
    for (const id of state.reroll[r]) state.dice[r].find((d) => d.id === id).value = roll(random);
  }
  state.reroll = null;
  return null;
}

function swapDice(state, role, { t, die }) {
  const mine = open(state, role).find((d) => d.id === die);
  if (t !== 'trade' || state.trade.role === role || !mine) return 'First swap the dice.';
  const theirs = state.dice[state.trade.role].find((d) => d.id === state.trade.die);
  [mine.value, theirs.value] = [theirs.value, mine.value];
  state.trade = null;
  return null;
}

// A token or an extra die. It may also be put away.
function placeExtra(state, role, { t, slot }, random) {
  const extra = state.held ? 'token' : 'bonus';
  if (t !== 'extra' || toAct(state) !== role) return extra === 'token' ? 'First place the token.' : 'First place the extra die.';
  const { value } = state.held ?? { value: state.bonus };
  const error = slot ? put(state, role, slot, value, extra) : null;
  if (error) return error;
  state.held = null;
  if (extra === 'bonus') state.bonus = null;
  if (slot) apply(state, slotOf(slot), value, random);
  advance(state, random);
  return null;
}

function placeDie(state, role, action, random) {
  if (state.turn !== role) return 'It is not your turn.';
  const die = open(state, role).find((d) => d.id === action.die);
  if (!die) return 'Pick one of your dice.';
  const change = Number(action.change ?? 0);
  const value = die.value + change;
  if (!Number.isInteger(change) || Math.abs(change) > state.coffee) return 'Not enough coffee.';
  const error = put(state, role, action.slot, value, null);
  if (error) return error;
  die.used = true;
  state.coffee -= Math.abs(change);
  const s = slotOf(action.slot);
  if (s.group === 'trainee') {
    state.news = [];
    state.held = { role, value: role === 'pilot' ? state.tokens.shift() : state.tokens.pop() };
  } else apply(state, s, value, random);
  advance(state, random);
  return null;
}

const DICE = {
  skill: useSkill,
  reroll(state) {
    if (!state.rerolls) return 'No new roll left.';
    state.rerolls -= 1;
    state.reroll = {};
    for (const r of ROLES) if (state.dice[r].every((d) => d.used)) state.reroll[r] = [];
    return null;
  },
  place: placeDie,
};

export function act(state, player, action, random = Math.random, now = Date.now()) {
  const role = state.roles[player];
  const { t } = action;
  if (!role) return 'You can join the next game.';
  if (state.phase === 'over') return 'The flight is over.';
  if (Object.hasOwn(TALK, t)) return TALK[t](state, role, action, now);
  if (state.phase !== 'dice') return t === 'time' ? null : 'First talk about your plan. Then roll.';
  if (state.ends && now >= state.ends) {
    // Dice that are left do not count.
    state.news = [];
    endRound(state, random);
    return null;
  }
  if (t === 'time') return null;
  if (state.reroll) return pickDice(state, role, action, random);
  if (state.trade) return swapDice(state, role, action);
  if (state.held || state.bonus) return placeExtra(state, role, action, random);
  return Object.hasOwn(DICE, t) ? DICE[t](state, role, action, random) : 'Unknown action.';
}

export function viewFor(state, player, now = Date.now()) {
  const role = state.roles[player] ?? null;
  const { ends, ...open_ } = state;
  return {
    ...open_,
    role,
    ...(ends && state.phase === 'dice' && { left: Math.max(0, ends - now) }),
    dice: Object.fromEntries(ROLES.map((r) => [r, state.phase === 'over' || (r === role && state.phase === 'dice')
      ? state.dice[r] : state.dice[r].map(({ id, used }) => ({ id, used }))])),
    reroll: state.reroll && { mine: Boolean(state.reroll[role]) },
    marks: { low: lowMark(state), high: highMark(state), brake: brakeMark(state) },
  };
}

// How high and how far away is the plane, and how should it be?
// The plan is a straight line: from 6000 ft at the start down to the airport in round 7.
export const START_HEIGHT = 6000; // ft

function timeState(behind) {
  if (Math.abs(behind) < 1) return 'good';
  if (behind > 0) return 'late';
  return 'early';
}

export function flightPlan({ round, speed, position, planes }) {
  const all = planes.length - 1;
  const now = Math.min(ROUNDS, speed === null ? round : round + 1); // after the engines, the plane is on its new space
  const left = (ROUNDS - now) / (ROUNDS - 1); // 1 at the start, 0 at the end
  const distance = all - position;
  const behind = distance - all * left;
  return {
    height: Math.round(START_HEIGHT * left),
    distance,
    planHeight: Math.round((START_HEIGHT * distance) / all / 100) * 100,
    planDistance: Math.round(all * left),
    state: timeState(behind),
  };
}
