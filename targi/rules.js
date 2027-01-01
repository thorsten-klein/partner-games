// Targi: two tribes in the desert. Place three figures at the border.
// Where their lines cross, you also use the cards in the middle.
import { shuffle } from '../shared/random.js';
import { BORDER, GOODS_CARDS, TRIBE } from './cards.js';

const KEEP_GOODS = 10;
const KEEP_GOLD = 3;
export const FIGURES = 3;

// Row and column of a border card on the 5 x 5 table.
export function spot(i) {
  const n = i + 1; // the corner before "Noble" is number 16
  if (n <= 4) return [0, n];
  if (n <= 8) return [n - 4, 4];
  if (n <= 12) return [4, 12 - n];
  return [16 - n, 0];
}
const isRow = (i) => { const [, c] = spot(i); return c === 0 || c === 4; };
const lineOf = (i) => { const [r, c] = spot(i); return isRow(i) ? r - 1 : c - 1; };
const faces = (a, b) => a !== b && isRow(a) === isRow(b) && lineOf(a) === lineOf(b);

// Middle cards (0 to 8) where the lines of the figures cross.
export function crossings(figures) {
  const rows = [...new Set(figures.filter(isRow).map(lineOf))];
  const columns = [...new Set(figures.filter((i) => !isRow(i)).map(lineOf))];
  return rows.flatMap((r) => columns.map((c) => r * 3 + c));
}

export const other = (state, id) => state.players.find((p) => p !== id);
export const goodsOf = (box) => box.d + box.s + box.p;
const laid = (state, id) => state.rows[id].flat();
export const has = (rows, power, test = () => true) =>
  rows.flat().some((c) => TRIBE[c].power?.id === power && test(TRIBE[c].power));

export function newGame({ players, goal = 12, random = Math.random }) {
  const order = shuffle(players, random);
  const each = (make) => Object.fromEntries(players.map((id) => [id, make()]));
  const goodsDeck = shuffle(GOODS_CARDS.map((_, i) => i), random);
  const tribeDeck = shuffle(TRIBE.map((_, i) => i), random);
  return {
    players: order,
    goal,
    round: 1,
    robber: 0,
    start: 0, // index of the starting player
    phase: 'place', // raid -> place -> act -> over
    turn: 0,
    box: each(() => ({ d: 2, s: 2, p: 2, g: 1, v: 4 })),
    hand: each(() => null),
    rows: each(() => [[], [], []]),
    figures: each(() => []),
    markers: each(() => []),
    middle: Array.from({ length: 9 }, (_, i) => (i % 2 ? { kind: 'tribe', card: tribeDeck.pop() } : { kind: 'goods', card: goodsDeck.pop() })),
    goodsDeck, tribeDeck, goodsPile: [], tribePile: [],
    offer: null, // a tribe card that the player must deal with now
    pick: 0, // goods the player may choose now
    trading: false,
    owed: {}, // raid: what each player still has to pay
    final: false,
    news: null,
    result: null,
  };
}

function draw(state, kind, random) {
  const [deck, pile] = [`${kind}Deck`, `${kind}Pile`];
  if (!state[deck].length) { state[deck] = shuffle(state[pile], random); state[pile] = []; }
  return state[deck].pop() ?? null;
}

// ---- Placing ----

export function canPlace(state, id, i) {
  if (!BORDER[i] || BORDER[i].kind === 'raid') return 'Nobody can stand in the corners.';
  if (i === state.robber && !has(state.rows[id], 'robber')) return 'The robber stands there.';
  if (state.players.some((p) => state.figures[p].includes(i))) return 'This card is taken.';
  if (state.figures[other(state, id)].some((f) => faces(f, i))) return 'The other tribe stands on the opposite side.';
  return null;
}

function place(state, id, i) {
  const error = canPlace(state, id, i);
  if (error) return error;
  state.figures[id].push(i);
  state.turn = 1 - state.turn;
  if (state.players.every((p) => state.figures[p].length === FIGURES)) {
    for (const p of state.players) state.markers[p] = crossings(state.figures[p]);
    state.phase = 'act';
    state.turn = state.start;
  }
  return null;
}

// ---- Paying ----

