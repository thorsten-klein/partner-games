// Kompromat: two agents fight for four missions a round. Get close to 21.
import { shuffle } from '../shared/random.js';

export const LIMIT = 21;
export const TOO_FAMOUS = 9;
const EQUIPMENT = [0.5, 1, 1, 2, 3, 4, 5, 6, 7, 7, 7, 8, 9, 10]; // 1 also counts as 11
const SETS = [0, 2, 6, 12]; // points for 0, 1, 2, 3 cards of a kind

// 25 missions and 4 traps. The mission names and most items are our own.
const target = (name, icon, points) => ({ kind: 'target', name, icon, points });
const item = (name, icon, use, text) => ({ kind: 'item', name, icon, use, text, points: 1 });
export const MISSIONS = [
  target('The Informant', ':detective:', 5), target('The Double Agent', ':masks:', 5),
  target('The Pursuit', ':car:', 4), target('The Night Train', ':train:', 4), target('The Vault', ':bank:', 4),
  target('The Embassy', ':bank:', 3), target('The Yacht', ':motorboat:', 3), target('The Casino', ':casino:', 3), target('The Opera', ':violin:', 3),
  target('The Hotel', ':hotel:', 2), target('The Rooftop', ':skyline:', 2), target('The Courier', ':scooter:', 2), target('The Tunnel', ':subway:', 2), target('The Phone Box', ':phone:', 2),
  ...[1, 2, 3].map(() => ({ kind: 'document', name: 'Document', icon: ':paper:' })),
  ...[1, 2, 3].map(() => ({ kind: 'code', name: 'Code', icon: ':lock:' })),
  item('Night Vision', ':goggles:', 'peek', 'See the next 5 cards of your deck.'),
  item('Wiretap', ':headphones:', 'tap', 'See all cards of the other agent at one mission.'),
  item('Fake Papers', ':idcard:', 'calm', 'Give back 2 notoriety.'),
  item('Second Thoughts', ':back:', 'undo', 'Put your last hidden card under your deck.'),
  item('Leak', ':newspaper:', 'leak', 'The other agent gets 1 notoriety.'),
  ...[1, 1, 2, 3].map((marks) => ({ kind: 'trap', name: 'Counterintelligence', icon: ':bang:', marks })),
];

// The best total. Ones become 11 as long as it fits.
export function total(cards) {
  let sum = cards.reduce((a, b) => a + b, 0);
  for (const card of cards) if (card === 1 && sum + 10 <= LIMIT) sum += 10;
  return sum;
}
export const isBust = (cards) => total(cards) > LIMIT;

export const other = (state, id) => state.players.find((p) => p !== id);

export function newGame({ players, rounds = 6, random = Math.random }) {
  const state = {
    players: shuffle(players, random),
    rounds,
    round: 0,
    phase: 'play', // play -> reveal -> play ... -> over
    missions: [], // the deck
    row: [], // { card, trap }
    fame: Object.fromEntries(players.map((id) => [id, 0])), // notoriety
    won: Object.fromEntries(players.map((id) => [id, []])),
    used: [], // items that are used up
    winner: null,
    reason: null,
  };
  state.missions = shuffle(MISSIONS.map((_, i) => i), random);
  newRound(state, random);
  return state;
}

function drawMission(state, random, plain) {
  const traps = [];
  let card = state.missions.pop();
  const again = () => plain && MISSIONS[card]?.kind === 'trap';
  while (again()) {
    traps.push(card);
    card = state.missions.pop();
  }
  if (traps.length) state.missions = shuffle([...state.missions, ...traps], random);
  return card ?? null;
}

function newRound(state, random) {
  state.round += 1;
  state.phase = 'play';
  state.row = [0, 1, 2, 3].map(() => {
    const card = drawMission(state, random, false);
    return MISSIONS[card]?.kind === 'trap' ? { card: drawMission(state, random, true), trap: card } : { card, trap: null };
  }).filter((m) => m.card !== null);
  state.decks = Object.fromEntries(state.players.map((id) => [id, shuffle(EQUIPMENT, random)]));
  state.tries = Object.fromEntries(state.players.map((id) => [id, state.row.map(() => [])]));
  state.tapped = Object.fromEntries(state.players.map((id) => [id, []])); // missions with a wiretap
  state.peeked = Object.fromEntries(state.players.map((id) => [id, []]));
  state.reveal = null;
  state.turn = null;
  startTurn(state, state.players[(state.round - 1) % 2]);
}

const canGo = (state, id) => state.decks[id].length > 0 && state.tries[id].some((cards) => !cards.length);

// The player sees the first card, then picks a mission for it.
function startTurn(state, id) {
  const next = [id, other(state, id)].find((p) => canGo(state, p));
  if (!next) return startReveal(state, 0);
  state.turn = { id: next, card: state.decks[next].shift(), mission: null };
}

function startReveal(state, mission) {
  state.phase = 'reveal';
  state.turn = null;
  const [first, second] = [state.players[(state.round - 1) % 2], state.players[state.round % 2]];
  const cards = (id) => state.tries[id][mission];
  const bust = [first, second].filter((id) => isBust(cards(id)));
  const perfect = [first, second].filter((id) => total(cards(id)) === LIMIT && state.fame[id] > 0);
  const fair = [first, second].filter((id) => cards(id).length && !bust.includes(id));
  // Highest total wins. On a tie the player with more cards.
  fair.sort((a, b) => total(cards(b)) - total(cards(a)) || cards(b).length - cards(a).length);
  const [a, b] = fair;
  const tie = b && total(cards(a)) === total(cards(b)) && cards(a).length === cards(b).length;
  const winner = a && !tie ? a : null;
  state.reveal = { mission, winner, bust, perfect };
  for (const id of bust) addFame(state, id, 1);
  if (winner && state.phase !== 'over') {
    const { card, trap } = state.row[mission];
    state.won[winner].push(card);
    if (trap !== null) addFame(state, winner, MISSIONS[trap].marks);
  }
}

