// Bomb Busters: find equal wires and cut them. Do not touch the red ones.
import { shuffle } from '../shared/random.js';

// Our own missions. `from` means: so many markers are shown, some are not in the bomb.
export const MISSIONS = [
  { blue: 6 },
  { blue: 8, yellow: 2 },
  { blue: 10, red: 1 },
  { blue: 12, yellow: 2, red: 1 },
  { blue: 12, yellow: 2, yellowFrom: 3, red: 1 },
  { blue: 12, yellow: 4, red: 1 },
  { blue: 12, red: 1, redFrom: 2 },
  { blue: 12, yellow: 2, yellowFrom: 3, red: 1, redFrom: 2 },
  { blue: 12, yellow: 4, red: 2, redFrom: 3 },
  { blue: 12, yellow: 4, red: 3 },
];

// Wires are sorted by `size`: yellow 4.1 comes after blue 4, red 4.5 after that.
export function newGame({ players, mission = 1, relaxed = false, random = Math.random }) {
  const plan = MISSIONS[mission - 1];
  const wires = [];
  for (let n = 1; n <= plan.blue; n++) {
    for (let i = 0; i < 4; i++) wires.push({ kind: 'blue', value: n, size: n });
  }
  const markers = {};
  for (const [kind, extra] of [['yellow', 0.1], ['red', 0.5]]) {
    const count = plan[kind] ?? 0;
    const top = Math.min(plan.blue, 11);
    const shown = shuffle(Array.from({ length: top }, (_, i) => i + 1), random).slice(0, plan[`${kind}From`] ?? count);
    for (const n of shown.slice(0, count)) wires.push({ kind, value: kind, size: n + extra });
    markers[kind] = { sizes: shown.map((n) => n + extra).sort((a, b) => a - b), count };
  }
  // Two players have two stands each. With three, the captain has two.
  const owners = players.length === 2 ? [...players, ...players]
    : players.length === 3 ? [...players, players[0]] : [...players];
  const stands = owners.map((owner) => ({ owner, wires: [] }));
  shuffle(wires, random).forEach((wire, i) =>
    stands[i % stands.length].wires.push({ ...wire, id: i, cut: false, info: null }));
  stands.forEach((stand) => stand.wires.sort((a, b) => a.size - b.size));
  const lives = Math.max(3, players.length) + (relaxed ? 3 : 0);
  return {
    mission,
    blue: plan.blue,
    players,
    stands,
    markers,
    lives,
    maxLives: lives,
    detector: [...players], // who still has the double detector
    phase: 'info', // info -> play -> over
    turn: players[0],
    news: null,
    won: false,
  };
}

const allWires = (state) => state.stands.flatMap((stand) => stand.wires);
const wiresOf = (state, player) =>
  state.stands.filter((stand) => stand.owner === player).flatMap((stand) => stand.wires);
const uncut = (wires) => wires.filter((wire) => !wire.cut);

function nextTurn(state) {
  if (!uncut(allWires(state)).length) {
    state.phase = 'over';
    state.won = true;
    return;
  }
  let i = state.players.indexOf(state.turn);
  do i = (i + 1) % state.players.length; while (!uncut(wiresOf(state, state.players[i])).length);
  state.turn = state.players[i];
}

function explode(state) {
  state.phase = 'over';
  state.news.end = true;
}

export function act(state, player, action) {
  if (!state.players.includes(player)) return 'You can join the next game.';

  if (action.t === 'info') {
    if (state.phase !== 'info') return 'Not now.';
    const stand = state.stands.find((s) => s.owner === player && s.wires.some((w) => w.id === action.wire));
    const wire = stand?.wires.find((w) => w.id === action.wire);
    if (!wire) return 'Pick one of your own wires.';
    if (wire.kind !== 'blue') return 'Show a blue wire.';
    stand.wires.forEach((w) => { w.info = null; });
    wire.info = wire.value;
    if (state.stands.every((s) => s.wires.some((w) => w.info))) state.phase = 'play';
    return null;
  }

  if (state.phase !== 'play') return 'Not now.';
  if (state.turn !== player) return 'It is not your turn.';
  const mine = uncut(wiresOf(state, player));

  switch (action.t) {
    case 'cut': {
      const { value, wires: ids } = action;
      if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2 || ids[0] === ids[1]) return 'Pick a wire of another player.';
      const own = mine.filter((wire) => wire.value === value && wire.kind !== 'red');
      if (!own.length) return 'You must have that wire yourself.';
      const stand = state.stands.find((s) => s.owner !== player && s.wires.some((w) => w.id === ids[0]));
      const targets = stand?.wires.filter((w) => ids.includes(w.id) && !w.cut) ?? [];
      if (targets.length !== ids.length) return 'Pick closed wires on one stand of another player.';
      if (ids.length === 2) {
        if (!state.detector.includes(player)) return 'You used your double detector.';
        if (value === 'yellow') return 'The double detector works for numbers only.';
        state.detector = state.detector.filter((id) => id !== player);
      }
      const hit = targets.find((wire) => wire.value === value);
      state.news = { type: hit ? 'hit' : 'miss', by: player, to: stand.owner, value, wires: ids };
      if (hit) {
        hit.cut = true;
        // Use the wire that the others already know.
        (own.find((wire) => wire.info) ?? own[0]).cut = true;
      } else {
        const safe = targets.find((wire) => wire.kind !== 'red');
        if (!safe) {
          state.news.type = 'red';
          return explode(state) ?? null;
        }
        safe.info = safe.value;
        state.news.real = safe.value;
        state.lives -= 1;
        if (!state.lives) return explode(state) ?? null;
      }
      nextTurn(state);
      return null;
    }
    case 'solo': {
      const own = mine.filter((wire) => wire.value === action.value && wire.kind !== 'red');
      if (!own.length) return 'Pick one of your values.';
      if (own.length !== uncut(allWires(state)).filter((wire) => wire.value === action.value).length) {
        return 'You can only cut alone if you have all wires that are left of it.';
      }
      own.forEach((wire) => { wire.cut = true; });
      state.news = { type: 'solo', by: player, value: action.value, count: own.length };
      nextTurn(state);
      return null;
    }
    case 'reds':
      if (mine.some((wire) => wire.kind !== 'red')) return 'You can do this when only red wires are left.';
      mine.forEach((wire) => { wire.cut = true; });
      state.news = { type: 'reds', by: player };
      nextTurn(state);
      return null;
    default:
      return 'Unknown action.';
  }
}

export function viewFor(state, player) {
  const over = state.phase === 'over';
  const cut = {};
  for (const wire of allWires(state)) if (wire.cut) cut[wire.value] = (cut[wire.value] ?? 0) + 1;
  return {
    ...state,
    cut, // value -> number of cut wires
    stands: state.stands.map(({ owner, wires }) => ({
      owner,
      wires: wires.map((wire) => (over || wire.cut || owner === player
        ? wire : { id: wire.id, cut: false, info: wire.info })),
    })),
  };
}
