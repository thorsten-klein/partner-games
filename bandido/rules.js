// Bandido and Bandida: close all tunnels before the cards run out. The host runs this code.
// A card covers two cells. It has up to six exits, clockwise from the left:
//      1  2
//   0 [A][B] 3
//      5  4
import { shuffle } from '../shared/random.js';

export const MODES = ['bandido', 'catch', 'escape', 'lovers'];
export const OBJECTS = ['backpack', 'dynamite', 'tool', 'map', 'bottle'];
const HAND = 3;

// Where the exits are for each turn: [cell 0 or 1, direction]. Directions: 0 left, 1 up, 2 right, 3 down.
const STEP = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const PORTS = [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [0, 3]];
export const key = (x, y) => `${x},${y}`;

// The two cells of a card. (x, y) is the cell A, `turn` goes clockwise in quarters.
export function cellsOf({ x, y, turn }) {
  const [dx, dy] = STEP[(2 + turn) % 4];
  return [[x, y], [x + dx, y + dy]];
}
// All sides of the card: { x, y, dir, open }. The inner side is not there.
export function sidesOf(card, place) {
  const cells = cellsOf(place);
  return PORTS.map(([cell, dir], i) => ({ x: cells[cell][0], y: cells[cell][1], dir: (dir + place.turn) % 4, open: card.exits.includes(i), i }));
}

// What is on the table: cells with the sides of their cards.
export function mapOf(table) {
  const map = new Map();
  table.forEach((card, n) => {
    for (const [x, y] of cellsOf(card)) map.set(key(x, y), { n, sides: {} });
    for (const side of sidesOf(card, card)) map.get(key(side.x, side.y)).sides[side.dir] = side.open;
  });
  return map;
}
const beside = (x, y, dir) => [x + STEP[dir][0], y + STEP[dir][1]];

// Exits that lead into an empty cell: { x, y } is the empty cell.
export function exitsOf(table, map = mapOf(table)) {
  const list = [];
  for (const card of table) {
    for (const side of sidesOf(card, card)) {
      if (!side.open) continue;
      const [x, y] = beside(side.x, side.y, side.dir);
      if (!map.has(key(x, y))) list.push({ x, y, from: [side.x, side.y] });
    }
  }
  return list;
}

// Does the card fit here? All sides must match, and one tunnel must go on.
export function fits(card, place, map) {
  for (const [x, y] of cellsOf(place)) if (map.has(key(x, y))) return false;
  let joined = false;
  for (const side of sidesOf(card, place)) {
    const other = map.get(key(...beside(side.x, side.y, side.dir)));
    if (!other) continue;
    const open = other.sides[(side.dir + 2) % 4];
    if (open !== side.open) return false;
    if (open) joined = true;
  }
  return joined;
}
// All ways to place the card, or only those that cover one cell.
export function placesFor(card, table, cell = null, map = mapOf(table)) {
  const cells = cell ? [cell] : [...new Map(exitsOf(table, map).map((e) => [key(e.x, e.y), e])).values()];
  const found = new Map();
  for (const { x, y } of cells) {
    for (let turn = 0; turn < 4; turn++) {
      const [dx, dy] = STEP[(2 + turn) % 4];
      for (const place of [{ x, y, turn }, { x: x - dx, y: y - dy, turn }]) {
        if (found.has(json(place)) || !fits(card, place, map)) continue;
        // A card that looks the same from both sides only counts once.
        const same = [...found.values()].some((p) => looks(card, p) === looks(card, place));
        if (!same) found.set(json(place), place);
      }
    }
  }
  return [...found.values()];
}
const json = (place) => `${place.x},${place.y},${place.turn}`;
const looks = (card, place) => sidesOf(card, place).map((s) => `${s.x},${s.y},${s.dir},${s.open}`).sort((a, b) => a.localeCompare(b)).join(';');

// ---- The cards ----

const turned = (exits) => exits.map((i) => (i + 3) % 6).sort();
// Each set of exits once. A card that is turned around is the same card.
const SETS = Array.from({ length: 63 }, (_, n) => [0, 1, 2, 3, 4, 5].filter((i) => (n + 1) & (1 << i)))
  .filter((exits) => exits.join() <= turned(exits).join());