// The price for this player. A discount takes away the good that is short.
export function price(card, rows, box, noble = false) {
  const { cost, symbol } = TRIBE[card];
  const rest = { d: 0, s: 0, p: 0, g: 0, ...cost };
  let off = (has(rows, 'less', (p) => p.symbol === symbol) ? 1 : 0) + (noble && has(rows, 'noble') ? 1 : 0);
  while (off-- > 0) {
    const [good] = ['d', 's', 'p'].filter((g) => rest[g] > 0).sort((a, b) => (box[a] - rest[a]) - (box[b] - rest[b]));
    if (good) rest[good] -= 1;
  }
  return rest;
}
export const canPay = (cost, box) => ['d', 's', 'p', 'g'].every((g) => box[g] >= cost[g]);

function lay(state, id, card, row, noble) {
  const { rows, box } = { rows: state.rows[id], box: state.box[id] };
  if (!rows[row] || rows[row].length === 4) return 'Pick a row with space.';
  const cost = price(card, rows, box, noble);
  if (!canPay(cost, box)) return 'You cannot pay for this card.';
  for (const g of ['d', 's', 'p', 'g']) box[g] -= cost[g];
  rows[row].push(card);
  const { power } = TRIBE[card];
  if (power?.id === 'gift') for (const [g, n] of Object.entries(power.goods)) box[g] += n;
  if (laid(state, id).length >= state.goal) state.final = true;
  return null;
}

// ---- Actions of the cards ----

function takeGoods(state, id, index) {
  const { any = 0, ...rest } = GOODS_CARDS[index];
  for (const [g, n] of Object.entries(rest)) gain(state, id, g, n);
  state.pick += any;
  state.news = { id, goods: index };
}

function gain(state, id, good, count) {
  state.box[id][good] += count + (has(state.rows[id], 'more', (p) => p.good === good) ? 1 : 0);
}

const EQUAL = ['d', 's', 'p'];
const SMITH = [['g', 1, 1], ['g', 2, 3], ...EQUAL.flatMap((g) => [[g, 2, 1], [g, 4, 3]])];
export const smithDeals = (box) => SMITH.filter(([g, n]) => box[g] >= n);

const USE = {
  take(state, id, { good }) { state.box[id][good] += 1; state.news = { id, took: good }; },
  noble(state, id, card, { throwAway, row }) {
    const hand = state.hand[id];
    if (hand === null) return 'You have no card in your hand.';
    if (throwAway) state.tribePile.push(hand);
    else {
      const error = lay(state, id, hand, row, true);
      if (error) return error;
      state.news = { id, laid: hand };
    }
    state.hand[id] = null;
  },
  trader(state) { state.trading = true; },
  mirage(state, id, card, { from, to }) {
    if (!state.markers[id].includes(from)) return 'Pick one of your markers.';
    if (!state.middle[to] || state.middle[to].hidden || state.players.some((p) => state.markers[p].includes(to))) return 'Pick a free card.';
    state.markers[id] = state.markers[id].map((m) => (m === from ? to : m));
  },
  smith(state, id, card, { deal }) {
    const found = SMITH.find(([g, n]) => g === deal?.[0] && n === deal?.[1]);
    if (!found || state.box[id][found[0]] < found[1]) return 'You cannot pay that.';
    state.box[id][found[0]] -= found[1];
    state.box[id].v += found[2];
  },
  caravan(state, id, card, action, random) {
    const index = draw(state, 'goods', random);
    if (index === null) return;
    takeGoods(state, id, index);
    state.goodsPile.push(index);
  },
  tribe(state, id, card, action, random) { state.offer = draw(state, 'tribe', random); },
};

function useMiddle(state, id, cell, random) {
  const { kind, card } = state.middle[cell];
  if (kind === 'goods') {
    takeGoods(state, id, card);
    state.goodsPile.push(card);
  } else state.offer = card;
  const next = kind === 'goods' ? 'tribe' : 'goods';
  const fresh = draw(state, next, random);
  state.middle[cell] = fresh === null ? null : { kind: next, card: fresh, hidden: true };
}

const isBusy = (state) => state.offer !== null || state.pick > 0;

function goodsNeeded(get, state, id) {
  if (get === 'g') return 3;
  if (has(state.rows[id], 'trade')) return 1;
  return 2;
}

