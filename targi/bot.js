// Targi: a computer player rates each place by what it brings, together with the crossings.
import { BORDER, GOODS_CARDS, TRIBE } from './cards.js';
import { canPay, canPlace, crossings, goodsOf, has, price, score, smithDeals } from './rules.js';

const GOODS = ['d', 's', 'p'];

// The points I have now, with a little for goods and gold.
const points = (rows, box) => score(rows, box).total + box.g * 0.7 + Math.min(10, goodsOf(box)) * 0.28;

function rowPlan(row, same, fresh, kinds) {
  if (!row.length) return 0.4;
  if (same) return 0.5 * row.length;
  if (fresh) return 0.3 * row.length;
  if (kinds.size === 1 || kinds.size === row.length) return -0.5 * row.length;
  return 0;
}

function earlyBonus(power, count) {
  if (power && ['less', 'more', 'trade', 'noble', 'safe'].includes(power.id)) return Math.max(0, 1.6 - count * 0.18);
  if (power) return 0.6;
  return 0;
}

// The best row for a card, and what it is worth.
function bestLay(view, me, card, noble = false) {
  const [rows, box] = [view.rows[me], view.box[me]];
  const cost = price(card, rows, box, noble);
  if (!canPay(cost, box)) return null;
  const after = { ...box };
  for (const g of [...GOODS, 'g']) after[g] -= cost[g];
  const { power, symbol } = TRIBE[card];
  const count = rows.flat().length;
  let best = null;
  rows.forEach((row, i) => {
    if (row.length === 4) return;
    const kinds = new Set(row.map((c) => TRIBE[c].symbol));
    const same = kinds.size === 1 && kinds.has(symbol);
    const fresh = !kinds.has(symbol) && kinds.size === row.length;
    // Rows of one kind give 4 points, rows of four kinds give 2.
    const plan = rowPlan(row, same, fresh, kinds);
    const gain = points(rows.map((r, k) => (k === i ? [...r, card] : r)), after) - points(rows, box);
    const early = earlyBonus(power, count);
    const value = gain + plan + early + 1.2; // a card also brings the end closer
    if (!best || value > best.value) best = { row: i, value };
  });
  return best;
}

function goodValue(g, view, me) {
  if (g === 'v') return 1;
  if (g === 'g') return 1.6;
  if (g === 'any') return 0.95;
  if (view.box[me][g] < 2) return 1;
  return 0.7;
}

const goodsValue = (view, me, index) => Object.entries(GOODS_CARDS[index]).reduce((n, [g, k]) => n
  + k * goodValue(g, view, me), 0);

function cellValue(view, me, cell) {
  const c = view.middle[cell];
  if (!c) return 0;
  if (c.hidden) return 1;
  if (c.kind === 'goods') return goodsValue(view, me, c.card);
  return bestLay(view, me, c.card)?.value ?? (view.hand === null ? 0.8 : 0.1);
}

function smithValue(box) {
  if (box.g >= 2) return 1.7;
  if (box.g) return 0.5;
  if (GOODS.some((g) => box[g] >= 4)) return 1.6;
  return 0.3;
}

function borderValue(view, me, i) {
  const { kind, good } = BORDER[i];
  const box = view.box[me];
  if (kind === 'take') return box[good] < 2 ? 1 : 0.7;
  if (kind === 'noble') return view.hand === null ? 0 : bestLay(view, me, view.hand, true)?.value ?? 0.3;
  if (kind === 'smith') return smithValue(box);
  if (kind === 'trader') return GOODS.some((g) => box[g] >= 3) ? 1 : 0.4;
  return { caravan: 1.5, tribe: 1.3, mirage: 0.4 }[kind] ?? 0;
}

function goodCost(g, box) {
  if (g === 'g') return 0.7;
  if (goodsOf(box) > 7) return 0.2;
  return 0.45;
}

function payFor(view, me, { box, most }) {
  const owed = view.owed[me];
  if (!owed) return null;
  const raid = BORDER[view.robber];
  if (raid.gold) return { action: { t: 'pay', with: box.g ? 'g' : 'v' } };
  // Three goods or two points? Spare goods go first.
  const pay = owed.goods && (owed.begun || box.v < raid.points || goodsOf(box) >= owed.goods + 3) ? most[0] : 'v';
  return { action: { t: 'pay', with: pay } };
}