const withExits = (n) => SETS.filter((exits) => exits.length === n);
const times = (n, list) => Array.from({ length: n }, () => list).flat();

// 69 cards for Bandido. Bandida has 57 of them, and the special cards.
const PLAIN = [...times(4, withExits(1)), ...times(3, withExits(2)), ...times(2, withExits(3)), ...withExits(4).slice(0, 8), ...withExits(5).slice(1, 2), ...withExits(6)];
const SPECIAL = { backpack: [[0, 3], [1, 4, 5]], dynamite: [[0, 2], [1, 3, 5]], tool: [[0, 1, 3], [2, 5]], map: [[1, 2], [0, 3, 4]], bottle: [[0, 4], [1, 2, 3]] };
export const SUPER = { 5: [0, 1, 2, 3, 5], 6: [0, 1, 2, 3, 4, 5] };

function buildDeck(mode, random) {
  const cards = shuffle(PLAIN, random).map((exits) => ({ kind: 'plain', exits }));
  if (mode === 'bandido') return cards;
  const list = cards.slice(0, 57);
  for (const kind of OBJECTS) for (const exits of SPECIAL[kind]) list.push({ kind, exits });
  list.push({ kind: 'alarm' }, { kind: 'guard' });
  if (mode !== 'catch') list.push({ kind: 'ladder', exits: [0] });
  if (mode === 'lovers') list.push({ kind: 'lover', exits: SUPER[5] });
  return shuffle(list, random);
}

export function newGame({ players, mode = 'bandido', exits = 5, random = Math.random }) {
  const order = shuffle(players, random);
  const deck = buildDeck(mode, random).map((card, id) => ({ id: id + 1, ...card }));
  const hands = {};
  for (const id of order) {
    hands[id] = [];
    while (hands[id].length < HAND) {
      const at = deck.findIndex((card) => card.exits); // alarms stay in the pile
      hands[id].push(...deck.splice(at, 1));
    }
  }
  return {
    mode,
    order,
    turn: 0,
    round: 1,
    phase: 'play', // play, map (take cards away), discard (everybody drops one), over
    deck: shuffle(deck, random),
    hands,
    size: Object.fromEntries(order.map((id) => [id, HAND])),
    table: [{ id: 0, kind: 'super', exits: SUPER[exits], x: 0, y: 0, turn: 0 }],
    exits,
    more: null, // dynamite: one more card; tool: all cards
    played: 0, // cards in this turn
    swapped: false,
    quiet: null, // the water bottle: nobody talks until this player's next turn
    dropped: {}, // player -> true, in the phase discard
    last: null, // the card that was placed last
    news: [],
    gone: [], // cards that are out of the game
    won: null,
    reason: null,
  };
}

const turnOf = (state) => state.order[state.turn];
export const openExits = (state) => exitsOf(state.table);
const placed = (state, kind) => state.table.some((card) => card.kind === kind);
export const canPlace = (state, hand) => { const map = mapOf(state.table); return hand.some((card) => placesFor(card, state.table, null, map).length > 0); };

// Are all cards still joined by tunnels?
export function joined(table) {
  const map = mapOf(table);
  const seen = new Set([0]);
  const open = [0];
  while (open.length) {
    const card = table[open.pop()];
    for (const side of sidesOf(card, card)) {
      const other = side.open ? map.get(key(...beside(side.x, side.y, side.dir))) : null;
      if (other?.sides[(side.dir + 2) % 4] && !seen.has(other.n)) { seen.add(other.n); open.push(other.n); }
    }
  }
  return seen.size === table.length;
}
// The map takes three cards away, or fewer if there are not so many.
const fixed = (card) => ['super', 'ladder', 'lover'].includes(card.kind);
export function mostAway(table) {
  let list = table;
  let n = 0;
  while (n < 3) {
    const card = list.find((c) => !fixed(c) && joined(list.filter((x) => x !== c)));
    if (!card) break;
    list = list.filter((c) => c !== card);
    n += 1;
  }
  return n;
}