function pickGood(state, id, action) {
  if (action.t !== 'pick' || !EQUAL.includes(action.good)) return 'Pick a good first.';
  gain(state, id, action.good, 1);
  state.pick -= 1;
  return null;
}

// What to do with the tribe card that was just taken.
const OFFER = {
  lay(state, id, { row }) {
    const card = state.offer;
    const error = lay(state, id, card, row, false);
    if (!error) state.news = { id, laid: card };
    return error;
  },
  keep(state, id) {
    if (state.hand[id] !== null) return 'You can only keep one card.';
    state.hand[id] = state.offer;
    return null;
  },
  throw(state) {
    state.tribePile.push(state.offer);
    return null;
  },
};

function decideOffer(state, id, action) {
  if (!Object.hasOwn(OFFER, action.t)) return 'First decide about the tribe card.';
  const error = OFFER[action.t](state, id, action);
  if (!error) state.offer = null;
  return error || null;
}

function trade(state, id, { t, give, get }) {
  if (t === 'enough') {
    state.trading = false;
    return null;
  }
  if (t !== 'swap') return 'Finish your trade first.';
  const box = state.box[id];
  const needs = goodsNeeded(get, state, id);
  if (!EQUAL.includes(give) || ![...EQUAL, 'g'].includes(get) || give === get) return 'Pick what you give and what you get.';
  if (box[give] < needs) return `You need ${needs} of them.`;
  box[give] -= needs;
  box[get] += 1;
  return null;
}

// The free moves of a turn.
const TURN = {
  use(state, id, action, random) {
    const { border, cell, skip } = action;
    if (state.figures[id].includes(border)) {
      const error = skip ? null : USE[BORDER[border].kind](state, id, BORDER[border], action, random);
      if (error) return error;
      state.figures[id] = state.figures[id].filter((f) => f !== border);
      return null;
    }
    if (!state.markers[id].includes(cell)) return 'Pick one of your cards.';
    state.markers[id] = state.markers[id].filter((m) => m !== cell);
    if (!skip && state.middle[cell]) useMiddle(state, id, cell, random);
    return null;
  },
  hand(state, id, { row }) {
    if (!has(state.rows[id], 'hand') || state.hand[id] === null) return 'You need the Noble for that.';
    const card = state.hand[id];
    const error = lay(state, id, card, row, false);
    if (!error) { state.hand[id] = null; state.news = { id, laid: card }; }
    return error;
  },
  return(state, id, { good }) {
    const box = state.box[id];
    const over = good === 'g' ? box.g > KEEP_GOLD : EQUAL.includes(good) && box[good] > 0 && goodsOf(box) > KEEP_GOODS;
    if (!over) return 'You do not have to give that back.';
    box[good] -= 1;
    return null;
  },
  done(state, id) {
    const box = state.box[id];
    if (goodsOf(box) > KEEP_GOODS || box.g > KEEP_GOLD) return `You can keep ${KEEP_GOODS} goods and ${KEEP_GOLD} gold. Give the rest back.`;
    state.figures[id] = [];
    state.markers[id] = [];
    if (state.turn === state.start) state.turn = 1 - state.turn;
    else nextRound(state);
    return null;
  },
};

function actTurn(state, id, action, random) {
  if (state.pick) return pickGood(state, id, action);
  if (state.offer !== null) return decideOffer(state, id, action);
  if (state.trading) return trade(state, id, action);
  return Object.hasOwn(TURN, action.t) ? TURN[action.t](state, id, action, random) : 'Unknown action.';
}

// ---- Rounds and raids ----

function nextRound(state) {
  for (const cell of state.middle) if (cell) delete cell.hidden;
  state.start = 1 - state.start;
  state.turn = state.start;
  state.news = null;
  if (state.final) return finish(state);
  state.round += 1;
  state.robber += 1;
  state.phase = 'place';
  if (BORDER[state.robber].kind === 'raid') startRaid(state);
}

function startRaid(state) {
  const { goods, gold } = BORDER[state.robber];
  state.phase = 'raid';
  state.owed = {};
  for (const id of state.players) {
    if (!has(state.rows[id], 'safe')) state.owed[id] = { goods: gold ? 0 : Math.min(goods, goodsOf(state.box[id])), begun: false };
  }
  checkRaid(state);
}

