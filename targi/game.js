import { html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { BORDER, GOODS, GOODS_CARDS, SYMBOLS, TRIBE } from './cards.js';
import { FIGURES, act, canPay, canPlace, goodsOf, has, newGame, other, price, score, smithDeals, spot, viewFor } from './rules.js';

export { act, viewFor };
export const options = [{ name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'The game ends with', choices: [[12, '12 tribe cards'], [8, '8 tribe cards, short']] }];
export const create = ({ options: { goal }, players }) => newGame({ players, goal: Number(goal ?? 12) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => ((game.phase === 'raid' ? game.owed[id] : ['place', 'act'].includes(game.phase) && game.players[game.turn] === id) ? 'Turn' : '');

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
const many = (box) => Object.entries(box).flatMap(([g, n]) => (g === 'any' ? [':tadates:/:tasalt:/:tapepper:'] : Array(n).fill(ICON[g]))).join(' ');
const costText = (cost) => many(Object.fromEntries(Object.entries(cost).filter(([, n]) => n > 0))) || 'free';

const tribeCard = (index, extra = '') => {
  const card = TRIBE[index];
  const [name] = SYMBOLS[card.symbol];
  return html`<div class="tr-card ${card.symbol} ${extra}"><img class="tr-thumb" src="${raw(`./targi/art/tribe-${card.symbol}.webp`)}" alt="" draggable="false"><b>${name}</b><em>${card.points} :tastar:</em><span>${costText(card.cost)}</span>${card.power && html`<small>${card.power.text}</small>`}</div>`;
};

const deed = (news, players) => html`${nameOf(players, news.id)}: ${news.laid !== undefined ? `lays ${SYMBOLS[TRIBE[news.laid].symbol][0]}`
  : news.goods !== undefined ? many(GOODS_CARDS[news.goods]) : ICON[news.took]}`;
export const story = (game) => { const { id: by, ...news } = game.news ?? {}; return game.news && { by, news, round: game.round }; };
export const tell = ({ by, news, round }, players) => html`<small>${`Round ${round}`}</small> ${deed({ id: by, ...news }, players)}`;

function render({ me, players, game }, local) {
  const { phase, box } = game;
  const plays = game.players.includes(me);
  const self = plays ? me : game.players[0];
  const rival = other(game, self);
  const now = game.players[game.turn];
  const mine = plays && now === me && (phase === 'place' || phase === 'act');
  const own = box[self];
  const rows = game.rows[self];
  const color = (id) => (id === self ? 'mine' : 'theirs');
  const free = rows.map((r, i) => [r.length, i]).filter(([n]) => n < 4);
  const busy = phase === 'act' && (game.offer !== null || game.pick || game.trading);

  // ---- The table ----

  const cell = (content, { at, label, look = '', key, on = '' }) => html`<button class="ta-cell ${look} ${local.at === key ? 'chosen' : ''} ${on}" style="grid-area:${at}"
    data-set="${json({ at: key, row: null, from: null })}" aria-label="${label}">${content}</button>`;
  const borderArt = (b) => (b.kind === 'take' ? `./targi/art/good-${b.good}.webp` : `./targi/art/border-${b.kind}.webp`);
  const border = BORDER.map((b, i) => {
    const [r, c] = spot(i);
    const owner = game.players.find((id) => game.figures[id].includes(i));
    const open = mine && phase === 'place' && !canPlace(game, me, i);
    return cell(html`<img class="ta-bg" src="${raw(borderArt(b))}" alt="" draggable="false">${b.kind !== 'take' && html`<small>${b.name}</small>`}${i === game.robber && html`<i class="robber">:tarobber:</i>`}${owner && html`<i class="figure ${color(owner)}"></i>`}`,
      { at: `${r + 1}/${c + 1}`, key: `b${i}`, label: b.name, look: b.kind === 'raid' ? 'corner' : 'edge', on: open || (mine && phase === 'act' && owner === me) ? 'target' : '' });
  });
  // A Targi looks along its row or column. Two lines cross on the cards that you will get.
  const planned = [...(plays ? game.figures[self] : []), ...(mine && phase === 'place' && local.at?.[0] === 'b' ? [Number(local.at.slice(1))] : [])];
  const lane = (i) => {
    if (phase !== 'place') return '';
    const down = planned.some((b) => [0, 4].includes(spot(b)[0]) && spot(b)[1] === (i % 3) + 1);
    const across = planned.some((b) => [0, 4].includes(spot(b)[1]) && spot(b)[0] === Math.floor(i / 3) + 1);
    return down && across ? 'lane crossing' : down || across ? 'lane' : '';
  };
  const middle = game.middle.map((m, i) => {
    const owner = game.players.find((id) => game.markers[id].includes(i));
    const at = `${Math.floor(i / 3) + 2}/${(i % 3) + 2}`;
    const mark = owner && html`<i class="marker ${color(owner)}"></i>`;
    if (!m || m.hidden) {
      const backArt = `./targi/art/back-${m?.kind === 'tribe' ? 'tribe' : 'goods'}.webp`;
      return cell(html`${m && html`<img class="ta-bg dim" src="${raw(backArt)}" alt="" draggable="false">`}<span>${m ? '·' : ''}</span>${mark}`, { at, key: `m${i}`, label: 'Used card', look: `hidden ${m?.kind ?? ''}` });
    }
    const on = mine && phase === 'act' && owner === me ? 'target' : '';
    if (m.kind === 'goods') return cell(html`<span class="pack">${many(GOODS_CARDS[m.card])}</span>${mark}`, { at, key: `m${i}`, label: 'Goods', look: `goods ${lane(i)}`, on });
    const card = TRIBE[m.card];
    return cell(html`<img class="ta-bg" src="${raw(`./targi/art/tribe-${card.symbol}.webp`)}" alt="" draggable="false"><small>${card.points} :tastar:${card.power ? ' :tastar:' : ''}</small>${mark}`, { at, key: `m${i}`, label: SYMBOLS[card.symbol][0], look: `tribe ${card.symbol} ${lane(i)}`, on });
  });

  // ---- What to do ----

  const send = (action, label, look = 'primary', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;
  const layButtons = (card, action, noble = false) => {
    const cost = price(card, rows, own, noble);
    if (!canPay(cost, own)) return html`<p class="hint center">You cannot pay for it now: ${costText(cost)}</p>`;
    return html`<p class="center">Lay it for ${costText(cost)}. In which row?</p>
      <div class="cta three">${free.map(([, i]) => send({ ...action, row: i }, `Row ${i + 1}`))}</div>`;
  };

  const useBorder = (i) => {
    const b = BORDER[i];
    const action = { t: 'use', border: i };
    const skip = send({ ...action, skip: true }, 'Do not use it', 'quiet');
    if (b.kind === 'noble') {
      if (game.hand === null) return html`<p class="hint center">You have no card in your hand.</p><div class="cta">${skip}</div>`;
      return html`${tribeCard(game.hand)}${layButtons(game.hand, action, true)}<div class="cta">${send({ ...action, throwAway: true }, 'Throw it away', '')}${skip}</div>`;
    }
    if (b.kind === 'smith') {
      const deals = smithDeals(own);
      return html`<div class="cta three">${deals.map(([g, n]) => send({ ...action, deal: [g, n] }, `${ICON[g].repeat(n)} :arrow: ${n === (g === 'g' ? 1 : 2) ? 1 : 3} :tastar:`, ''))}</div>
        ${!deals.length && html`<p class="hint center">You have nothing to offer.</p>`}<div class="cta">${skip}</div>`;
    }
    if (b.kind === 'mirage') {
      const from = game.markers[me].includes(local.from) ? local.from : game.markers[me][0];
      const goals = game.middle.map((m, c) => c).filter((c) => game.middle[c] && !game.middle[c].hidden && !game.players.some((p) => game.markers[p].includes(c)));
      const label = (c) => { const m = game.middle[c]; return m.kind === 'goods' ? many(GOODS_CARDS[m.card]) : `${SYMBOLS[TRIBE[m.card].symbol][1]} ${TRIBE[m.card].points} :tastar:`; };
      if (from === undefined) return html`<p class="hint center">You have no marker to move.</p><div class="cta">${skip}</div>`;
      return html`<p class="center">Move the marker from</p><div class="cta three">${game.markers[me].map((c) => html`<button class="${c === from ? 'chosen' : ''}" data-put="${json({ from: c })}">${label(c)}</button>`)}</div>
        <p class="center">to</p><div class="cta three">${goals.map((to) => send({ ...action, from, to }, label(to), ''))}</div><div class="cta">${skip}</div>`;
    }
    return html`<div class="cta">${send(action, b.kind === 'trader' ? 'Start to trade' : 'Use this card')}${skip}</div>`;
  };

  const about = () => {
    if (local.at === undefined) return '';
    const i = Number(local.at.slice(1));
    if (local.at[0] === 'b') {
      const b = BORDER[i];
      let buttons = '';
      if (mine && phase === 'place') {
        const no = canPlace(game, me, i);
        buttons = no ? html`<p class="hint center">${no}</p>` : html`<div class="cta">${send({ t: 'place', border: i }, 'Place a Targi here')}</div>`;
      } else if (mine && phase === 'act' && game.figures[me].includes(i)) buttons = useBorder(i);
      return html`<p class="center"><img class="ta-big" src="${raw(borderArt(b))}" alt="" draggable="false"><b>${b.name}</b><br>${b.text}</p>${buttons}`;
    }
    const m = game.middle[i];
    if (!m || m.hidden) return html`<p class="hint center">A new card opens here in the next round.</p>`;
    const yours = mine && phase === 'act' && game.markers[me].includes(i);
    return html`${m.kind === 'goods' ? html`<p class="center"><b>${many(GOODS_CARDS[m.card])}</b><br>${GOODS_CARDS[m.card].any ? 'Take one good of your choice.' : 'Take these goods.'}</p>` : tribeCard(m.card)}
      ${yours && html`<div class="cta">${send({ t: 'use', cell: i }, m.kind === 'goods' ? 'Take it' : 'Take this card')}${send({ t: 'use', cell: i, skip: true }, 'Do not use it', 'quiet')}</div>`}`;
  };

  const goodsButtons = (make, test = () => true, list = ['d', 's', 'p']) =>
    html`<div class="cta three">${list.map((g) => send(make(g), g === 'v' ? ':tastar:' : `${ICON[g]} ${g === 'g' ? 'Gold' : GOODS[g][0]}`, '', !test(g)))}</div>`;

  let task;
  if (phase === 'raid') {
    const owed = plays && game.owed[me];
    const corner = BORDER[game.robber];
    task = html`<p class="center"><b>:taswords: Raid!</b> ${corner.text}</p>${owed ? html`
      ${corner.gold ? goodsButtons((g) => ({ t: 'pay', with: g }), (g) => own[g] > 0, ['g']) : owed.goods > 0 && html`<p class="center">Give ${owed.goods} more:</p>${goodsButtons((g) => ({ t: 'pay', with: g }), (g) => own[g] > 0)}`}
      ${!owed.begun && html`<div class="cta">${send({ t: 'pay', with: 'v' }, `Pay ${corner.points} :tastar:`, '', own.v < corner.points && (corner.gold ? own.g > 0 : owed.goods > 0))}</div>`}`
    : html`<p class="center hint">The other tribe is paying.</p>`}`;
  } else if (!mine) task = html`<p class="center">${nameOf(players, now)} ${phase === 'place' ? 'places a Targi.' : 'uses the cards.'}</p>${about()}`;
  else if (phase === 'place') task = html`<p class="center"><b>Your turn.</b> Targi ${game.figures[me].length + 1} of ${FIGURES}. Tap a card at the border.</p>${about()}`;
  else if (game.pick) task = html`<p class="center"><b>Take one good:</b></p>${goodsButtons((good) => ({ t: 'pick', good }))}`;
  else if (game.offer !== null) {
    task = html`${tribeCard(game.offer)}${layButtons(game.offer, { t: 'lay' })}
      <div class="cta">${send({ t: 'throw' }, 'Throw it away', '')}${send({ t: 'keep' }, 'Keep it in your hand', '', game.hand !== null)}</div>`;
  } else if (game.trading) {
    const give = local.give && own[local.give] ? local.give : ['d', 's', 'p'].sort((a, b) => own[b] - own[a])[0];
    const rate = has(rows, 'trade') ? 1 : 2;
    task = html`<p class="center"><b>:tascales: Trader.</b> What do you give?</p><div class="cta three">${['d', 's', 'p'].map((g) => html`<button class="${g === give ? 'chosen' : ''}" data-put="${json({ give: g })}">${ICON[g]} ${own[g]}</button>`)}</div>
      <p class="center">What do you get?</p><div class="cta three">${['d', 's', 'p'].filter((g) => g !== give).map((g) => send({ t: 'swap', give, get: g }, `${ICON[give].repeat(rate)} :arrow: ${ICON[g]}`, '', own[give] < rate))}
      ${send({ t: 'swap', give, get: 'g' }, `${ICON[give].repeat(3)} :arrow: :tagold:`, '', own[give] < 3)}</div><div class="cta">${send({ t: 'enough' }, 'Trade is done')}</div>`;
  } else {
    const left = game.figures[me].length + game.markers[me].length;
    const over = goodsOf(own) > 10 || own.g > 3;
    const hint = left ? html`<p class="center"><b>Your turn.</b> Tap one of your ${left} cards.</p>` : over
      ? html`<p class="center"><b>You can keep 10 goods and 3 gold.</b> Give back:</p>${goodsButtons((good) => ({ t: 'return', good }), (g) => (g === 'g' ? own.g > 3 : goodsOf(own) > 10 && own[g] > 0), ['d', 's', 'p', 'g'])}`
      : html`<p class="center">All cards are used.</p>`;
    task = html`${hint}${left ? about() : ''}
      ${game.hand !== null && has(rows, 'hand') && html`${tribeCard(game.hand)}${layButtons(game.hand, { t: 'hand' })}`}
      ${!over && html`<div class="cta">${send({ t: 'done' }, 'End my turn', left ? 'quiet' : 'primary')}</div>`}`;
  }

  // ---- The two tribes ----

  const purse = (id) => html`<div class="ta-purse">${['d', 's', 'p', 'g', 'v'].map((g) => html`<span aria-label="${g === 'g' ? 'Gold' : g === 'v' ? 'Points' : GOODS[g][0]}">${ICON[g]}<b>${box[id][g]}</b></span>`)}
    ${game.handCount[id] > 0 && html`<span aria-label="Card in the hand">:wildcard:<b>1</b></span>`}</div>`;
  const tribe = (id) => html`<div class="seat ta-tribe ${color(id)}"><header>${who(players, id)}<small>${score(game.rows[id], box[id]).total} :tastar:</small></header>${purse(id)}
    <div class="ta-rows">${game.rows[id].map((row) => html`<div>${Array.from({ length: 4 }, (_, i) => (row[i] === undefined ? html`<i></i>`
      : html`<button class="${TRIBE[row[i]].symbol} ${local.see === `${id}${row[i]}` ? 'chosen' : ''}" data-set="${json({ see: `${id}${row[i]}` })}" aria-label="${SYMBOLS[TRIBE[row[i]].symbol][0]}">${SYMBOLS[TRIBE[row[i]].symbol][1]}${TRIBE[row[i]].power ? ':tastar:' : ''}</button>`))}</div>`)}</div>
    ${game.rows[id].flat().filter((c) => local.see === `${id}${c}`).map((c) => tribeCard(c))}
    ${id === me && game.hand !== null && html`<p class="hint">In your hand:</p>${tribeCard(game.hand)}`}</div>`;

  const news = game.news && html`<p class="news center">${deed(game.news, players)}</p>`;
  const raid = BORDER.findIndex((b, i) => i >= game.robber && b.kind === 'raid') - game.robber;
  const result = game.result;
  const line = (name, part) => html`<tr><th>${name}</th>${game.players.map((id) => html`<td>${result.scores[id][part]}</td>`)}</tr>`;
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', game.round)}${phase !== 'over' && raid > 0 && stat(':taswords: Raid in', raid)}${game.final && phase !== 'over' ? stat('Last round', '!') : ''}
      ${phase !== 'over' && steps(['Place 3 Targis each', 'Use your cards', 'Raid'], ['place', 'act', 'raid'].indexOf(phase))}</div>
    ${result && html`<div class="sheet center"><p class="result ${result.winner === self ? 'good' : ''}">${result.winner ? `${nameOf(players, result.winner)} wins!` : 'A draw!'}</p>
      <table class="ta-score"><tr><th></th>${game.players.map((id) => html`<td>${nameOf(players, id)}</td>`)}</tr>${line('Points taken', 'tokens')}${line('Tribe cards', 'cards')}${line('Extra points', 'powers')}${line('Full rows', 'rows')}${line('Total', 'total')}</table></div>`}
    <div class="board-box"><div class="ta-board">${border}${middle}</div></div>
    ${phase === 'place' && html`<p class="hint center">You get the 3 border cards and the cards where your lines cross.</p>`}
    <div class="own side-bar">${phase !== 'over' && html`<div class="sheet ${mine ? 'my-turn' : ''}">${task}</div>`}${news}${tribe(self)}${tribe(rival)}</div>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, {
  send, render,
  keyOf: (g) => `${g.round}${g.phase}${g.turn}${json(g.figures)}${json(g.markers)}${g.offer}${g.pick}${g.trading}`,
});
