// The Game: put all cards from 2 to 99 on four piles, together.
import { shuffle } from '../shared/random.js';

export const PILES = [
  { up: true, start: 1 }, { up: true, start: 1 }, { up: false, start: 100 }, { up: false, start: 100 },
];

export function newGame({ players, least = 2, random = Math.random }) {
  const deck = shuffle(Array.from({ length: 98 }, (_, i) => i + 2), random);
  const size = players.length === 2 ? 7 : 6;
  return {
    players,
    size,
    least, // cards per turn while the deck lasts
    hands: Object.fromEntries(players.map((id) => [id, deck.splice(0, size).sort((a, b) => a - b)])),
    deck,
    piles: PILES.map((pile) => pile.start),
    turn: 0,
    played: 0, // cards in this turn
    hints: {}, // player -> pile that others should leave alone
    jumps: {}, // player -> piles where they say: I can jump 10 back
    last: null, // { by, pile, card, back }
    over: false,
  };
}

function leastCards(state) {
  if (Array.isArray(state.deck) ? state.deck.length : state.deck) return state.least;
  return 1;
}

export const need = (state) => leastCards(state);

// Exactly ten back is always allowed.
export function fits(piles, i, card) {
  const { up } = PILES[i];
  const top = piles[i];
  return up ? card > top || card === top - 10 : card < top || card === top + 10;
}

// Can this hand go exactly ten back on this pile?
export const jumps = (piles, i, hand) => hand.includes(piles[i] + (PILES[i].up ? -10 : 10));

const canPlay = (state, id) => state.hands[id].some((card) => PILES.some((_, i) => fits(state.piles, i, card)));
export const cardsLeft = (state) =>
  state.deck.length + Object.values(state.hands).reduce((n, hand) => n + hand.length, 0);

function check(state) {
  const id = state.players[state.turn];
  const stuck = state.played < need(state) && state.hands[id].length && !canPlay(state, id);
  if (!cardsLeft(state) || stuck) state.over = true;
}

function nextTurn(state) {
  const hand = state.hands[state.players[state.turn]];
  while (hand.length < state.size && state.deck.length) hand.push(state.deck.pop());
  hand.sort((a, b) => a - b);
  state.played = 0;
  state.hints = {};
  for (let tries = state.players.length; tries > 0; tries--) {
    state.turn = (state.turn + 1) % state.players.length;
    if (state.hands[state.players[state.turn]].length) break;
  }
  check(state);
}

export function act(state, player, action) {
  if (!state.hands[player]) return 'You can join the next game.';
  if (state.over) return 'The game is over.';
  if (action.t === 'hint') {
    if (!PILES[action.pile]) return 'Pick a pile.';
    if (state.hints[player] === action.pile) delete state.hints[player];
    else state.hints[player] = action.pile;
    return null;
  }
  if (action.t === 'jump') {
    if (!PILES[action.pile]) return 'Pick a pile.';
    if (!jumps(state.piles, action.pile, state.hands[player])) return 'You cannot jump 10 back there.';
    const said = state.jumps?.[player] ?? [];
    state.jumps = { ...state.jumps, [player]: said.includes(action.pile) ? said.filter((i) => i !== action.pile) : [...said, action.pile] };
    return null;
  }
  if (state.players[state.turn] !== player) return 'It is not your turn.';
  if (action.t === 'play') {
    const { card, pile } = action;
    if (!state.hands[player].includes(card)) return 'Pick one of your cards.';
    if (!PILES[pile] || !fits(state.piles, pile, card)) return 'This card does not fit there.';
    const back = PILES[pile].up ? card < state.piles[pile] : card > state.piles[pile];
    state.last = { by: player, pile, card, back };
    state.piles[pile] = card;
    state.hands[player] = state.hands[player].filter((c) => c !== card);
    // The pile has a new top card, and this player has one card less. Old signs are wrong now.
    state.jumps = Object.fromEntries(Object.entries(state.jumps ?? {}).filter(([id]) => id !== player)
      .map(([id, said]) => [id, said.filter((i) => i !== pile)]));
    state.played += 1;
    if (!state.hands[player].length && cardsLeft(state)) nextTurn(state);
    else check(state);
    return null;
  }
  if (action.t === 'end') {
    if (state.played < need(state)) return `Play at least ${need(state)} cards.`;
    nextTurn(state);
    return null;
  }
  return 'Unknown action.';
}

export function viewFor(state, player) {
  const { hands, deck, ...open } = state;
  return {
    ...open,
    jumps: state.jumps ?? {},
    deck: deck.length,
    left: cardsLeft(state),
    hand: hands[player] ?? null,
    counts: Object.fromEntries(state.players.map((id) => [id, hands[id].length])),
  };
}
