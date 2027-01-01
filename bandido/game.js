import { html, json, mountScreen, nameOf, raw, stat, who } from '../shared/screen.js';
import { iconSvg } from '../shared/ui.js';
import { withBoardZoom } from './zoom.js';
import { SUPER, canPlace, cellsOf, exitsOf, joined, key, mapOf, mostAway, newGame, openExits, placesFor, removePlayer } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [{ name: 'exits', finished: (game) => [game.exits], label: 'First card', choices: [[5, '5 exits'], [6, '6 exits, harder']] }];
export const create = ({ options: { exits }, players }) => newGame({ players, exits: Number(exits ?? 5) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.order.includes(id);
export const decided = (game, id) => (game.phase === 'discard' && game.order.includes(id) ? Boolean(game.dropped[id]) : null);
export const tag = (game, id) => (!isOver(game) && game.phase !== 'discard' && game.order[game.turn] === id ? 'Turn' : '');
export const nextOptions = (game, before) => ({ ...before, exits: game.won ? 6 : game.exits });
export const nextLabel = (game) => (game.won && game.exits === 5 ? 'Now with 6 exits' : 'Play again');
export { leave as removePlayer };
function leave(game, id, players) {
  if (players.length < 2) return false;
  removePlayer(game, id);
  return true;
}
export const risky = ['place', 'drop', 'take']; // moves that cannot be changed later

export const rules = `
  <p>Bandido digs tunnels to get out of his cell. Close all exits together, before the cards run out.</p>
  <ol>
    <li>On your turn, place one of your three cards. It must join a tunnel and fit on all sides.</li>
    <li>Then you draw a new card.</li>
    <li>If none of your cards fits, all of them go under the pile. You get new ones.</li>
  </ol>
  <p>A card with a lamp is a dead end. It closes one tunnel.</p>
  <p>Talk about the plan. But do not show or describe your cards.</p>
  <p>A card covers two cells. So a hole of one cell with an exit can never be closed!</p>
  <p>You win when no exit is open. You lose when no card fits any more.</p>`;

// ---- Pictures ----

const SPOT = [[0, 50], [50, 0], [150, 0], [200, 50], [150, 100], [50, 100]];
const hub = (i) => (i === 2 || i === 3 || i === 4 ? 150 : 50);
const INTO = [[1, 0], [0, 1], [0, 1], [-1, 0], [0, -1], [0, -1]];
// A soft curve from one exit to another.
function curve(a, b) {
  const [p, q] = [SPOT[a], SPOT[b]];
  const reach = Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.55;
  const bend = (i) => SPOT[i].map((v, k) => v + INTO[i][k] * reach).join();
  return `M${p.join()}C${bend(a)} ${bend(b)} ${q.join()}`;
}
function tunnel(exits) {
  if (exits.length === 2) return curve(...exits);
  const lines = [];
  // Each half has a spot where its tunnels meet. All corners there are round.
  for (const x of new Set(exits.map(hub))) {
    const ends = exits.filter((i) => hub(i) === x).map((i) => SPOT[i]);
    if (exits.some((i) => hub(i) !== x)) ends.push([100, 50]);
    const flat = ends.filter((e) => e[1] === 50);
    const steep = ends.filter((e) => e[1] !== 50);
    if (ends.length !== 2 || flat.length !== 1) lines.push(...ends.map((e) => `M${e.join()}L${x},50`));
    for (const e of flat) for (const u of steep) lines.push(`M${e.join()}Q${x},50 ${u.join()}`);
  }
  return lines.join('');
}
const at = (folder, name) => `./${folder}/art/${name}.webp`;
// `skin` is the folder with the pictures. `turn` keeps the symbols upright.
function face(card, skin, turn = 0) {
  if (!card.exits) return '';
  const path = tunnel(card.exits);
  const big = ['super', 'lover'].includes(card.kind);
  const own = card.kind === 'lover' ? 'bandido' : skin;
  const upright = (x, y) => (turn ? `transform="rotate(${-90 * turn} ${x} ${y})"` : '');
  const image = (src, x, y, size) => `<image href="${src}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" ${upright(x, y)}/>`;
  const end = hub(card.exits[0]);
  const extra = big ? `<image href="${at(own, 'cell')}" x="24" y="14" width="152" height="72" preserveAspectRatio="xMidYMid slice"/><rect x="24" y="14" width="152" height="72" rx="10" class="bd-wall"/>${image(at(own, 'bandit'), 100, 50, 68)}`
    : card.kind === 'ladder' ? image(at('bandida', 'ladder'), 64, 46, 84)
      : card.kind !== 'plain' ? `<circle cx="100" cy="50" r="29" class="bd-disc"/>${image(at('bandida', card.kind), 100, 50, 44)}`
        : card.exits.length === 1 ? image(at('bandido', 'lamp'), end, 50, 46) : '';
  return raw(`<svg class="bd-face" viewBox="0 0 200 100" aria-hidden="true"><image href="${at(own, `earth-${1 + (card.id % 3)}`)}" width="200" height="100" preserveAspectRatio="none"/>
    <path d="${path}" class="bd-edge"/><path d="${path}" class="bd-hole"/><path d="${path}" class="bd-floor"/>${extra}</svg>`);
}

const OBJECTS = {
  backpack: ['Backpack', 'From now on you have one card more.'],
  dynamite: ['Dynamite', 'Place one more card right away.'],
  tool: ['Broken tool', 'Place all your cards. Then you draw three new ones.'],
  map: ['Map', 'Take three cards away from the table. The tunnels must stay joined.'],
  bottle: ['Water bottle', 'Nobody may talk until this player has the next turn.'],
  ladder: ['Ladder', 'Lead Bandida here. This exit may stay. Close all others.'],
  lover: ['Bandido', 'He must be on the table, too. You can pick his side.'],
  alarm: ['Alarm', 'Everybody throws one card away, and has one card less from now on.'],
  guard: ['Prison guard', 'The first five cards of the pile are gone.'],
};
const nameIt = (card) => OBJECTS[card.kind]?.[0] ?? (card.exits.length === 1 ? 'Dead end' : `Card with ${card.exits.length} exits`);

const exitsText = (n) => (n === 1 ? '1 exit is open' : `${n} exits are open`);
const newsText = ([kind, a, b, c], players) => ({
  place: () => html`${who(players, a)} ${OBJECTS[b] ? html`<b>${OBJECTS[b][0]}:</b> ` : ''}${c ? exitsText(c) : 'All exits are closed!'}`,
  swap: () => html`No card fits. All of them go under the pile.`,
  away: () => html`${a === 1 ? '1 card is gone from the table.' : `${a} cards are gone from the table.`}`,
  alarm: () => html`<b>${OBJECTS.alarm[0]}:</b> ${OBJECTS.alarm[1]}`,
  guard: () => html`<b>${OBJECTS.guard[0]}:</b> ${OBJECTS.guard[1]}`,
}[kind])();
export const story = (game) => game.news.length > 0 && { id: `${game.round}-${game.turn}-${game.table.length}-${game.news.length}-${game.news[0][0]}`, news: game.news };
export const tell = ({ news }, players) => html`${news.map((n) => html`<div>${newsText(n, players)}</div>`)}`;

const ENDS = { cards: 'No card fits any more, or the pile is empty.', early: 'All exits are closed, but a card that you need is missing.' };
const WINS = { bandido: 'Bandido is caught!', catch: 'Bandida is caught!', escape: 'Bandida is free!', lovers: 'Bandida and Bandido are free!' };
const GOALS = { bandido: 'Close all exits.', catch: 'Close all exits.', escape: 'Place the ladder. Close all other exits.', lovers: 'Place the ladder and Bandido. Close all other exits.' };

function render({ me, players, game }, local) {
  const skin = game.mode === 'bandido' ? 'bandido' : 'bandida';
  const { table } = game;
  const over = isOver(game);
  const turn = game.order[game.turn];
  const mine = !over && turn === me && game.phase !== 'discard';
  const placing = mine && game.phase === 'play';
  const clearing = mine && game.phase === 'map';
  const dropping = game.phase === 'discard' && game.order.includes(me) && !game.dropped[me];
  const map = mapOf(table);

  // ---- The card that the player wants to place ----
  const held = placing ? game.hand.find((c) => c.id === local.card) : null;
  const card = held && (held.kind === 'lover' ? { ...held, exits: SUPER[local.side ?? 5] } : held);
  const cells = [...new Map(exitsOf(table, map).map((e) => [key(e.x, e.y), e])).values()];
  const ways = card ? new Map(cells.map((e) => [key(e.x, e.y), placesFor(card, table, e, map)])) : new Map();
  const choices = card && local.cell ? ways.get(local.cell) ?? [] : [];
  const place = choices.length ? choices[(local.n ?? 0) % choices.length] : null;
  const fitting = placing && canPlace(game, game.hand);

  // ---- The table ----
  const shown = [...table, ...(place ? [{ ...card, ...place }] : [])].flatMap(cellsOf).concat(cells.map((e) => [e.x, e.y]));
  const xs = shown.map(([x]) => x);
  const ys = shown.map(([, y]) => y);
  const [left, top] = [Math.min(...xs) - 1, Math.min(...ys) - 1];
  const [cols, rows] = [Math.max(...xs) - left + 2, Math.max(...ys) - top + 2];
  const spot = (x, y, w) => `left:${((x - left) / cols) * 100}%;top:${((y - top) / rows) * 100}%;width:${(w / cols) * 100}%`;
  const middle = (c) => { const [[ax, ay], [bx, by]] = cellsOf(c); return [(ax + bx + 1) / 2, (ay + by + 1) / 2]; };
  const gone = clearing ? table.filter((c) => local[`c${c.id}`]) : [];
  const lay = (c, extra = '') => {
    const inner = face(c, skin, c.turn);
    const style = raw(`${spot(...middle(c), 2)};--turn:${c.turn * 90}deg`);
    const can = clearing && !['super', 'ladder', 'lover'].includes(c.kind);
    return can ? html`<button class="bd-card ${extra} ${gone.includes(c) ? 'gone' : ''}" style="${style}" data-set="${json({ [`c${c.id}`]: true })}" aria-label="${nameIt(c)}">${inner}</button>`
      : html`<div class="bd-card ${extra} ${c.id === game.last ? 'new' : ''}" style="${style}">${inner}</div>`;
  };
  const exit = (e) => {
    const k = key(e.x, e.y);
    const n = ways.get(k)?.length ?? 0;
    const now = local.cell === k;
    const style = raw(spot(e.x + 0.5, e.y + 0.5, 1));
    return n ? html`<button class="bd-exit can ${now ? 'now' : ''}" style="${style}" data-put="${json({ cell: k, n: now ? (local.n ?? 0) + 1 : 0 })}" aria-label="Exit, the card fits"></button>`
      : html`<span class="bd-exit ${card ? 'no' : ''}" style="${style}"></span>`;
  };
  const newest = table.find((c) => c.id === game.last);
  const size = { cols, rows, left, top, id: newest ? newest.id : null, last: newest ? middle(newest) : null };
  const board = html`<div class="board-box bd-box"><div class="bd-board" style="${raw(`--cols:${cols};--rows:${rows}`)}" data-size="${json(size)}">
    ${table.map((c) => lay(c))}${!over && cells.map(exit)}${place && lay({ ...card, ...place }, 'ghost')}</div></div>`;

  // ---- The own part ----
  const handCard = (c) => {
    const picked = card?.id === c.id || (dropping && local.drop === c.id);
    const can = placing ? placesFor(c, table, null, map).length > 0 || c.kind === 'lover' : dropping && !['ladder', 'lover'].includes(c.kind);
    return html`<button class="bd-hand ${picked ? 'chosen' : ''} ${placing && !can ? 'dull' : ''}" ${can ? '' : 'disabled'} data-put="${json(dropping ? { drop: c.id } : { card: picked ? null : c.id, cell: null, n: 0, side: null })}" aria-label="${nameIt(c)}">${face(c, skin)}
      ${OBJECTS[c.kind] && html`<small>${OBJECTS[c.kind][0]}</small>`}</button>`;
  };
  const send = (label, action, main = 'primary') => html`<button class="${main}" data-send="${json(action)}">${label}</button>`;
  const need = clearing ? mostAway(table) : 0;
  let bar;
  if (over) bar = html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? WINS[game.reason] : 'You lose together.'}</p>${!game.won && html`<p class="center">${ENDS[game.reason]}</p>`}`;
  else if (!game.order.includes(me)) bar = html`<p class="center">You are watching.</p>`;
  else if (dropping) bar = html`<p class="center"><b>Alarm!</b> Throw one card away.</p>${local.drop && html`<div class="cta">${send('Throw it away', { t: 'drop', card: local.drop })}</div>`}`;
  else if (game.phase === 'discard') bar = html`<p class="center">Waiting for the others.</p>`;
  else if (clearing) {
    const fine = gone.length === need && joined(table.filter((c) => !gone.includes(c)));
    bar = html`<p class="center"><b>Map:</b> ${need === 1 ? 'Tap 1 card on the table to take it away.' : `Tap ${need} cards on the table to take them away.`}</p>
      ${gone.length === need && !fine && html`<p class="center bad">The tunnels must stay joined.</p>`}${fine && html`<div class="cta">${send('Take them away', { t: 'take', cards: gone.map((c) => c.id) })}</div>`}`;
  } else if (!mine) bar = html`<p class="center">${`${nameOf(players, turn)} plays.`}</p>`;
  else if (!fitting) bar = html`<p class="center">None of your cards fits.</p><div class="cta">${send('Take new cards', { t: 'swap' })}</div>`;
  else {
    const why = game.more === 'dynamite' ? 'Dynamite: place one more card.' : game.more === 'tool' ? 'Broken tool: place all your cards.' : !card ? 'Your turn! Pick a card.' : !place ? 'Tap a bright exit.' : '';
    bar = html`${why && html`<p class="center">${why}</p>`}
      ${card?.kind === 'lover' && !place && html`<div class="cta">${[5, 6].map((n) => html`<button class="quiet" data-put="${json({ side: n, cell: null })}" aria-pressed="${card.exits.length === n}">${`${n} exits`}</button>`)}</div>`}
      ${card && OBJECTS[card.kind] && html`<p class="hint center">${OBJECTS[card.kind][1]}</p>`}
      ${place && html`<div class="cta">${choices.length > 1 && html`<button data-put="${json({ n: (local.n ?? 0) + 1 })}">${`Turn it (${((local.n ?? 0) % choices.length) + 1} of ${choices.length})`}</button>`}
        ${send('Place it here', { t: 'place', card: card.id, ...place, ...(card.kind === 'lover' ? { side: card.exits.length } : {}) })}</div>`}`;
  }
  const open = openExits(game).length;
  // The open exits are at the top already. So only special events are told here.
  const events = over ? [] : game.news.filter(([kind, , card]) => kind !== 'place' || OBJECTS[card]);
  return html`<div class="felt wide-felt bd-table ${skin}">
    <div class="stats">${stat('Open exits', open)}${stat('Cards left', game.deck)}
      <span class="bd-zoom" role="group" aria-label="Size of the board">${[['in', 'Bigger board', 'plus'], ['out', 'Smaller board', 'minus'], ['fit', 'Show the whole board', 'small']].map(([name, label, icon]) => html`<button type="button" data-board="${name}" aria-label="${label}" title="${label}">${raw(iconSvg(icon))}</button>`)}</span></div>
    ${game.mode !== 'bandido' && !over && html`<p class="hint center">${GOALS[game.mode]}</p>`}
    ${game.quiet && !over && html`<p class="news center">${OBJECTS.bottle[1]}</p>`}
    ${board}
    ${events.length > 0 && html`<p class="news center">${events.map((n) => html`${n[0] === 'place' ? html`<b>${OBJECTS[n[2]][0]}:</b> ${OBJECTS[n[2]][1]}` : newsText(n, players)} `)}</p>`}
    <div class="sheet dock own ${mine || dropping ? 'my-turn' : ''}">${bar}${game.hand.length > 0 && !over && html`<div class="bd-cards">${game.hand.map(handCard)}</div>`}</div>
  </div>`;
}

export { extras } from './extras.js';
export { OBJECTS };
export const mount = (root, { send }) => withBoardZoom(root, mountScreen(root, { send, render, keyOf: (g) => `${g.turn}${g.phase}${g.table.length}${g.hand.map((c) => c.id)}` }));