function payPoints(state, id, owed, { points, gold }) {
  const box = state.box[id];
  if (owed.begun) return 'You started to pay with goods.';
  if (box.v < points && (gold ? box.g : owed.goods)) return 'You do not have enough points.';
  box.v = Math.max(0, box.v - points);
  delete state.owed[id];
  return null;
}

function payGold(state, id, what, gold) {
  const box = state.box[id];
  if (what !== 'g' || !box.g) return 'You cannot pay that.';
  box.g -= gold;
  delete state.owed[id];
  return null;
}

function payGood(state, id, what, owed) {
  const box = state.box[id];
  if (!EQUAL.includes(what) || !box[what] || !owed.goods) return 'You cannot pay that.';
  box[what] -= 1;
  owed.goods -= 1;
  owed.begun = true;
  if (!owed.goods) delete state.owed[id];
  return null;
}

function payRaid(state, id, { with: what }) {
  const owed = state.owed[id];
  if (!owed) return 'You paid already.';
  const raid = BORDER[state.robber];
  let error;
  if (what === 'v') error = payPoints(state, id, owed, raid);
  else error = raid.gold ? payGold(state, id, what, raid.gold) : payGood(state, id, what, owed);
  if (!error) checkRaid(state);
  return error;
}

function checkRaid(state) {
  if (Object.keys(state.owed).length) return;
  for (const id of state.players) if (has(state.rows[id], 'raid')) state.box[id].v += 1;
  if (state.robber === BORDER.length - 1) return finish(state);
  state.robber += 1;
  state.phase = 'place';
}

// ---- The end ----

export function score(rows, box) {
  const cards = rows.flat().map((c) => TRIBE[c]);
  const count = (symbol) => cards.filter((c) => c.symbol === symbol).length;
  const parts = { tokens: box.v, cards: cards.reduce((n, c) => n + c.points, 0), powers: 0, rows: 0 };
  for (const { power } of cards) {
    if (power?.id === 'two') parts.powers += Math.floor(count(power.symbol) / 2);
    if (power?.id === 'ten' && cards.length >= 10) parts.powers += 2;
  }
  for (const row of rows.filter((r) => r.length === 4)) {
    if (TRIBE[row[3]].power?.id === 'right') parts.powers += 2;
    const kinds = new Set(row.map((c) => TRIBE[c].symbol)).size;
    if (kinds === 1) parts.rows += 4;
    if (kinds === 4) parts.rows += 2;
  }
  return { ...parts, total: parts.tokens + parts.cards + parts.powers + parts.rows };
}

function winnerOf(diff, a, b) {
  if (diff > 0) return a;
  if (diff < 0) return b;
  return null;
}

function finish(state) {
  state.phase = 'over';
  const [a, b] = state.players;
  const scores = Object.fromEntries(state.players.map((id) => [id, score(state.rows[id], state.box[id])]));
  const diff = scores[a].total - scores[b].total || state.box[a].g - state.box[b].g || goodsOf(state.box[a]) - goodsOf(state.box[b]);
  state.result = { scores, winner: winnerOf(diff, a, b) };
}

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (state.phase === 'over') return 'The game is over.';
  if (state.phase === 'raid') return action.t === 'pay' ? payRaid(state, player, action) : 'First pay the robber.';
  if (state.players[state.turn] !== player) return 'It is not your turn.';
  if (state.phase === 'place') return action.t === 'place' ? place(state, player, action.border) : 'Place a Targi.';
  return actTurn(state, player, action, random) ?? null;
}

export function viewFor(state, player) {
  const { goodsDeck, tribeDeck, goodsPile, tribePile, hand, offer, middle, ...open } = state;
  return {
    ...open,
    middle: middle.map((c) => (c?.hidden ? { kind: c.kind, hidden: true } : c)),
    hand: hand[player] ?? null,
    handCount: Object.fromEntries(state.players.map((id) => [id, hand[id] === null ? 0 : 1])),
    offer: state.players[state.turn] === player ? offer : null,
    deciding: isBusy(state),
  };
}
