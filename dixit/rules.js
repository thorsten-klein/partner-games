// Dixit: one tells a story to a picture, the others hide it among theirs.
// Two players are a team against the ghost rabbit. Its pictures come from the deck, and both look for
// the picture of the other one. Then `race` has the points, and not `points`.
import { shuffle } from '../shared/random.js';

export const HAND = 6;
const GHOST_CARDS = 4;
const GHOST_POINTS = 3; // for the team or the rabbit, each round

export function newGame({ players, pictures, own = false, theme = null, goal = 30, random = Math.random }) {
  const state = {
    players: [...players], own, theme, goal, teller: players[0], round: 0,
    deck: shuffle(Array.from({ length: pictures }, (_, i) => i), random), trash: [],
    hands: Object.fromEntries(players.map((id) => [id, []])),
    points: Object.fromEntries(players.map((id) => [id, 0])),
    race: players.length === 2 ? { team: 0, ghost: 0 } : null,
  };
  newRound(state, random);
  return state;
}

// With three players the others give two pictures each.
export const cardsEach = (state) => (state.players.length === 3 ? 2 : 1);

// Takes up to `n` cards from the deck. An empty deck gets the old cards again.
function draw(state, n, random) {
  const cards = [];
  while (cards.length < n) {
    if (!state.deck.length) state.deck = shuffle(state.trash.splice(0), random);
    if (!state.deck.length) break;
    cards.push(state.deck.pop());
  }
  return cards;
}

function newRound(state, random) {
  state.round += 1;
  for (const id of state.players) state.hands[id].push(...draw(state, HAND - state.hands[id].length, random));
  Object.assign(state, {
    phase: 'tell', // tell -> hide -> vote -> show -> tell ... -> over
    clue: null, table: [], votes: {}, gained: {},
  });
}

const others = (state) => state.players.filter((id) => id !== state.teller);
const voters = (state) => (state.race ? state.players : others(state));

function checkHidden(state, random) {
  if (!others(state).every((id) => state.table.filter((c) => c.by === id).length >= cardsEach(state))) return;
  if (state.race) state.table.push(...draw(state, GHOST_CARDS, random).map((card) => ({ card, by: null })));
  state.table = shuffle(state.table, random);
  state.phase = 'vote';
}

// The team needs both right votes. Nobody can vote for the own picture, so each other one of a player is right.
function scoreRace(state) {
  const both = Object.values(state.votes).every((vote) => state.table[vote].by !== null);
  const winner = both ? 'team' : 'ghost';
  state.race[winner] += GHOST_POINTS;
  state.gained = { [winner]: GHOST_POINTS };
}

function checkVotes(state) {
  if (!voters(state).every((id) => state.votes[id] !== undefined)) return;
  state.phase = 'show';
  if (state.race) scoreRace(state); else score(state);
}

function score(state) {
  const right = state.table.findIndex((c) => c.by === state.teller);
  const found = others(state).filter((id) => state.votes[id] === right);
  const add = (id, n) => { state.gained[id] = (state.gained[id] ?? 0) + n; };
  // Too easy or too hard: the teller gets nothing.
  if (found.length === 0 || found.length === others(state).length) others(state).forEach((id) => add(id, 2));
  else [state.teller, ...found].forEach((id) => add(id, 3));
  for (const vote of Object.values(state.votes)) {
    const { by } = state.table[vote];
    if (by !== state.teller) add(by, 1);
  }
  for (const [id, n] of Object.entries(state.gained)) if (id in state.points) state.points[id] += n;
}

const playCard = (hand, card) => hand.splice(hand.indexOf(card), 1);

// All moves. They return what is wrong, or null.
const ACTIONS = {
  tell(state, action, { player, teller, hand }) {
    if (state.phase !== 'tell' || !teller) return 'Not now.';
    const clue = String(action.clue ?? '').trim().slice(0, 80);
    const card = Number(action.card);
    if (!hand.includes(card)) return 'Pick a picture first.';
    if (!clue) return 'Write a word or a sentence.';
    playCard(hand, card);
    Object.assign(state, { clue, table: [{ card, by: player }], phase: 'hide' });
    return null;
  },
  hide(state, { card }, { player, teller, hand, random }) {
    if (state.phase !== 'hide' || teller) return 'Not now.';
    if (state.table.filter((c) => c.by === player).length >= cardsEach(state)) return 'You already gave your picture.';
    if (!hand.includes(card)) return 'Pick one of your pictures.';
    playCard(hand, card);
    state.table.push({ card, by: player });
    checkHidden(state, random);
    return null;
  },
  vote(state, { i }, { player }) {
    if (state.phase !== 'vote' || !voters(state).includes(player)) return 'Not now.';
    if (state.votes[player] !== undefined) return 'You already voted.';
    if (!state.table[i]) return 'Pick a picture.';
    if (state.table[i].by === player) return 'You cannot pick your own picture.';
    state.votes[player] = i;
    checkVotes(state);
    return null;
  },
  next(state, action, { random }) {
    if (state.phase !== 'show') return 'Not now.';
    state.trash.push(...state.table.map((c) => c.card));
    if (Object.values(state.race ?? state.points).some((n) => n >= state.goal)) {
      state.phase = 'over';
      if (state.race) state.won = state.race.team > state.race.ghost;
      return null;
    }
    state.teller = state.players[(state.players.indexOf(state.teller) + 1) % state.players.length];
    newRound(state, random);
    return null;
  },
};

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (!Object.hasOwn(ACTIONS, action.t)) return 'Unknown action.';
  return ACTIONS[action.t](state, action, { player, teller: player === state.teller, hand: state.hands[player], random });
}

function tableFor(show, table, state, player) {
  if (show) return table;
  if (state.phase === 'vote') return table.map(({ card, by }) => ({ card, mine: by === player }));
  return [];
}

export function viewFor(state, player) {
  const { hands, deck, trash, table, votes, ...open } = state;
  const show = state.phase === 'show' || state.phase === 'over';
  return {
    ...open,
    hand: hands[player] ?? null,
    each: cardsEach(state),
    given: table.filter((c) => c.by === player).length,
    done: state.phase === 'hide' ? others(state).filter((id) => table.filter((c) => c.by === id).length >= cardsEach(state)) : Object.keys(votes),
    table: tableFor(show, table, state, player),
    votes: show ? votes : null,
    myVote: votes[player] ?? null,
  };
}

function leave(state, player, random) {
  const i = state.players.indexOf(player);
  const wasTeller = state.teller === player;
  const back = state.table.filter((c) => c.by !== player);
  state.players.splice(i, 1);
  delete state.points[player];
  delete state.votes[player];
  state.trash.push(...state.hands[player]);
  delete state.hands[player];
  if (state.phase === 'over') return;
  if (wasTeller) state.teller = state.players[i % state.players.length];
  if (state.phase === 'show') {
    if (wasTeller) state.teller = state.players[(i + state.players.length - 1) % state.players.length];
  } else if (wasTeller || state.phase === 'vote') {
    // Pictures go back, and the round starts again.
    for (const { card, by } of back) state.hands[by].push(card);
    newRound(state, random);
  } else if (state.phase === 'hide') {
    state.table = back;
    checkHidden(state, random);
  }
}
// Can the game go on without this player? It needs three, as two play by other rules.
export function removePlayer(state, player, _players, random = Math.random) {
  if (!state.players.includes(player)) return true;
  if (state.players.length <= 3) return false;
  leave(state, player, random);
  return true;
}
