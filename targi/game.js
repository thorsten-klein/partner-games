import { html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { BORDER, GOODS, GOODS_CARDS, SYMBOLS, TRIBE } from './cards.js';
import { FIGURES, canPay, canPlace, goodsOf, has, newGame, other, price, score, smithDeals, spot } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [{ name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'The game ends with', choices: [[12, '12 tribe cards'], [8, '8 tribe cards, short']] }];
export const create = ({ options: { goal }, players }) => newGame({ players, goal: Number(goal ?? 12) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);

function turnTag(game, id) {
  if (game.phase === 'raid' ? game.owed[id] : ['place', 'act'].includes(game.phase) && game.players[game.turn] === id) return 'Turn';
  return '';
}

export const tag = (game, id) => turnTag(game, id);

export { extras } from './extras.js';
export const risky = ['place', 'lay', 'throw']; // moves that cannot be changed later

export const rules = `
  <p>Lead a tribe in the desert. Collect goods and pay with them for tribe cards. The most points win.</p>
  <ol>
    <li>In turns, place three Targis on the border. Not on the robber, not in a corner, not opposite the other tribe.</li>
    <li>Look where the lines of your Targis cross. You also get these cards in the middle.</li>
    <li>Then use all your cards, in any order. Tap a card to see what it does.</li>
    <li>You can lay a tribe card at once and pay for it. Or keep one card in your hand. Later you lay it with the Noble.</li>
  </ol>
  <p><b>The robber</b> walks one card each round. In the corners he wants goods or points. In the last corner the game ends.</p>
  <p><b>Limits:</b> after your turn you keep at most 10 goods and 3 gold.</p>
  <p><b>Rows:</b> you lay three rows of four cards. A full row gives 4 points for four equal signs, or 2 points for four different signs.</p>
  <p>Dates :tadates:, salt :tasalt:, pepper :tapepper:, gold :tagold:, points :tastar:.</p>`;

const ICON = { d: ':tadates:', s: ':tasalt:', p: ':tapepper:', g: ':tagold:', v: ':tastar:' };
const many = (box) => Object.entries(box).flatMap(([g, n]) => (g === 'any' ? [':tadates:/:tasalt:/:tapepper:'] : new Array(n).fill(ICON[g]))).join(' ');
const costText = (cost) => many(Object.fromEntries(Object.entries(cost).filter(([, n]) => n > 0))) || 'free';

function tribeArt(card) {
  return `./targi/art/tribe-${card.symbol}.webp`;
}

function powerNote(card) {
  return html`<small>${card.power.text}</small>`;
}

const tribeCard = (index, extra = '') => {
  const card = TRIBE[index];
  const [name] = SYMBOLS[card.symbol];
  return html`<div class="tr-card ${card.symbol} ${extra}"><img class="tr-thumb" src="${raw(tribeArt(card))}" alt="" draggable="false"><b>${name}</b><em>${card.points} :tastar:</em><span>${costText(card.cost)}</span>${card.power && powerNote(card)}</div>`;
};

function newsText(news) {
  if (news.laid !== undefined) return `lays ${SYMBOLS[TRIBE[news.laid].symbol][0]}`;
  if (news.goods !== undefined) return many(GOODS_CARDS[news.goods]);
  return ICON[news.took];
}

const deed = (news, players) => html`${nameOf(players, news.id)}: ${newsText(news)}`;
export const story = (game) => { const { id: by, ...news } = game.news ?? {}; return game.news && { by, news, round: game.round }; };

function roundName(round) {
  return `Round ${round}`;
}

export const tell = ({ by, news, round }, players) => html`<small>${roundName(round)}</small> ${deed({ id: by, ...news }, players)}`;

function laneClass(down, across) {
  if (down && across) return 'lane crossing';
  if (down || across) return 'lane';
  return '';
}

function tradePrice(n, g) {
  if (n === (g === 'g' ? 1 : 2)) return 1;
  return 3;
}

function cardPanel(m) {
  if (m.kind === 'goods') return html`<p class="center"><b>${many(GOODS_CARDS[m.card])}</b><br>${GOODS_CARDS[m.card].any ? 'Take one good of your choice.' : 'Take these goods.'}</p>`;
  return tribeCard(m.card);
}

function goodLabel(g) {
  if (g === 'v') return ':tastar:';
  return `${ICON[g]} ${g === 'g' ? 'Gold' : GOODS[g][0]}`;
}

function payText(corner) {
  return `Pay ${corner.points} :tastar:`;
}

function payButton(send, corner, own, owed) {
  return html`<div class="cta">${send({ t: 'pay', with: 'v' }, payText(corner), '', own.v < corner.points && (corner.gold ? own.g > 0 : owed.goods > 0))}</div>`;
}

function raidPanel(owed, corner, goodsButtons, own, send) {
  if (owed) return html`
      ${corner.gold ? goodsButtons((g) => ({ t: 'pay', with: g }), (g) => own[g] > 0, ['g']) : owed.goods > 0 && html`<p class="center">Give ${owed.goods} more:</p>${goodsButtons((g) => ({ t: 'pay', with: g }), (g) => own[g] > 0)}`}
      ${!owed.begun && payButton(send, corner, own, owed)}`;
  return html`<p class="center hint">The other tribe is paying.</p>`;
}

function turnHint(left, over, goodsButtons, own) {
  if (left) return html`<p class="center"><b>Your turn.</b> Tap one of your ${left} cards.</p>`;
  if (over) return html`<p class="center"><b>You can keep 10 goods and 3 gold.</b> Give back:</p>${goodsButtons((good) => ({ t: 'return', good }), (g) => (g === 'g' ? own.g > 3 : goodsOf(own) > 10 && own[g] > 0), ['d', 's', 'p', 'g'])}`;
  return html`<p class="center">All cards are used.</p>`;
}

function goodName(g) {
  if (g === 'g') return 'Gold';
  if (g === 'v') return 'Points';
  return GOODS[g][0];
}

function cardKey(id, row, i) {
  return `${id}${row[i]}`;
}

function rowCard(row, i, local, id) {
  if (row[i] === undefined) return html`<i></i>`;
  return html`<button class="${TRIBE[row[i]].symbol} ${local.see === cardKey(id, row, i) ? 'chosen' : ''}" data-set="${json({ see: cardKey(id, row, i) })}" aria-label="${SYMBOLS[TRIBE[row[i]].symbol][0]}">${SYMBOLS[TRIBE[row[i]].symbol][1]}${TRIBE[row[i]].power ? ':tastar:' : ''}</button>`;
}

function cellName(b) {
  return html`<small>${b.name}</small>`;
}

function robberTag() {
  return html`<i class="robber">:tarobber:</i>`;
}

function figureTag(color, owner) {
  return html`<i class="figure ${color(owner)}"></i>`;
}

function backPicture(backArt) {
  return html`<img class="ta-bg dim" src="${raw(backArt)}" alt="" draggable="false">`;
}

function tribeBack(card) {
  return `./targi/art/tribe-${card.symbol}.webp`;
}

function rowText(i) {
  return `Row ${i + 1}`;
}

function dealText(g, n) {
  return `${ICON[g].repeat(n)} :arrow: ${tradePrice(n, g)} :tastar:`;
}

function noDealNote() {
  return html`<p class="hint center">You have nothing to offer.</p>`;
}

function markerButton(c, from, label) {
  return html`<button class="${c === from ? 'chosen' : ''}" data-put="${json({ from: c })}">${label(c)}</button>`;
}

function useButton(send, i, m) {
  return html`<div class="cta">${send({ t: 'use', cell: i }, m.kind === 'goods' ? 'Take it' : 'Take this card')}${send({ t: 'use', cell: i, skip: true }, 'Do not use it', 'quiet')}</div>`;
}

function giveButton(g, give, own) {
  return html`<button class="${g === give ? 'chosen' : ''}" data-put="${json({ give: g })}">${ICON[g]} ${own[g]}</button>`;
}

function swapText(give) {
  return `${ICON[give].repeat(3)} :arrow: :tagold:`;
}

function doneButton(send, left) {
  return html`<div class="cta">${send({ t: 'done' }, 'End my turn', left ? 'quiet' : 'primary')}</div>`;
}

function goodCount(g, box, id) {
  return html`<span aria-label="${goodName(g)}">${ICON[g]}<b>${box[id][g]}</b></span>`;
}

function handNote() {
  return html`<span aria-label="Card in the hand">:wildcard:<b>1</b></span>`;
}

function handCard(game) {
  return html`<p class="hint">In your hand:</p>${tribeCard(game.hand)}`;
}

function resultCell(result, id, part) {
  return html`<td>${result.scores[id][part]}</td>`;
}

function winsText(players, result) {
  return `${nameOf(players, result.winner)} wins!`;
}

function resultHead(players, id) {
  return html`<td>${nameOf(players, id)}</td>`;
}

const GOOD_IDS = ['d', 's', 'p'];

const send = (action, label, look = 'primary', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;
const goodsButtons = (make, test = () => true, list = GOOD_IDS) =>
  html`<div class="cta three">${list.map((g) => send(make(g), goodLabel(g), '', !test(g)))}</div>`;

// ---- The table. `seat` is what this player sees, see render. ----

const borderArt = (b) => (b.kind === 'take' ? `./targi/art/good-${b.good}.webp` : `./targi/art/border-${b.kind}.webp`);

function cell({ local }, content, { at, label, look = '', key, on = '' }) {
  return html`<button class="ta-cell ${look} ${local.at === key ? 'chosen' : ''} ${on}" style="grid-area:${at}"
    data-set="${json({ at: key, row: null, from: null })}" aria-label="${label}">${content}</button>`;
}

function borderCell(seat, b, i) {
  const { game, me, mine, phase, color } = seat;
  const [r, c] = spot(i);
  const owner = game.players.find((id) => game.figures[id].includes(i));
  const open = mine && phase === 'place' && !canPlace(game, me, i);
  return cell(seat, html`<img class="ta-bg" src="${raw(borderArt(b))}" alt="" draggable="false">${b.kind !== 'take' && cellName(b)}${i === game.robber && robberTag()}${owner && figureTag(color, owner)}`,
    { at: `${r + 1}/${c + 1}`, key: `b${i}`, label: b.name, look: b.kind === 'raid' ? 'corner' : 'edge', on: open || (mine && phase === 'act' && owner === me) ? 'target' : '' });
}

// A Targi looks along its row or column. Two lines cross on the cards that you will get.
function plannedBy({ game, self, plays, mine, phase, local }) {
  const next = mine && phase === 'place' && local.at?.[0] === 'b' ? [Number(local.at.slice(1))] : [];
  return [...(plays ? game.figures[self] : []), ...next];
}

function laneOf(seat, i) {
  if (seat.phase !== 'place') return '';
  const planned = plannedBy(seat);
  const down = planned.some((b) => [0, 4].includes(spot(b)[0]) && spot(b)[1] === (i % 3) + 1);
  const across = planned.some((b) => [0, 4].includes(spot(b)[1]) && spot(b)[0] === Math.floor(i / 3) + 1);
  return laneClass(down, across);
}

function usedCell(seat, m, mark, place) {
  const backArt = `./targi/art/back-${m?.kind === 'tribe' ? 'tribe' : 'goods'}.webp`;
  return cell(seat, html`${m && backPicture(backArt)}<span>${m ? '·' : ''}</span>${mark}`, { ...place, label: 'Used card', look: `hidden ${m?.kind ?? ''}` });
}

function middleCell(seat, m, i) {
  const { game, me, mine, phase, color } = seat;
  const owner = game.players.find((id) => game.markers[id].includes(i));
  const place = { at: `${Math.floor(i / 3) + 2}/${(i % 3) + 2}`, key: `m${i}` };
  const mark = owner && html`<i class="marker ${color(owner)}"></i>`;
  if (!m || m.hidden) return usedCell(seat, m, mark, place);
  const on = mine && phase === 'act' && owner === me ? 'target' : '';
  if (m.kind === 'goods') return cell(seat, html`<span class="pack">${many(GOODS_CARDS[m.card])}</span>${mark}`, { ...place, label: 'Goods', look: `goods ${laneOf(seat, i)}`, on });
  const card = TRIBE[m.card];
  return cell(seat, html`<img class="ta-bg" src="${raw(tribeBack(card))}" alt="" draggable="false"><small>${card.points} :tastar:${card.power ? ' :tastar:' : ''}</small>${mark}`, { ...place, label: SYMBOLS[card.symbol][0], look: `tribe ${card.symbol} ${laneOf(seat, i)}`, on });
}

// ---- What to do ----

function layButtons({ rows, own }, card, action, noble = false) {
  const cost = price(card, rows, own, noble);
  if (!canPay(cost, own)) return html`<p class="hint center">You cannot pay for it now: ${costText(cost)}</p>`;
  const free = rows.map((r, i) => i).filter((i) => rows[i].length < 4);
  return html`<p class="center">Lay it for ${costText(cost)}. In which row?</p>
      <div class="cta three">${free.map((i) => send({ ...action, row: i }, rowText(i)))}</div>`;
}

// The name of a card in the middle on a button.
function middleLabel(m) {
  if (m.kind === 'goods') return many(GOODS_CARDS[m.card]);
  const { symbol, points } = TRIBE[m.card];
  return `${SYMBOLS[symbol][1]} ${points} :tastar:`;
}

// Some cards at the border need a decision.
const USES = {
  noble(seat, action, skip) {
    const { hand } = seat.game;
    if (hand === null) return html`<p class="hint center">You have no card in your hand.</p><div class="cta">${skip}</div>`;
    return html`${tribeCard(hand)}${layButtons(seat, hand, action, true)}<div class="cta">${send({ ...action, throwAway: true }, 'Throw it away', '')}${skip}</div>`;
  },
  smith({ own }, action, skip) {
    const deals = smithDeals(own);
    return html`<div class="cta three">${deals.map(([g, n]) => send({ ...action, deal: [g, n] }, dealText(g, n), ''))}</div>
        ${!deals.length && noDealNote()}<div class="cta">${skip}</div>`;
  },
  mirage({ game, me, local }, action, skip) {
    const own = game.markers[me];
    const from = own.includes(local.from) ? local.from : own[0];
    if (from === undefined) return html`<p class="hint center">You have no marker to move.</p><div class="cta">${skip}</div>`;
    const goals = game.middle.map((m, c) => c).filter((c) => game.middle[c] && !game.middle[c].hidden && !game.players.some((p) => game.markers[p].includes(c)));
    const label = (c) => middleLabel(game.middle[c]);
    return html`<p class="center">Move the marker from</p><div class="cta three">${own.map((c) => markerButton(c, from, label))}</div>
        <p class="center">to</p><div class="cta three">${goals.map((to) => send({ ...action, from, to }, label(to), ''))}</div><div class="cta">${skip}</div>`;
  },
};

function useBorder(seat, i) {
  const { kind } = BORDER[i];
  const action = { t: 'use', border: i };
  const skip = send({ ...action, skip: true }, 'Do not use it', 'quiet');
  return USES[kind]?.(seat, action, skip) ?? html`<div class="cta">${send(action, kind === 'trader' ? 'Start to trade' : 'Use this card')}${skip}</div>`;
}

function borderButtons(seat, i) {
  const { game, me, mine, phase } = seat;
  if (!mine) return '';
  if (phase === 'act') return game.figures[me].includes(i) ? useBorder(seat, i) : '';
  const no = canPlace(game, me, i);
  return no ? html`<p class="hint center">${no}</p>` : html`<div class="cta">${send({ t: 'place', border: i }, 'Place a Targi here')}</div>`;
}

// The card that the player tapped.
function about(seat) {
  const { game, me, mine, phase, local } = seat;
  if (local.at === undefined) return html``;
  const i = Number(local.at.slice(1));
  if (local.at[0] === 'b') {
    const b = BORDER[i];
    return html`<p class="center"><img class="ta-big" src="${raw(borderArt(b))}" alt="" draggable="false"><b>${b.name}</b><br>${b.text}</p>${borderButtons(seat, i)}`;
  }
  const m = game.middle[i];
  if (!m || m.hidden) return html`<p class="hint center">A new card opens here in the next round.</p>`;
  const yours = mine && phase === 'act' && game.markers[me].includes(i);
  return html`${cardPanel(m)}
      ${yours && useButton(send, i, m)}`;
}

function raidTask({ game, me, plays, own }) {
  const owed = plays && game.owed[me];
  const corner = BORDER[game.robber];
  return html`<p class="center"><b>:taswords: Raid!</b> ${corner.text}</p>${raidPanel(owed, corner, goodsButtons, own, send)}`;
}

function offerTask(seat) {
  const { game } = seat;
  return html`${tribeCard(game.offer)}${layButtons(seat, game.offer, { t: 'lay' })}
      <div class="cta">${send({ t: 'throw' }, 'Throw it away', '')}${send({ t: 'keep' }, 'Keep it in your hand', '', game.hand !== null)}</div>`;
}

function tradeTask({ rows, own, local }) {
  const give = local.give && own[local.give] ? local.give : [...GOOD_IDS].sort((a, b) => own[b] - own[a])[0];
  const rate = has(rows, 'trade') ? 1 : 2;
  return html`<p class="center"><b>:tascales: Trader.</b> What do you give?</p><div class="cta three">${GOOD_IDS.map((g) => giveButton(g, give, own))}</div>
      <p class="center">What do you get?</p><div class="cta three">${GOOD_IDS.filter((g) => g !== give).map((g) => send({ t: 'swap', give, get: g }, `${ICON[give].repeat(rate)} :arrow: ${ICON[g]}`, '', own[give] < rate))}
      ${send({ t: 'swap', give, get: 'g' }, swapText(give), '', own[give] < 3)}</div><div class="cta">${send({ t: 'enough' }, 'Trade is done')}</div>`;
}

function turnTask(seat) {
  const { game, me, rows, own } = seat;
  const left = game.figures[me].length + game.markers[me].length;
  const over = goodsOf(own) > 10 || own.g > 3;
  return html`${turnHint(left, over, goodsButtons, own)}${left ? about(seat) : ''}
      ${game.hand !== null && has(rows, 'hand') && html`${tribeCard(game.hand)}${layButtons(seat, game.hand, { t: 'hand' })}`}
      ${!over && doneButton(send, left)}`;
}

function taskFor(seat) {
  const { game, players, me, now, mine, phase } = seat;
  if (phase === 'raid') return raidTask(seat);
  if (!mine) return html`<p class="center">${nameOf(players, now)} ${phase === 'place' ? 'places a Targi.' : 'uses the cards.'}</p>${about(seat)}`;
  if (phase === 'place') return html`<p class="center"><b>Your turn.</b> Targi ${game.figures[me].length + 1} of ${FIGURES}. Tap a card at the border.</p>${about(seat)}`;
  if (game.pick) return html`<p class="center"><b>Take one good:</b></p>${goodsButtons((good) => ({ t: 'pick', good }))}`;
  if (game.offer !== null) return offerTask(seat);
  return game.trading ? tradeTask(seat) : turnTask(seat);
}

// ---- The two tribes and the result ----

function purse({ game }, id) {
  return html`<div class="ta-purse">${['d', 's', 'p', 'g', 'v'].map((g) => goodCount(g, game.box, id))}
    ${game.handCount[id] > 0 && handNote()}</div>`;
}

function tribe(seat, id) {
  const { game, players, me, local, color } = seat;
  return html`<div class="seat ta-tribe ${color(id)}"><header>${who(players, id)}<small>${score(game.rows[id], game.box[id]).total} :tastar:</small></header>${purse(seat, id)}
    <div class="ta-rows">${game.rows[id].map((row) => html`<div>${Array.from({ length: 4 }, (_, i) => rowCard(row, i, local, id))}</div>`)}</div>
    ${game.rows[id].flat().filter((c) => local.see === `${id}${c}`).map((c) => tribeCard(c))}
    ${id === me && game.hand !== null && handCard(game)}</div>`;
}

function resultSheet({ game, players, self }) {
  const { result } = game;
  const line = (name, part) => html`<tr><th>${name}</th>${game.players.map((id) => resultCell(result, id, part))}</tr>`;
  return html`<div class="sheet center"><p class="result ${result.winner === self ? 'good' : ''}">${result.winner ? winsText(players, result) : 'A draw!'}</p>
      <table class="ta-score"><tr><th></th>${game.players.map((id) => resultHead(players, id))}</tr>${line('Points taken', 'tokens')}${line('Tribe cards', 'cards')}${line('Extra points', 'powers')}${line('Full rows', 'rows')}${line('Total', 'total')}</table></div>`;
}

function statsRow({ game, phase }) {
  const raid = BORDER.findIndex((b, i) => i >= game.robber && b.kind === 'raid') - game.robber;
  return html`<div class="stats">${stat('Round', game.round)}${phase !== 'over' && raid > 0 && stat(':taswords: Raid in', raid)}${game.final && phase !== 'over' ? stat('Last round', '!') : ''}
      ${phase !== 'over' && steps(['Place 3 Targis each', 'Use your cards', 'Raid'], ['place', 'act', 'raid'].indexOf(phase))}</div>`;
}

function render({ me, players, game }, local) {
  const { phase } = game;
  const plays = game.players.includes(me);
  const self = plays ? me : game.players[0];
  const now = game.players[game.turn];
  const mine = plays && now === me && (phase === 'place' || phase === 'act');
  const seat = { me, players, game, local, phase, plays, self, now, mine, own: game.box[self], rows: game.rows[self], color: (id) => (id === self ? 'mine' : 'theirs') };
  return html`<div class="felt wide-felt">
    ${statsRow(seat)}
    ${game.result && resultSheet(seat)}
    <div class="board-box"><div class="ta-board">${BORDER.map((b, i) => borderCell(seat, b, i))}${game.middle.map((m, i) => middleCell(seat, m, i))}</div></div>
    ${phase === 'place' && html`<p class="hint center">You get the 3 border cards and the cards where your lines cross.</p>`}
    <div class="own side-bar">${phase !== 'over' && html`<div class="sheet ${mine ? 'my-turn' : ''}">${taskFor(seat)}</div>`}${game.news && html`<p class="news center">${deed(game.news, players)}</p>`}${tribe(seat, self)}${tribe(seat, other(game, self))}</div>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, {
  send, render,
  keyOf: (g) => `${g.round}${g.phase}${g.turn}${json(g.figures)}${json(g.markers)}${g.offer}${g.pick}${g.trading}`,
});
