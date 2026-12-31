// Sky Team: pilot and copilot land a plane with dice, in silence.
export const ROLES = ['pilot', 'copilot'];
export const ROUNDS = 7;
export const MAX_COFFEE = 3;
export const LEAK = 6; // fuel that is lost if nobody looks after it
const REROLL_ROUNDS = [1, 5];

// Our own airports: planes on each space of the way. The last space is the airport.
export const AIRPORTS = [
  { name: 'Quiet Bay', planes: [0, 0, 1, 0, 1, 1, 1] },
  { name: 'Green Hills', planes: [0, 0, 1, 2, 1, 1, 1] },
  { name: 'Old Harbor', planes: [0, 1, 1, 2, 1, 2, 1] },
  { name: 'Big City', planes: [0, 1, 2, 2, 2, 1, 2] },
  { name: 'Foggy Island', planes: [0, 0, 1, 0, 1, 1, 1], fuel: 20 },
  { name: 'Long Valley', planes: [0, 0, 1, 1, 1, 1, 1], fuel: 18 },
  { name: 'Storm Peak', planes: [0, 1, 1, 2, 1, 1, 1], fuel: 18 },
];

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
  slot('coffee-1', null, ANY, 'coffee'), slot('coffee-2', null, ANY, 'coffee'), slot('coffee-3', null, ANY, 'coffee'),
  slot('fuel-1', null, ANY, 'fuel'),
];
const slotOf = (id) => SLOTS.find((s) => s.id === id);

export function newGame({ pilot, copilot, airport = 1, rerolls = 0, random = Math.random }) {
  const state = {
    roles: { [pilot]: 'pilot', [copilot]: 'copilot' },
    airport,
    planes: [...AIRPORTS[airport - 1].planes],
    position: 0, // space of the plane, the airport is the last one
    round: 0,
    axis: 0, // above 0 leans to the pilot, 3 is a crash
    switches: {}, // open gear, flaps and brakes
    coffee: 0,
    fuel: AIRPORTS[airport - 1].fuel ?? null, // only on some airports
    rerolls,
    phase: 'talk', // talk -> dice -> talk ... -> over
    ready: [],
    won: false,
    reason: null,
    speed: null,
    news: [],
  };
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
      Array.from({ length: 4 }, (_, id) => ({ id, value: 1 + Math.floor(random() * 6), used: false }))])),
    turn: state.round % 2 ? 'pilot' : 'copilot',
    reroll: null, // role -> dice ids, while a reroll is open
    speed: null,
  });
  if (REROLL_ROUNDS.includes(state.round)) state.rerolls += 1;
}

const switched = (state, group) => SLOTS.filter((s) => s.group === group && state.switches[s.id]).length;
// Between these two the plane moves one space.
export const lowMark = (state) => 4 + switched(state, 'gear');
export const highMark = (state) => 8 + switched(state, 'flaps');
export const brakeMark = (state) => 2 * switched(state, 'brakes');

function crash(state, reason) {
  state.phase = 'over';
  state.reason = reason;
}

export function canPlace(state, role, id, value) {
  const s = slotOf(id);
  if (!s || state.placed[id] || (s.role && s.role !== role) || !s.values.includes(value)) return false;
  if (s.group === 'fuel' && !Number.isInteger(state.fuel)) return false;
  // Flaps and brakes go in order.
  if (s.group === 'flaps' || s.group === 'brakes') {
    const [name, n] = id.split('-');
    if (Number(n) > 1 && !state.switches[`${name}-${n - 1}`]) return false;
  }
  return true;
}

function apply(state, s, value) {
  state.news = [];
  const both = (name) => {
    const [p, c] = [state.placed[`${name}-p`], state.placed[`${name}-c`]];
    return p && c ? [p.value, c.value] : null;
  };
  if (s.group === 'axis' && both('axis')) {
    const [p, c] = both('axis');
    state.axis += p - c;
    if (Math.abs(state.axis) >= 3) crash(state, 'spin');
  }
  if (s.group === 'engine' && both('engine')) {
    const [p, c] = both('engine');
    state.speed = p + c;
    if (state.round === ROUNDS) return; // the last round is about the brakes
    const steps = state.speed <= lowMark(state) ? 0 : state.speed <= highMark(state) ? 1 : 2;
    state.news = [`moved-${steps}`];
    for (let i = 0; i < steps; i++) {
      if (state.planes[state.position]) return crash(state, 'collision');
      if (state.position === state.planes.length - 1) return crash(state, 'overshoot');
      state.position += 1;
    }
  }
  if (s.group === 'radio') {
    const target = state.position + value - 1;
    const hit = state.planes[target] > 0;
    if (hit) state.planes[target] -= 1;
    state.news = [hit ? 'radio-hit' : 'radio-miss'];
  }
  if (['gear', 'flaps', 'brakes'].includes(s.group)) state.switches[s.id] = true;
  if (s.group === 'fuel') state.fuel -= value;
  if (s.group === 'coffee') state.coffee = Math.min(MAX_COFFEE, state.coffee + 1);
}

