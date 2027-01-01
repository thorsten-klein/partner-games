// The Game: put all cards from 2 to 99 on four piles, together.
import { shuffle } from '../shared/random.js';

export const PILES = [
  { up: true, start: 1 }, { up: true, start: 1 }, { up: false, start: 100 }, { up: false, start: 100 },
];

// With fire cards, the next player must cover a burning top card. Else all lose.
export const FIRE = [22, 33, 44, 55, 66, 77];
const burning = (state, pile) => Boolean(state.fire) && FIRE.includes(state.piles[pile]);

export function newGame({ players, least = 2, fire = false, save = true, random = Math.random }) {
  const deck = shuffle(Array.from({ length: 98 }, (_, i) => i + 2), random);
  const size = players.length === 2 ? 7 : 6;
  return {
    players,
    size,
    least, // cards per turn while the deck lasts
    fire, // play with fire cards
    due: [], // piles that must be covered in this turn
    burned: null, // the pile that nobody covered
    hands: Object.fromEntries(players.map((id) => [id, deck.splice(0, size).sort((a, b) => a - b)])),
    deck,
    piles: PILES.map((pile) => pile.start),
    turn: 0,
    played: 0, // cards in this turn
    save, // players may give signs
    saves: {}, // player -> piles where they say: I can save!
    stops: {}, // player -> { pile: its number when they said: Please stop here! }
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

// Turns the buttons for signs on or off.
export function setSave(state, on) {
  state.save = on;
  state.saves = {};
  state.stops = {};
}

// Everybody may give a sign at any time, so nobody checks if it is true. A second tap takes it back.
function sign(state, player, { t, pile }) {
  if (state.save === false) return 'Not now.';
  if (!PILES[pile]) return 'Pick a pile.';
  if (t === 'stop') {
    const { [pile]: number, ...others } = state.stops?.[player] ?? {};
    state.stops = { ...state.stops, [player]: number === undefined ? { ...others, [pile]: state.piles[pile] } : others };
    return null;
  }
  const said = state.saves?.[player] ?? [];
  state.saves = { ...state.saves, [player]: said.includes(pile) ? said.filter((i) => i !== pile) : [...said, pile] };
  return null;
}

// A pile has a new top card, so nobody knows if the others can still save it.
const withoutPile = (signs, pile) => Object.fromEntries(Object.entries(signs ?? {}).map(([id, said]) => [id, said.filter((i) => i !== pile)]));

// Can this hand go exactly ten back on this pile?
export const jumps = (piles, i, hand) => hand.includes(piles[i] + (PILES[i].up ? -10 : 10));

const canPlay = (state, id) => state.hands[id].some((card) => PILES.some((_, i) => fits(state.piles, i, card)));
export const cardsLeft = (state) =>
  state.deck.length + Object.values(state.hands).reduce((n, hand) => n + hand.length, 0);

// Can these cards cover all piles that burn?
function covers(hand, piles, due) {
  if (!due.length) return true;
  const [pile, ...rest] = due;
  return hand.some((card) => fits(piles, pile, card) && covers(hand.filter((c) => c !== card), piles, rest));
}

// Turns the fire cards on or off, also in a running game.
export function setFire(state, on) {
  state.fire = on;
  state.due = [];
}

function check(state) {
  const id = state.players[state.turn];
  const due = state.due ?? [];
  if (cardsLeft(state) && !covers(state.hands[id], state.piles, due)) {
    state.over = true;
    [state.burned] = due;
    return;
  }
  const stuck = state.played < need(state) && state.hands[id].length && !canPlay(state, id);
  if (!cardsLeft(state) || stuck) state.over = true;
}

function nextTurn(state) {
  const hand = state.hands[state.players[state.turn]];
  while (hand.length < state.size && state.deck.length) hand.push(state.deck.pop());
  hand.sort((a, b) => a - b);
  state.played = 0;
  for (let tries = state.players.length; tries > 0; tries--) {
    state.turn = (state.turn + 1) % state.players.length;
    if (state.hands[state.players[state.turn]].length) break;
  }
  state.due = state.piles.map((_, i) => i).filter((i) => burning(state, i));
  check(state);
}

function play(state, player, { card, pile }) {
  if (!state.hands[player].includes(card)) return 'Pick one of your cards.';
  if (!PILES[pile] || !fits(state.piles, pile, card)) return 'This card does not fit there.';
  const back = PILES[pile].up ? card < state.piles[pile] : card > state.piles[pile];
  state.last = { by: player, pile, card, back };
  state.piles[pile] = card;
  state.due = (state.due ?? []).filter((i) => i !== pile);
  state.hands[player] = state.hands[player].filter((c) => c !== card);
  state.saves = withoutPile(state.saves, pile);
  // A stop stays, so all see that it was there. It ends when the player plays there.
  if (state.stops?.[player]?.[pile] !== undefined) sign(state, player, { t: 'stop', pile });
  state.played += 1;
  check(state);
  if (!state.over && !state.hands[player].length) nextTurn(state);
  return null;
}

function endTurn(state) {
  if (state.played < need(state)) return `Play at least ${need(state)} cards.`;
  if (state.due?.length) return 'Cover the fire first.';
  nextTurn(state);
  return null;
}

export function act(state, player, action) {
  if (!state.hands[player]) return 'You can join the next game.';
  if (state.over) return 'The game is over.';
  if (action.t === 'save' || action.t === 'stop') return sign(state, player, action);
  if (state.players[state.turn] !== player) return 'It is not your turn.';
  if (action.t === 'play') return play(state, player, action);
  if (action.t === 'end') return endTurn(state);
  return 'Unknown action.';
}

export function viewFor(state, player) {
  const { hands, deck, ...open } = state;
  return {
    ...open,
    save: state.save !== false,
    saves: state.saves ?? {},
    stops: state.stops ?? {},
    deck: deck.length,
    left: cardsLeft(state),
    hand: hands[player] ?? null,
    counts: Object.fromEntries(state.players.map((id) => [id, hands[id].length])),
  };
}