function addFame(state, id, count) {
  if (state.phase === 'over') return;
  state.fame[id] += count;
  if (state.fame[id] >= TOO_FAMOUS) finish(state, other(state, id), 'fame');
}

export function points(won, fame) {
  const cards = won.map((i) => MISSIONS[i]);
  const set = (kind) => SETS[cards.filter((c) => c.kind === kind).length];
  return cards.reduce((sum, c) => sum + (c.points ?? 0), 0) + set('document') + set('code') + fame;
}

function finish(state, winner, reason) {
  Object.assign(state, { phase: 'over', winner, reason, turn: null });
}

function leaderOf(diff, a, b) {
  if (diff > 0) return a;
  if (diff < 0) return b;
  return null;
}

function afterReveal(state, random) {
  if (state.reveal.mission + 1 < state.row.length) return startReveal(state, state.reveal.mission + 1);
  if (state.round < state.rounds && state.missions.length >= 4) return newRound(state, random);
  const [a, b] = state.players;
  const diff = points(state.won[a], state.fame[a]) - points(state.won[b], state.fame[b]) || state.fame[a] - state.fame[b];
  finish(state, leaderOf(diff, a, b), 'points');
}

const ITEMS = {
  peek(state, id) {
    if (state.phase !== 'play' || !state.decks[id].length) return 'Use this while you have cards to draw.';
    state.peeked[id] = state.decks[id].slice(0, 5);
  },
  tap(state, id, { mission }) {
    if (state.phase !== 'play' || !state.tries[other(state, id)][mission]?.length) return 'Pick a mission where the other agent has cards.';
    state.tapped[id].push(mission);
  },
  calm(state, id) {
    if (!state.fame[id]) return 'You have no notoriety.';
    state.fame[id] = Math.max(0, state.fame[id] - 2);
  },
  undo(state, id) {
    const { turn } = state;
    if (turn?.id !== id || turn.mission === null || state.tries[id][turn.mission].length < 2) return 'Use this right after you drew a hidden card.';
    state.decks[id].push(state.tries[id][turn.mission].pop());
  },
  leak(state, id) { addFame(state, other(state, id), 1); },
};

function playItem(state, player, action) {
  const card = MISSIONS[action.card];
  if (card?.kind !== 'item' || !state.won[player].includes(action.card)) return 'You do not have this item.';
  if (state.used.includes(action.card)) return 'This item is used up.';
  const error = ITEMS[card.use](state, player, action);
  if (!error) state.used.push(action.card);
  return error ?? null;
}

// The cards are open: go on, or give back a notoriety first.
function actReveal(state, player, { t }, random) {
  if (t === 'next') { afterReveal(state, random); return null; }
  if (t !== 'calm') return 'Unknown action.';
  if (!state.reveal.perfect.includes(player) || !state.fame[player]) return 'Only for exactly 21.';
  state.reveal.perfect = state.reveal.perfect.filter((id) => id !== player);
  state.fame[player] -= 1;
  return null;
}

function goTo(state, player, mission) {
  const { turn } = state;
  const tries = state.tries[player];
  if (turn.mission !== null) return 'You are at a mission already.';
  if (!tries[mission]) return 'Pick a mission.';
  if (tries[mission].length) return 'You were at this mission already.';
  tries[mission].push(turn.card);
  turn.mission = mission;
  turn.card = null;
  return null;
}

function drawCard(state, player) {
  const cards = state.tries[player][state.turn.mission];
  if (isBust(cards)) return 'You are over 21. Stop here.';
  if (!state.decks[player].length) return 'You have no cards left.';
  cards.push(state.decks[player].shift());
  state.peeked[player] = state.peeked[player].slice(1);
  return null;
}

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (state.phase === 'over') return 'The game is over.';
  if (action.t === 'item') return playItem(state, player, action);
  if (state.phase === 'reveal') return actReveal(state, player, action, random);
  if (state.turn.id !== player) return 'It is not your turn.';
  if (action.t === 'go') return goTo(state, player, action.mission);
  if (state.turn.mission === null) return 'Pick a mission first.';
  if (action.t === 'draw') return drawCard(state, player);
  if (action.t !== 'stop') return 'Unknown action.';
  startTurn(state, other(state, player));
  return null;
}

export function viewFor(state, player) {
  const { missions, decks, tries, tapped, peeked, turn, ...open } = state;
  const shown = (owner, m) => state.phase === 'over' || owner === player
    || (state.phase === 'reveal' && m <= state.reveal.mission) || tapped[player]?.includes(m);
  return {
    ...open,
    decks: Object.fromEntries(state.players.map((id) => [id, decks[id].length])),
    // The first card lies open, the others are null for the other agent.
    tries: Object.fromEntries(state.players.map((id) => [id,
      tries[id].map((cards, m) => cards.map((c, i) => (i === 0 || shown(id, m) ? c : null)))])),
    peeked: peeked[player] ?? [],
    turn: turn && { ...turn, card: turn.id === player ? turn.card : null },
  };
}