function endRound(state, random) {
  for (const name of ['axis', 'engine']) {
    if (!state.placed[`${name}-p`] || !state.placed[`${name}-c`]) return crash(state, 'missing');
  }
  if (Number.isInteger(state.fuel)) {
    if (!state.placed['fuel-1']) state.fuel -= LEAK;
    if (state.fuel < 0) return crash(state, 'fuel');
  }
  const last = state.planes.length - 1;
  if (state.round === ROUNDS) {
    const fail = state.planes.some(Boolean) ? 'traffic'
      : switched(state, 'gear') < 3 || switched(state, 'flaps') < 4 ? 'switches'
        : state.axis !== 0 ? 'tilted' : state.speed > brakeMark(state) ? 'fast' : null;
    if (fail) return crash(state, fail);
    state.phase = 'over';
    state.won = true;
    return;
  }
  if (state.round === ROUNDS - 1 && state.position < last) return crash(state, 'short');
  startRound(state, random);
}

export function act(state, player, action, random = Math.random) {
  const role = state.roles[player];
  if (!role) return 'You can join the next game.';
  if (state.phase === 'over') return 'The flight is over.';
  if (action.t === 'ready') {
    if (state.phase !== 'talk') return 'Not now.';
    if (!state.ready.includes(role)) state.ready.push(role);
    if (state.ready.length === 2) state.phase = 'dice';
    return null;
  }
  if (state.phase !== 'dice') return 'First talk about your plan. Then roll.';
  const dice = state.dice[role];

  if (state.reroll) {
    if (action.t !== 'pick' || state.reroll[role]) return 'Choose the dice for the new roll.';
    const ids = Array.isArray(action.dice) ? action.dice : [];
    if (ids.some((id) => !dice.some((d) => d.id === id && !d.used))) return 'Choose your own open dice.';
    state.reroll[role] = ids;
    if (ROLES.every((r) => state.reroll[r])) {
      for (const r of ROLES) {
        for (const id of state.reroll[r]) state.dice[r].find((d) => d.id === id).value = 1 + Math.floor(random() * 6);
      }
      state.reroll = null;
    }
    return null;
  }
  if (action.t === 'reroll') {
    if (!state.rerolls) return 'No new roll left.';
    state.rerolls -= 1;
    state.reroll = {};
    for (const r of ROLES) if (state.dice[r].every((d) => d.used)) state.reroll[r] = [];
    return null;
  }
  if (action.t !== 'place') return 'Unknown action.';
  if (state.turn !== role) return 'It is not your turn.';
  const die = dice.find((d) => d.id === action.die && !d.used);
  if (!die) return 'Pick one of your dice.';
  const change = Number(action.change ?? 0);
  const value = die.value + change;
  if (!Number.isInteger(change) || Math.abs(change) > state.coffee) return 'Not enough coffee.';
  if (!canPlace(state, role, action.slot, value)) return 'This die does not fit there.';
  die.used = true;
  state.coffee -= Math.abs(change);
  state.placed[action.slot] = { role, value };
  apply(state, slotOf(action.slot), value);
  if (state.phase === 'over') return null;
  if (Object.keys(state.placed).length === 8) endRound(state, random);
  else state.turn = ROLES.find((r) => r !== role);
  return null;
}

export function viewFor(state, player) {
  const role = state.roles[player] ?? null;
  return {
    ...state,
    role,
    dice: Object.fromEntries(ROLES.map((r) => [r, state.phase === 'over' || (r === role && state.phase === 'dice')
      ? state.dice[r] : state.dice[r].map(({ id, used }) => ({ id, used }))])),
    reroll: state.reroll && { mine: Boolean(state.reroll[role]) },
    marks: { low: lowMark(state), high: highMark(state), brake: brakeMark(state) },
  };
}