function end(state, won, reason) { Object.assign(state, { phase: 'over', won, reason }); }

// Everybody with cards has to throw one away.
function startAlarm(state) {
  state.dropped = Object.fromEntries(state.order.filter((p) => !state.hands[p].length).map((p) => [p, true]));
  state.alarm = true;
}

// The next five cards are lost, but not the ones that you need to win.
function losePart(state, random) {
  const lost = state.deck.filter((c) => !['ladder', 'lover'].includes(c.kind)).slice(0, 5);
  state.gone.push(...lost);
  state.deck = shuffle(state.deck.filter((c) => !lost.includes(c)), random);
}

// Draws up to the size of the hand. Alarms work at once.
function draw(state, id, count, random) {
  for (let left = count; left > 0 && state.deck.length;) {
    const card = state.deck.shift();
    if (card.exits) {
      state.hands[id].push(card);
      left -= 1;
    } else {
      state.gone.push(card);
      state.news.push([card.kind]);
      if (card.kind === 'alarm') startAlarm(state);
      else losePart(state, random);
    }
  }
}

// Did the last card decide the game?
function check(state) {
  if (openExits(state).length) return false;
  const need = { escape: ['ladder'], lovers: ['ladder', 'lover'] }[state.mode] ?? [];
  const all = need.every((kind) => placed(state, kind));
  end(state, all, all ? state.mode : 'early');
  return true;
}

function endTurn(state, random) {
  const me = turnOf(state);
  const { more } = state;
  state.more = null;
  if (more === 'tool') state.size[me] = HAND;
  draw(state, me, state.size[me] - state.hands[me].length, random);
  state.played = 0;
  state.swapped = false;
  if (state.alarm) { state.alarm = false; if (state.order.some((id) => !state.dropped[id])) { state.phase = 'discard'; return; } }
  next(state);
}

function next(state) {
  state.phase = 'play';
  // Bandida ends with the pile. In Bandido the last hands count, too.
  if (state.mode !== 'bandido' && !state.deck.length) return end(state, false, 'cards');
  // No card fits any more, in no hand and not in the pile.
  if (!canPlace(state, [...Object.values(state.hands).flat(), ...state.deck.filter((c) => c.exits)])) return end(state, false, 'cards');
  for (let tries = state.order.length; tries > 0; tries--) {
    state.turn = (state.turn + 1) % state.order.length;
    if (state.turn === 0) state.round += 1;
    // Without cards to draw, players who cannot place anything are left out.
    if (state.deck.length || canPlace(state, state.hands[turnOf(state)])) break;
  }
  if (state.quiet === turnOf(state)) state.quiet = null;
}

// After a card: an object works, then the turn goes on or ends.
function after(state, card, random) {
  const me = turnOf(state);
  state.played += 1;
  if (check(state)) return;
  if (card.kind === 'backpack') state.size[me] += 1;
  if (card.kind === 'bottle') state.quiet = me;
  if (card.kind === 'map' && mostAway(state.table) > 0) { state.phase = 'map'; return; }
  goOn(state, card, random);
}

function goOn(state, card, random) {
  const me = turnOf(state);
  if (card?.kind === 'tool') state.more = 'tool';
  else if (card?.kind === 'dynamite' && state.more !== 'tool') state.more = 'dynamite';
  else if (state.more === 'dynamite') state.more = null;
  if (state.more && state.hands[me].length) {
    if (canPlace(state, state.hands[me])) return;
    // The other cards do not fit. With the broken tool they go under the pile.
    if (state.more === 'tool') state.deck.push(...state.hands[me].splice(0));
  }
  endTurn(state, random);
}