// Places a figure where it gets the best cards.
function place(view, me, random) {
  const enemy = view.players.find((id) => id !== me);
  const free = BORDER.map((_, i) => i).filter((i) => !canPlace(view, me, i));
  const before = crossings(view.figures[me]);
  const rated = free.map((i) => {
    const now = crossings([...view.figures[me], i]).filter((c) => !before.includes(c));
    let value = borderValue(view, me, i) + now.reduce((n, c) => n + cellValue(view, me, c), 0);
    // The first figure looks at the best cards along its line.
    if (!view.figures[me].length) {
      const line = free.flatMap((k) => crossings([i, k]));
      value += Math.max(0, ...line.map((c) => cellValue(view, me, c))) * 0.8;
    }
    // Take away what the other tribe wants.
    const theirs = crossings([...view.figures[enemy], i]).length - crossings(view.figures[enemy]).length;
    return { i, value: value + theirs * 0.2 + random() * 0.05 };
  }).sort((a, b) => b.value - a.value);
  const [a, b] = rated;
  const close = b && a.value - b.value < 0.12 && BORDER[a.i].name !== BORDER[b.i].name;
  return {
    action: { t: 'place', border: a.i },
    say: close ? ['I had to decide between {0} and {1}. Both were equally good, so I took {0}.', BORDER[a.i].name, BORDER[b.i].name] : null,
  };
}

function decideOffer(view, me) {
  const lay = bestLay(view, me, view.offer);
  if (lay && lay.value > 0.4) return { action: { t: 'lay', row: lay.row } };
  if (view.hand === null) return { action: { t: 'keep' }, say: ['I cannot pay for this card yet, so I keep it for the Noble.'] };
  return { action: { t: 'throw' } };
}

// Turns many equal goods into what is missing.
function trade({ rows, box, most }) {
  const need = has(rows, 'trade') ? 1 : 2;
  if (box[most[0]] >= 5 && box.g < 3) return { action: { t: 'swap', give: most[0], get: 'g' } };
  if (box[most[0]] - need >= box[most[2]] + 2 && box[most[0]] >= need + 1) return { action: { t: 'swap', give: most[0], get: most[2] } };
  return { action: { t: 'enough' } };
}

// First everything that brings goods, then the cards that cost goods.
function useCards(view, me) {
  const goodsFirst = view.figures[me].find((i) => ['take', 'caravan'].includes(BORDER[i].kind));
  if (goodsFirst !== undefined) return { action: { t: 'use', border: goodsFirst } };
  const cells = [...view.markers[me]].sort((a, b) => Number(view.middle[b]?.kind === 'goods') - Number(view.middle[a]?.kind === 'goods') || cellValue(view, me, b) - cellValue(view, me, a));
  const trader = view.figures[me].find((i) => BORDER[i].kind === 'trader');
  if (cells.length && (trader === undefined || view.middle[cells[0]]?.kind === 'goods')) return { action: { t: 'use', cell: cells[0] } };
  return trader === undefined ? null : { action: { t: 'use', border: trader } };
}

function layFromHand(view, me, rows) {
  if (view.hand === null || !has(rows, 'hand')) return null;
  const lay = bestLay(view, me, view.hand);
  return lay && lay.value > 0.4 ? { action: { t: 'hand', row: lay.row } } : null;
}

// The last figures at the border.
const LAST = {
  noble(view, me) {
    if (view.hand === null) return { skip: true };
    const lay = bestLay(view, me, view.hand, true);
    return lay && lay.value > 0.2 ? { row: lay.row } : { skip: true };
  },
  tribe: () => ({}),
  smith(view, me) {
    const box = view.box[me];
    const value = ([g, n, v]) => v - n * goodCost(g, box);
    const deal = smithDeals(box).sort((a, b) => value(b) - value(a))[0];
    return deal && value(deal) > 0 ? { deal } : { skip: true };
  },
};

function useLast(view, me) {
  const [border] = view.figures[me];
  if (border === undefined) return null;
  const how = LAST[BORDER[border].kind]?.(view, me) ?? { skip: true };
  return { action: { t: 'use', border, ...how } };
}

function endTurn({ box, most }) {
  if (box.g > 3) return { action: { t: 'return', good: 'g' } };
  return { action: goodsOf(box) > 10 ? { t: 'return', good: most[0] } : { t: 'done' } };
}

export function think(view, me, { random }) {
  if (!view.players.includes(me) || view.phase === 'over') return null;
  const [rows, box] = [view.rows[me], view.box[me]];
  const own = { rows, box, most: [...GOODS].sort((a, b) => box[b] - box[a]) };
  if (view.phase === 'raid') return payFor(view, me, own);
  if (view.players[view.turn] !== me) return null;
  if (view.phase === 'place') return place(view, me, random);
  if (view.pick) return { action: { t: 'pick', good: own.most.at(-1) } };
  if (view.offer !== null) return decideOffer(view, me);
  if (view.trading) return trade(own);
  return useCards(view, me) ?? layFromHand(view, me, rows) ?? useLast(view, me) ?? endTurn(own);
}
