// Hanabi: build five fireworks from 1 to 5. You never see your own cards.
import { shuffle } from '../shared/random.js';

export const COLORS = ['red', 'yellow', 'green', 'blue', 'white'];
export const COPIES = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };
export const MAX_CLUES = 8;
export const MAX_FUSES = 3;
// A rainbow card counts as every color. Nobody can name "rainbow" as a clue.
export const touches = (card, kind, value) => card[kind] === value || (kind === 'color' && card.color === 'rainbow');
export const narrow = (card, kind, value, hit) =>
  card[`${kind}s`].filter((v) => (v === value || (kind === 'color' && v === 'rainbow')) === hit);

export function newGame({ players, fuses = MAX_FUSES, rainbow = false, memory = 'full', notes = 'text', random = Math.random }) {
  const all = rainbow ? [...COLORS, 'rainbow'] : COLORS;
  const cards = all.flatMap((color) => Object.entries(COPIES)
    .flatMap(([number, copies]) => Array.from({ length: copies }, () => ({ color, number: Number(number) }))));
  // `colors` and `numbers` hold what the card can still be for its owner.
  const deck = shuffle(cards, random).map((card, id) =>
    ({ id, ...card, colors: [...all], numbers: [1, 2, 3, 4, 5], hinted: false, clues: [] }));
  const size = players.length > 3 ? 4 : 5;
  return {
    players,
    colors: all,
    memory, // full or clues: how much the screen shows
    notes, // text, color or none
    hands: Object.fromEntries(players.map((id) => [id, deck.splice(0, size)])),
    deck,
    fires: Object.fromEntries(all.map((c) => [c, 0])),
    trash: [],
    clues: MAX_CLUES,
    fuses,
    maxFuses: fuses,
    turn: 0,
    turns: 0, // counts all turns
    last: null, // turns left after the deck is empty
    news: null,
    over: false,
  };
}

export const score = (state) => Object.values(state.fires).reduce((a, b) => a + b, 0);

function endTurn(state) {
  state.turns += 1;
  if (state.last !== null) state.last -= 1;
  else if (!state.deck.length) state.last = state.players.length;
  state.turn = (state.turn + 1) % state.players.length;
  if (!state.fuses || score(state) === 5 * Object.keys(state.fires).length || state.last === 0) state.over = true;
}

export function act(state, player, action) {
  if (state.over) return 'The game is over.';
  if (state.players[state.turn] !== player) return 'It is not your turn.';
  const hand = state.hands[player];

  if (action.t === 'clue') {
    const { to, kind, value } = action;
    if (!state.clues) return 'No clue tokens left. Discard a card to get one.';
    if (to === player || !state.players.includes(to)) return 'Pick another player.';
    if ((kind !== 'color' && kind !== 'number') || value === 'rainbow') return 'Pick a color or a number.';
    const hits = state.hands[to].filter((card) => touches(card, kind, value));
    if (!hits.length) return 'A clue must fit at least one card.';
    for (const card of state.hands[to]) {
      const hit = touches(card, kind, value);
      if (hit) {
        card.hinted = true;
        card.clues = [...(card.clues ?? []), { by: player, kind, value, turn: state.turns }];
      }
      card[`${kind}s`] = narrow(card, kind, value, hit);
    }
    state.clues -= 1;
    state.news = { type: 'clue', by: player, to, kind, value, cards: hits.map((c) => c.id) };
    endTurn(state);
    return null;
  }

  if (action.t !== 'play' && action.t !== 'discard') return 'Unknown action.';
  const i = hand.findIndex((card) => card.id === action.card);
  if (i < 0) return 'Pick one of your cards.';
  if (action.t === 'discard' && state.clues === MAX_CLUES) return 'All clue tokens are there. Play a card or give a clue.';
  const [card] = hand.splice(i, 1);
  const { color, number } = card;
  let type = 'discard';
  if (action.t === 'discard') {
    state.clues += 1;
    state.trash.push({ color, number });
  } else if (state.fires[color] === number - 1) {
    type = 'play';
    state.fires[color] = number;
    if (number === 5) state.clues = Math.min(MAX_CLUES, state.clues + 1);
  } else {
    type = 'miss';
    state.fuses -= 1;
    state.trash.push({ color, number });
  }
  state.news = { type, by: player, card: { color, number } };
  if (state.deck.length) hand.unshift(state.deck.pop()); // new cards go to the left
  endTurn(state);
  return null;
}

export function viewFor(state, player) {
  const { deck, hands, ...open } = state;
  const hide = ({ id, colors, numbers, hinted, clues }) => ({ id, colors, numbers, hinted, clues });
  return {
    ...open,
    deck: deck.length,
    // People who only watch must not see cards. They could tell.
    hands: Object.fromEntries(state.players.map((id) => [id,
      hands[id].map((card) => ((id === player || !state.players.includes(player)) && !state.over ? hide(card) : card))])),
  };
}