// After an alarm everybody throws one card away.
function dropCard(state, player, a) {
  if (a.t !== 'drop' || state.dropped[player]) return 'Wait for the others.';
  const hand = state.hands[player];
  const card = hand.find((c) => c.id === a.card);
  if (!card) return 'Pick one of your cards.';
  if (['ladder', 'lover'].includes(card.kind)) return 'You need this card to win.';
  hand.splice(hand.indexOf(card), 1);
  state.gone.push(card);
  state.size[player] = Math.max(1, state.size[player] - 1);
  state.dropped[player] = true;
  if (state.order.every((id) => state.dropped[id])) { state.dropped = {}; next(state); }
  return null;
}

// The map takes cards away from the table.
function takeCards(state, a, random) {
  const ids = Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
  if (a.t !== 'take' || ids.length !== mostAway(state.table)) return 'Pick more cards.';
  const cards = state.table.filter((c) => ids.includes(c.id));
  if (cards.length !== ids.length || cards.some(fixed)) return 'These cards must stay.';
  const rest = state.table.filter((c) => !cards.includes(c));
  if (!joined(rest)) return 'The tunnels must stay joined.';
  state.table = rest;
  state.gone.push(...cards);
  state.news = [['away', ids.length]];
  state.phase = 'play';
  if (!check(state)) goOn(state, { kind: 'map' }, random);
  return null;
}

// New cards for a hand where nothing fits.
function swapHand(state, player, random) {
  const hand = state.hands[player];
  if (canPlace(state, hand)) return 'One of your cards fits. Place it.';
  if (state.swapped || !state.deck.length) return 'You have new cards already.';
  const n = hand.length;
  state.deck.push(...hand.splice(0));
  state.news = [['swap']];
  state.last = null;
  state.swapped = true;
  draw(state, player, n, random);
  if (state.alarm) endTurn(state, random);
  else if (!canPlace(state, hand)) next(Object.assign(state, { swapped: false }));
  return null;
}

function placeCard(state, player, a, random) {
  const hand = state.hands[player];
  const card = hand.find((c) => c.id === a.card);
  if (!card) return 'Pick one of your cards.';
  const place = { x: a.x, y: a.y, turn: a.turn };
  if (![a.x, a.y].every(Number.isInteger) || ![0, 1, 2, 3].includes(a.turn)) return 'The card does not fit here.';
  // The other super card has two sides.
  const shown = card.kind === 'lover' && SUPER[a.side] ? { ...card, exits: SUPER[a.side] } : card;
  if (!fits(shown, place, mapOf(state.table))) return 'The card does not fit here.';
  hand.splice(hand.indexOf(card), 1);
  state.table.push({ ...shown, ...place });
  state.last = card.id;
  state.news = [['place', player, card.kind, openExits(state).length]];
  after(state, card, random);
  return null;
}

export function act(state, player, a, random = Math.random) {
  if (state.phase === 'over') return 'The game is over.';
  if (!state.order.includes(player)) return 'You can join the next game.';
  if (state.phase === 'discard') return dropCard(state, player, a);
  if (player !== turnOf(state)) return 'It is not your turn.';
  if (state.phase === 'map') return takeCards(state, a, random);
  if (a.t === 'swap') return swapHand(state, player, random);
  return a.t === 'place' ? placeCard(state, player, a, random) : 'Unknown action.';
}

// The cards of a player who leaves go under the pile.
export function removePlayer(state, id) {
  const at = state.order.indexOf(id);
  if (at < 0) return;
  const mine = at === state.turn;
  state.deck.push(...state.hands[id]);
  delete state.hands[id];
  delete state.size[id];
  if (state.quiet === id) state.quiet = null;
  state.order.splice(at, 1);
  if (at <= state.turn) state.turn = (state.turn - 1 + state.order.length) % state.order.length;
  if (state.phase === 'over') return;
  if (state.phase === 'discard') { if (state.order.every((p) => state.dropped[p])) { state.dropped = {}; next(state); } } else if (mine) next(Object.assign(state, { more: null, played: 0, swapped: false }));
}

export function viewFor(state, player) {
  const { deck, hands, gone, ...open } = state;
  return { ...open, deck: deck.length, hand: hands[player] ?? [], counts: Object.fromEntries(Object.entries(hands).map(([id, hand]) => [id, hand.length])), gone: gone.length };
}
export { PLAIN, turnOf };
