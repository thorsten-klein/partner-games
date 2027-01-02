import { html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { tip } from '../shared/tips.js';
import { playerColor } from '../shared/ui.js';
import { ARCH, CHAINS, FIRST_HEROES, FOES, GOALS, HEROES, LANDS, LINES, SPECIALS, THORNS, TRACK, fullLines, gateOf, newGame, removePlayer, sizeOf, whyNot } from './rules.js';

export { act, viewFor } from './rules.js';
const side = (name, label, a, b) => ({ name, label, choices: [['A', a], ['B', b]] });
export const options = [
  { name: 'goal', finished: (game) => [game.goal], label: 'Adventure', choices: GOALS.map(([n, name]) => [n, `${name}: ${n} stones`]) },
  { name: 'heroes', label: 'Heroes', choices: [['all', 'All ten'], ['first', 'The first four']] },
  { name: 'specials', label: 'Special enemies', choices: SPECIALS, hint: 'With special enemies, 6 or more stones are a good goal.' },
  side('desert', 'Desert', 'Pyramid', 'Sand worm'),
  side('fortress', 'Fortress', 'Three gates', 'Three towers'),
  side('forest', 'Forest', 'Long path', 'The arch'),
  side('cave', 'Ice cave', 'Ghost lights', 'Shrine'),
];
export const roles = ({ heroes }) => (heroes === 'first' ? FIRST_HEROES : Object.keys(HEROES)).map((id) => (
  { id, name: HEROES[id][0], text: HEROES[id][1], picture: `./adventure/art/hero-${id}.webp`, max: 1 }));
export const create = ({ options: { goal, heroes, roles: picks, specials, ...sides }, players }) =>
  newGame({ players, goal: Number(goal ?? 5), heroes: picks ?? heroes ?? 'all', specials: specials ? specials.split(',') : [], sides });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.order.includes(id);
const active = (game) => (game.phase === 'over' ? null : game.order[game.turn]);
export const tag = (game, id) => (active(game) === id ? 'Turn' : '');
export const nextOptions = (game, before) => ({ ...before, goal: Math.min(8, game.goal + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.goal < 8 ? 'Next adventure' : 'Try again');
export { leave as removePlayer };

function leave(game, id, players) {
  if (players.length < 2) return false;
  removePlayer(game, id);
  return true;
}
export const risky = ['place']; // moves that cannot be changed later

export const rules = `
  <p>Win enough power stones together, before one land falls to the Lord of Shadows.</p>
  <h3>Your turn</h3>
  <ol>
    <li>Roll all your dice.</li>
    <li>Pick one number. Place one or more dice with it on <b>one</b> land, <b>one</b> enemy or the counter vortex.</li>
    <li>The other dice roll again. Go on until all dice are placed. You cannot stop early.</li>
    <li>Then the next enemy comes.</li>
  </ol>
  <p>Dice stay where they are until a task is done. Dice that come back wait for your next turn.</p>
  <h3>The lands</h3>
  <ul>
    <li><b>Desert, pyramid:</b> three ones finish a part. One of these dice moves on. Three dice there give a stone, and the desert keeps one die forever.</li>
    <li><b>Desert, sand worm:</b> ones on any field. A full chain moves the worm. Then you may take back the dice of this chain. All five chains give a stone.</li>
    <li><b>Fortress, three gates:</b> four twos, four threes and four fours open the gates. All three open gates give a stone.</li>
    <li><b>Fortress, three towers:</b> each tower needs 3, then 4, then 5 equal dice. Then it gives a stone.</li>
    <li><b>Forest, long path:</b> fives and sixes. The first stone needs 6 dice, then 7, 8 and 9.</li>
    <li><b>Forest, the arch:</b> sixes from the left, fives from the right. When it is full, one die with the number of the gate closes it. This die goes into the vortex. You get a stone.</li>
    <li><b>Ice cave, ghost lights:</b> each number once, one die of a roll. Four dice: bonus dice for all who helped. Five: also beat an enemy. Six: also heal one land fully.</li>
    <li><b>Ice cave, shrine:</b> one die of a roll. Equal numbers must not lie next to each other. Each full line brings its gift.</li>
  </ul>
  <h3>Enemies</h3>
  <ul>
    <li>A new enemy first calls all enemies with a <b>lower</b> rank. They attack again. Then it attacks, too.</li>
    <li>An attack takes dice out of the land, into the vortex. No dice there? Then the land takes 1 damage.</li>
    <li>Dice with a sum of 6 beat an enemy.</li>
    <li>The Lord of Shadows calls all enemies and hurts one land by 2, or all lands by 1. He always comes back.</li>
    <li><b>Dragon:</b> burns all dice with its number. <b>Phantom:</b> attacks a land by chance. <b>Stone giant:</b> breaks a hole of a damage track by chance.</li>
  </ul>
  <p><b>Counter vortex:</b> dice with a sum of 10 free all dice from the vortex. Placing there ends your turn.</p>
  <p><b>Bonus dice</b> roll with your dice, but only once. With fewer than four players you also have <b>ally dice</b>. They go to the player whose turn it is.</p>
  <p>You lose when a land has ${TRACK} damage, or when nobody has a die left.</p>
  <p>If an attack can take different dice, the game takes bonus and ally dice first.</p>`;

const art = (name) => raw(`./adventure/art/${name}.webp`);
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const pips = (value) => Array.from({ length: 9 }, (_, i) => html`<i class="${PIPS[value].includes(i + 1) ? 'on' : ''}"></i>`);
const LAND = { desert: 'Desert', fortress: 'Fortress', forest: 'Forest', cave: 'Ice cave' };
const HELP = {
  desertA: 'Three ones finish a part. One die moves on, the others come back. Three dice in the second part give a stone.',
  desertB: 'Ones on any field. Full chains count. All five chains give a stone.',
  fortressA: 'Four equal dice open a gate. All three gates give a stone.',
  fortressB: 'Each tower needs 3, then 4, then 5 equal dice. Then it gives a stone.',
  forestA: 'Fives and sixes up to the thorns. Each stone needs one die more.',
  forestB: 'Sixes from the left, fives from the right. Then one die with the number of the gate.',
  caveA: 'Each number once, one die of a roll. 4 dice: bonus dice. 5: beat an enemy, too. 6: heal a land, too.',
  caveB: 'One die of a roll. Equal numbers must not touch. A full line brings its gift.',
};
const FOE_HELP = {
  desert: 'Takes one die from the first part of the desert. On the other side of the board it takes two.', fortress: 'Takes one 2, one 3 and one 4 from the fortress.',
  forest: 'Takes one 5 and one 6 from the forest.', cave: 'Takes the highest die from the ice cave.',
  phantom: 'Attacks a land by chance, like a normal enemy there.', giant: 'Breaks a hole of a damage track by chance. It attacks again only with the Lord of Shadows.',
};
const GIFT = { heal1: [':paheart:', 'Heal 1 damage'], heal2: [':paheart::paheart:', 'Heal 2 damage'], bonus: [':dice::dice:', 'Two bonus dice'], kill: [':taswords:', 'Beat an enemy'], free: [':arrow:', 'Free one die from the vortex'] };
const GEMS = ['red', 'blue', 'yellow', 'green', 'violet', 'cyan'];

function gemArt(i) {
  return `icon-gem${GEMS[i % GEMS.length]}`;
}

const gem = (i) => html`<img class="ad-gem" src="${art(gemArt(i))}" alt="" draggable="false">`;
const LINE = ['#ff6b5e', '#ffd84d', '#5ec8ff', '#7be07b', '#d79bff', '#ffa84d'];
const WORM = [[15, 15], [15, 47], [46, 31], [46, 63], [77, 15], [77, 47], [108, 31], [108, 63], [139, 47]];
const SHRINE = [[37, 15], [75, 15], [18, 49], [56, 49], [94, 49], [18, 83], [56, 83]];
const REASONS = { dice: 'Nobody has a die left.', desert: 'The desert is lost.', fortress: 'The fortress is lost.', forest: 'The forest is lost.', cave: 'The ice cave is lost.' };

const times = (n, one, many) => (n === 1 ? one : many);

function landDieText(a) {
  if (a === 'all') return html`The land die shows: all lands`;
  if (a === 'none') return html`The land die shows: no land. Lucky!`;
  return html`The land die shows: ${LAND[a]}`;
}

function gateNews(a) {
  return `A gate opens: ${a}`;
}

function healedNews(a, b) {
  return `${LAND[a]}: healed by ${b}`;
}

function diceGone(b) {
  return `${b} dice are gone`;
}

function fireNews(a, b) {
  return `Dragon fire burns all dice with a ${a}: ${b}`;
}

const newsText = ([kind, a, b]) => ({
  stone: () => html`<b class="good">${LAND[a]}: you win a power stone!</b>`,
  gate: () => html`${gateNews(a)}`,
  part: () => html`A part of the desert is done.`,
  cave: () => html`The ice cave helps you.`,
  healed: () => html`${healedNews(a, b)}`,
  free: () => html`The counter vortex frees all dice.`,
  beaten: () => html`<b class="good">${FOES[a][0]}: beaten!</b>`,
  attack: () => html`<b>${FOES[a][0]}</b> attacks.`,
  lost: () => html`${LAND[a]}: ${times(b, '1 die is gone', diceGone(b))}.`,
  damage: () => html`<b class="bad">${LAND[a]}: ${b} damage</b>`,
  broken: () => html`<b class="bad">${LAND[a]}: one hole of the track breaks</b>`,
  fire: () => html`${fireNews(a, b)}`,
  face: () => html`${landDieText(a)}`,
}[kind])();
export const story = (game) => game.news.length > 0 && { id: `${game.round}-${game.turn}-${game.deck.length ?? game.deck}-${game.news.length}-${game.rolled.length}`, round: game.round, news: game.news };

function roundName(round) {
  return `Round ${round}`;
}

function newsRow(n) {
  return html`<div>${newsText(n)}</div>`;
}

export const tell = ({ round, news }) => html`<small>${roundName(round)}</small> ${news.map((n) => newsRow(n))}`;

function colorOfOwner(owner, players) {
  if (owner === 'bonus') return '#59636e';
  if (owner === 'ally') return '#8b5a2b';
  return playerColor(players, owner);
}

function ownerClass(die) {
  if (die.owner === 'bonus') return 'bonus';
  if (die.owner === 'ally') return 'ally';
  return '';
}

function diceToShow(moving, ask, mine, game) {
  if (moving) return ask.dice;
  if (mine && !ask && game.phase === 'place') return game.rolled;
  return [];
}

function fieldAction(now, clear, sendTo, land, i, next) {
  if (now) return html`data-set="${json(clear)}" data-send="${sendTo(land, land === 'cave' ? [i] : next)}"`;
  return html`data-put="${json({ spots: next })}"`;
}

function fieldContent(die, face, needs) {
  if (die) return face(die);
  if (needs) return html`<span class="die need">${pips(needs)}</span>`;
  return '';
}

function archNeeds(i) {
  if (i < ARCH / 2 - 1) return 6;
  if (i > ARCH / 2) return 5;
  return 0;
}

function damageClass(i, limit, game, land) {
  if (i >= limit) return 'gone';
  if (i < game.damage[land]) return 'hit';
  return '';
}

function poolDie(can, ask, d, face) {
  if (can) return html`<button class="die-button small target" data-send="${json(ask ? { t: 'answer', die: d.id } : { t: 'power', die: d.id })}" aria-label="Free this die">${face(d)}</button>`;
  return face(d);
}

function ownDice(ask, game, me, marked, at) {
  if (ask.t === 'steal') return game.pool[me].filter((d) => marked.includes(d.id));
  if (ask.t === 'chain') return ask.cells.map((c) => at.cells[c]).filter(Boolean);
  return [];
}

function ownerName(d, players) {
  if (d.owner === 'bonus') return 'the cave';
  if (d.owner === 'ally') return 'the allies';
  return nameOf(players, d.owner);
}

function placeHelp(chosen, two, fine, spots) {
  if (chosen.length) {
    if (two && !fine) return 'Pick dice of one number only.';
    if (spots.length) return `Tap ${chosen.length - spots.length} more`;
    return 'Tap where they go.';
  }
  return 'Pick dice of one number.';
}

function powerButton(hero, wide, clear, power) {
  if (hero === 'adventurer') return wide('Roll all again', { t: 'power' }, 'quiet');
  return html`<button class="quiet" data-put="${json({ ...clear, power: power ? null : true })}">${power ? 'Cancel' : 'Use power'}</button>`;
}

function iceDie(frost, d, face) {
  return html`<button class="die-button small ${frost === d ? 'chosen' : ''}" data-put="${json({ frost: frost === d ? null : d.id })}" aria-label="Ice cave, die ${d.value}">${face(d)}</button>`;
}

function archNoteText(at) {
  return `Now it needs one ${gateOf(at)}`;
}

function archKey(i) {
  return `a${i}`;
}

function gapHtml(at, i) {
  return html`<i class="gap ${gateOf(at) === i ? 'now' : ''}">${i}</i>`;
}

function levelText(at, v) {
  return `${at.level[v]} of 3`;
}

function openTick() {
  return html`<b class="ad-ok">:tick:</b>`;
}

function pathLine(cells, spot, i, done) {
  return `<polyline points="${cells.map((c) => spot[c].join()).join(' ')}" stroke="${LINE[i]}" ${done.includes(i) ? 'stroke-dasharray="1 5"' : ''}/>`;
}

function eatenDice(at, face) {
  return html`<div class="ad-eaten" aria-label="Kept by the desert">:paskull:${at.eaten.map((d) => face(d, 'tiny'))}</div>`;
}

function chainSpan(at, i, chain) {
  return html`<span class="${at.done.includes(i) ? 'done' : ''}" style="--line:${LINE[i]}" aria-label="Chain of ${chain.length}">${at.done.includes(i) ? ':tick:' : chain.length}</span>`;
}

function gateHtml(at, v, row) {
  return html`<div class="ad-gate ${at.open.includes(v) ? 'open' : ''}"><div>${at.open.includes(v) ? openTick() : row(at.parts[v], 4, v)}</div>
      <img src="${art('icon-gate')}" alt="" draggable="false"></div>`;
}

function towerGate(row, at, v) {
  return html`<div class="ad-gate tower"><div>${row(at.parts[v], sizeOf('B', at, v), v)}</div><small>${levelText(at, v)}</small></div>`;
}

function archCell(i, at, field) {
  return html`${i > 0 && gapHtml(at, i)}${field(at.left[i] ?? at.right[ARCH - 1 - i], archNeeds(i), archKey(i))}`;
}

function archNote(at) {
  return html`<p class="ad-note">${archNoteText(at)}</p>`;
}

function lineSpan(at, line, i, gift) {
  return html`<span class="${fullLines(at).some(([l]) => l === line) ? 'on' : ''}" style="--line:${LINE[i]}" aria-label="${GIFT[gift][1]}"><i></i>${GIFT[gift][0]}</span>`;
}

function hitAction(clear, kill, foe, chosen) {
  return html`data-set="${json(clear)}" data-send="${json(kill ? { t: 'answer', foe: foe.id } : { t: 'place', dice: chosen.map((d) => d.id), to: 'foe', foe: foe.id })}"`;
}

function sideArt(land, game) {
  return `${land}-${game.sides[land].toLowerCase()}`;
}

function foeList(foes, foeCard) {
  return html`<div class="ad-foes">${foes.map(foeCard)}</div>`;
}

function stayButton(clear, chosen) {
  return html`<button class="primary ad-here" data-set="${json(clear)}" data-send="${json({ t: 'place', dice: chosen.map((d) => d.id), to: 'counter' })}">Place here, end turn</button>`;
}

function foeArt(game) {
  return `foe-${game.last.kind}`;
}

function newsLine(n) {
  return html`<p>${newsText(n)}</p>`;
}

function newsPart(n) {
  return html`${newsText(n)} `;
}

function putAction(set) {
  return html`data-put="${json(set)}"`;
}

function dieName(d) {
  return `Die ${d.value}`;
}

function numberButton(clear, make, v) {
  return html`<button class="die-button small" data-set="${json(clear)}" data-send="${json(make(v))}" aria-label="Turn to ${v}"><span class="die need on">${pips(v)}</span></button>`;
}

function lostReason(game) {
  return html`<p class="center">${REASONS[game.reason]}</p>`;
}

function decidesText(players, turn) {
  return `${nameOf(players, turn)} decides.`;
}

function playsText(players, turn) {
  return `${nameOf(players, turn)} plays.`;
}

function ownDiceNote(game, me, face) {
  return html`<p class="hint center">Your dice: ${game.pool[me].map((d) => face(d, 'tiny blank'))}</p>`;
}

function pickKey(d) {
  return `p${d.id}`;
}

function pathDie(d, players, face) {
  return html`<button class="die-button" data-send="${json({ t: 'answer', die: d.id })}" aria-label="Die of ${ownerName(d, players)}">${face(d)}</button>`;
}

function takeBackText(on) {
  return `Take ${on.length} back`;
}

function healText(ask) {
  return `Heal one land by ${ask.n}.`;
}

function rollText(on) {
  return `Roll ${on.length} again`;
}

function markKey(d) {
  return `d${d.id}`;
}

function powerArt(hero) {
  return `hero-${hero}`;
}

function iceRow(ice, frost, face) {
  return html`<p class="hint center ad-ice">Take along from the ice cave: ${ice.map((d) => iceDie(frost, d, face))}</p>`;
}

function heroArt(game, id) {
  return `hero-${game.heroes[id]}`;
}

function dieBar(ownerColor, d) {
  return html`<i style="background:${raw(ownerColor(d.owner))}"></i>`;
}

const ONE_TO_6 = [1, 2, 3, 4, 5, 6];
const isSpotty = (game, land) => game.sides[land] === 'B' && (land === 'desert' || land === 'cave'); // people pick the fields here

function faceOf(players) {
  return (die, look = '') => html`<span class="die ad ${ownerClass(die)} ${look}" style="background:${raw(colorOfOwner(die.owner, players))}">${pips(die.value)}</span>`;
}

// What the player has picked, and what can be done with it.
function picksOf({ me, game }, local) {
  const mine = active(game) === me;
  const ask = mine ? game.ask[0] : null;
  const hero = game.heroes[me];
  const moving = ask?.t === 'avenge';
  const source = diceToShow(moving, ask, mine, game);
  const chosen = source.filter((d) => local[markKey(d)]);
  const ready = mine && game.phase === 'place' && !ask && !game.used;
  const power = ready && local.power;
  const { cave } = game.lands;
  const numbers = new Set(chosen.map((d) => d.value)).size;
  const allowed = hero === 'warrior' && !game.used ? 2 : 1;
  return {
    mine, ask, hero, moving, source, chosen, ready, power,
    frost: ready && hero === 'frostrunner' ? (cave.row ?? cave.cells).find((d) => d && d.id === local.frost) : null,
    clear: Object.fromEntries([...source.map((d) => [markKey(d), null]), ['spots', null], ['power', null], ['frost', null]]),
    spots: local.spots ?? [],
    two: numbers > 1,
    fine: chosen.length > 0 && !power && (moving ? chosen.length === 1 : numbers <= allowed),
  };
}

// All that the parts of the screen need to know.
function seatOf(view, local) {
  const { me, players, game } = view;
  const picks = picksOf(view, local);
  const { moving, chosen, frost, clear } = picks;
  const face = faceOf(players);
  const frostFor = (land) => (frost && land !== 'cave' ? frost : null);
  // A field: with a die, or with the number that it needs.
  const field = (die, needs, extra = '') => html`<span class="ad-field ${extra}">${fieldContent(die, face, needs)}</span>`;
  return {
    me, players, game, local, ...picks, face, field,
    row: (dice, size, needs) => Array.from({ length: size }, (_, i) => field(dice[i], needs)),
    load: (land) => (frostFor(land) ? [...chosen, frost] : chosen),
    sendTo: (land, at = []) => json(moving ? { t: 'answer', die: chosen[0].id, to: land, spots: at }
      : { t: 'place', dice: chosen.map((d) => d.id), to: land, spots: at, ...(frostFor(land) && { frost: frost.id }) }),
    wide: (label, action, main = 'primary') => html`<button class="${main}" data-set="${json(clear)}" data-send="${json(action)}">${label}</button>`,
  };
}

// ---- Lands ----

// Do the picked dice fit on this field?
function opens({ game, fine }, land, list, i) {
  if (!fine || game.lands[land].cells[i]) return false;
  return land === 'cave' ? list.length === 1 && !whyNot(game, land, list, [i]) : list.every((d) => d.value === 1);
}

// A field that people tap, on the B-sides of desert and cave.
function spotButton(seat, land, i, needs) {
  const { game, load, spots, clear, sendTo, face } = seat;
  const list = load(land);
  const open = opens(seat, land, list, i);
  const picked = land === 'desert' && spots.includes(i);
  const next = picked ? spots.filter((s) => s !== i) : [...spots, i].slice(-Math.max(1, list.length));
  // The last field sends the dice.
  const now = open && (land === 'cave' || (!picked && next.length === list.length));
  return html`<button class="ad-field spot s${i} ${open ? 'target' : ''} ${picked ? 'picked' : ''} " ${open ? '' : 'disabled'} ${fieldAction(now, clear, sendTo, land, i, next)}
      aria-label="${LAND[land]}, field ${i + 1}">${fieldContent(game.lands[land].cells[i], face, needs)}</button>`;
}

// Colored lines show which fields belong together.
function linesHtml(size, spot, list, done = []) {
  const paths = list.map((cells, i) => pathLine(cells, spot, i, done)).join('');
  return raw(`<svg class="ad-lines" viewBox="${size}" aria-hidden="true">${paths}</svg>`);
}

// The fields, for each side of each land.
const BOARDS = {
  desertA: (at, { row, face }) => html`<div class="ad-row">${row(at.one, 3, 1)}</div><div class="ad-down">:down:</div><div class="ad-row two">${row(at.two, 3)}<span class="ad-end">${gem(2)}</span></div>
      ${at.eaten.length > 0 && eatenDice(at, face)}`,
  desertB: (at, seat) => html`<div class="ad-worm">${linesHtml('0 0 154 78', WORM, CHAINS, at.done)}${at.cells.map((_, i) => spotButton(seat, 'desert', i, 1))}</div>
      <div class="ad-chains" aria-label="Chains"><img src="${art('icon-chain')}" alt="" draggable="false">${CHAINS.map((chain, i) => chainSpan(at, i, chain))}${gem(2)}</div>`,
  fortressA: (at, { row }) => html`<div class="ad-gates">${[2, 3, 4].map((v) => gateHtml(at, v, row))}</div>`,
  fortressB: (at, { row }) => html`<div class="ad-gates">${[2, 3, 4].map((v) => towerGate(row, at, v))}</div>`,
  forestA(at, { row }) {
    if (at.stones >= THORNS.length) return html`<p class="ad-note">The path ends here.</p>`;
    return html`<div class="ad-path">${row(at.path, THORNS[at.stones], 6)}<img class="thorns" src="${art('icon-thorns')}" alt="" draggable="false">${gem(3)}</div>`;
  },
  forestB: (at, { field }) => html`<div class="ad-arch">${Array.from({ length: ARCH }, (_, i) => archCell(i, at, field))}</div>
      ${gateOf(at) > 0 && archNote(at)}`,
  caveA: (at, { field }) => html`<div class="ad-row six">${ONE_TO_6.map((v) => field(at.row.find((d) => d.value === v), v))}</div>
      <p class="ad-gifts"><span class="${at.row.length >= 4 ? 'on' : ''}">4 :dice:</span><span class="${at.row.length >= 5 ? 'on' : ''}">5 :taswords:</span><span>6 :paheart:</span></p>`,
  caveB: (at, seat) => html`<div class="ad-shrine">${linesHtml('0 0 112 98', SHRINE, LINES.map(([line]) => line))}${at.cells.map((_, i) => spotButton(seat, 'cave', i, 0))}</div>
      <p class="ad-gifts">${LINES.map(([line, gift], i) => lineSpan(at, line, i, gift))}</p>`,
};

const onFoe = (foe, face) => html`<span class="on-foe">${foe.dice.map((d) => face(d, 'tiny'))}</span>`;

function foeCard(foe, { ask, fine, moving, clear, chosen, face }) {
  const [name, land, rank] = FOES[foe.kind];
  const kill = ask?.t === 'kill';
  const hit = kill || (fine && !moving);
  const picture = art(`foe-${foe.kind}`);
  return html`<div class="ad-foe"><button class="${hit ? 'target' : ''}" ${hit ? '' : 'disabled'} ${hit && hitAction(clear, kill, foe, chosen)}
        aria-label="${name}, rank ${rank}"><img src="${picture}" alt="" draggable="false"><b class="rank">${rank}</b>${foe.dice.length > 0 && onFoe(foe, face)}</button>
      ${tip(name, FOE_HELP[land ?? foe.kind])}</div>`;
}

const damageMark = (i, limit, game, land) => html`<i class="${damageClass(i, limit, game, land)}">${i === game.damage[land] - 1 ? ':paskull:' : ''}</i>`;

// The buttons of a land: place dice here, or heal it.
function landButtons({ game, ask, fine, load, power, hero, chosen, clear, sendTo }, land) {
  const ok = fine && !isSpotty(game, land) && !whyNot(game, land, load(land));
  const heal = ask?.t === 'heal' || (power && hero === 'healer' && chosen.length === 1);
  const canHeal = heal && game.damage[land] > 0;
  return [
    ok && html`<button class="primary ad-here" data-set="${json(clear)}" data-send="${sendTo(land)}">Place here</button>`,
    canHeal && html`<button class="primary ad-here" data-set="${json(clear)}" data-send="${json(ask ? { t: 'answer', land } : { t: 'power', die: chosen[0].id, land })}">Heal here</button>`,
  ];
}

function landBox(land, seat) {
  const { game } = seat;
  const kind = land + game.sides[land];
  const limit = TRACK - game.lost[land];
  const foes = game.foes.filter((f) => FOES[f.kind][1] === land);
  const hot = game.news.some(([type, where]) => where === land && ['damage', 'lost', 'broken'].includes(type));
  const track = Array.from({ length: TRACK }, (_, i) => damageMark(i, limit, game, land));
  return html`<section class="ad-land ${land} ${kind} ${hot ? 'hot' : ''}" style="background-image:${raw('linear-gradient(#0006, #0009)')}, url(${art(sideArt(land, game))})">
      <header>${tip(LAND[land], HELP[kind])}<span class="ad-track" role="img" aria-label="Damage ${game.damage[land]} of ${limit}">${track}</span></header>
      <div class="ad-play"><div class="ad-board">${BOARDS[kind](game.lands[land], seat)}</div>
      ${landButtons(seat, land)}</div>
      ${foes.length > 0 && foeList(foes, (foe) => foeCard(foe, seat))}</section>`;
}

// ---- The vortexes ----

function vortexHtml(seat) {
  const { me, game, ask, ready, hero, fine, moving, clear, chosen, face } = seat;
  const counted = game.counter.reduce((n, d) => n + d.value, 0);
  const helps = ready && hero === 'protector';
  const can = (d) => ask?.t === 'free' || (helps && d.owner !== me && d.owner in game.pool);
  return html`<section class="ad-vortexes">
    <div class="ad-vortex" style="background-image:${raw('linear-gradient(#0007, #0007)')}, url(${art('vortex')})">${tip('Vortex', 'Lost dice. The counter vortex frees them.')}<div class="ad-dice">${
  game.vortex.map((d) => poolDie(can(d), ask, d, face))}${!game.vortex.length && html`<small>empty</small>`}</div></div>
    <div class="ad-vortex counter" style="background-image:${raw('linear-gradient(#0007, #0007)')}, url(${art('counter')})">${tip('Counter vortex', 'Dice with a sum of 10 free all dice from the vortex. Placing here ends your turn.')}<div class="ad-dice">${game.counter.map((d) => face(d))}<b>${counted} / 10</b></div>
      ${fine && !moving && stayButton(clear, chosen)}</div></section>`;
}

// ---- The own part at the bottom ----

const dieButton = (d, face, set, on) => html`<button class="die-button ${on ? 'chosen' : ''}" ${set ? putAction(set) : 'disabled'} aria-label="${dieName(d)}">${face(d)}</button>`;

// The first tap picks all dice with this number. Later taps change single dice.
function rolledDie({ game, local, chosen, power, moving, face }, d) {
  const key = markKey(d);
  if (chosen.length || power || moving) return dieButton(d, face, { [key]: local[key] ? null : true, spots: null }, local[key]);
  const same = game.rolled.filter((x) => x.value === d.value).map((x) => [markKey(x), true]);
  return dieButton(d, face, { ...Object.fromEntries(same), spots: null }, false);
}

// Dice that can be picked for an answer.
function pickRow({ face, local }, own) {
  return html`<div class="row center">${own.map((d) => dieButton(d, face, { [pickKey(d)]: local[pickKey(d)] ? null : true }, local[pickKey(d)]))}</div>`;
}

function pickedDice(seat) {
  const { ask, game, me, source, local } = seat;
  const marked = source.length ? [] : ask.dice ?? [];
  const own = ownDice(ask, game, me, marked, game.lands.desert);
  return { own, on: own.filter((d) => local[pickKey(d)]) };
}

const idsOf = (dice) => dice.map((d) => d.id);

// The questions to the active player.
const ASKS = {
  cave: ({ wide }) => html`<p class="center">The ice cave can help now. Take it, or wait for more?</p><div class="cta">${wide('Take it', { t: 'answer', take: true })}${wide('Wait for more', { t: 'answer', take: false }, 'quiet')}</div>`,
  pass: ({ ask, game, players, face }) => html`<p class="center">${ask.from === 'one' ? 'Which die moves on? The others come back.' : 'The desert keeps one die forever. Which one?'}</p>
        <div class="row center">${game.lands.desert[ask.from].map((d) => pathDie(d, players, face))}</div>`,
  chain(seat) {
    const { own, on } = pickedDice(seat);
    const { wide } = seat;
    return html`<p class="center">A chain is done. Pick the dice that come back. The others stay and help the next chain.</p>${pickRow(seat, own)}
        <div class="cta">${wide(on.length ? takeBackText(on) : 'Leave all', { t: 'answer', dice: idsOf(on) })}${on.length === 0 && wide('Take all back', { t: 'answer', dice: idsOf(own) }, 'quiet')}</div>`;
  },
  without: ({ ask, players, wide }) => html`<p class="center">There are not enough bonus dice. Who gets none?</p><div class="cta">${ask.players.map((id) => wide(nameOf(players, id), { t: 'answer', player: id }, 'quiet'))}</div>`,
  kill: () => html`<p class="center">Beat an enemy for free. Tap it.</p>`,
  heal: ({ ask }) => html`<p class="center">${ask.n >= TRACK ? 'Heal one land fully.' : healText(ask)}</p>`,
  free: () => html`<p class="center">Free one die. Tap it in the vortex.</p>`,
  steal(seat) {
    const { own, on } = pickedDice(seat);
    return html`<p class="center">Thief: take up to two of your dice and roll them again.</p>${pickRow(seat, own)}
        <div class="cta">${on.length <= 2 && seat.wide(on.length ? rollText(on) : 'No, thanks', { t: 'answer', dice: idsOf(on) })}</div>`;
  },
  avenge: ({ ask, chosen, clear, local, face, wide }) => html`<p class="center">${chosen.length ? 'Tap a land.' : 'Avenger: move the dice to the lands, one by one.'}</p><div class="row center">${ask.dice.map((d) =>
    dieButton(d, face, { ...clear, [markKey(d)]: local[markKey(d)] ? null : true }, local[markKey(d)]))}</div><div class="cta">${wide('Take the rest back', { t: 'answer' }, 'quiet')}</div>`,
};

// What to do while the power of the hero is on.
const POWER_HELP = {
  healer: ({ length }) => (length === 1 ? 'Tap the land that you heal.' : 'Pick the die that you put aside.'),
  summoner: (chosen) => (bonusDie(chosen) ? 'Turn it to:' : 'Pick a bonus die.'),
  sorcerer: ({ length }) => (length === 2 ? 'The first one goes into the vortex. Turn the second one to:' : 'Pick two dice. The left one goes into the vortex.'),
};
const bonusDie = (chosen) => chosen.length === 1 && chosen[0].owner === 'bonus' && chosen[0];

function helpText({ me, game, hero, ready, power, chosen, two, fine, spots }) {
  if (power) return !chosen.length && hero === 'healer' ? HEROES.healer[1] : POWER_HELP[hero]?.(chosen);
  const canFree = ready && hero === 'protector' && game.vortex.some((d) => d.owner !== me && d.owner in game.pool);
  if (canFree && !chosen.length) return 'Pick dice of one number. You can also free a die of another player from the vortex.';
  return placeHelp(chosen, two, fine, spots);
}

function canUsePower({ game, ready, hero }) {
  if (!ready || !['adventurer', 'healer', 'summoner', 'sorcerer'].includes(hero)) return false;
  return hero !== 'summoner' || game.rolled.some((d) => d.owner === 'bonus');
}

// The numbers to turn a die to, for two heroes.
function numbersRow({ hero, power, chosen, clear }) {
  const bonus = hero === 'summoner' && bonusDie(chosen);
  const both = hero === 'sorcerer' && chosen.length === 2;
  if (!power || (!bonus && !both)) return html``;
  const make = (value) => (bonus ? { t: 'power', die: bonus.id, value } : { t: 'power', die: chosen[0].id, other: chosen[1].id, value });
  return html`<div class="row center ad-numbers">${ONE_TO_6.map((v) => numberButton(clear, make, v))}</div>`;
}

function placeBar(seat) {
  const { game, hero, ready, chosen, frost, clear, power, wide, face } = seat;
  const { cave } = game.lands;
  const ice = ready && hero === 'frostrunner' && chosen.length > 0 ? (cave.row ?? cave.cells).filter(Boolean) : [];
  return html`<p class="ad-power"><img src="${art(powerArt(hero))}" alt="" draggable="false"><span>${helpText(seat)}</span>${canUsePower(seat) && powerButton(hero, wide, clear, power)}</p>
      <div class="row center">${game.rolled.map((d) => rolledDie(seat, d))}</div>
      ${numbersRow(seat)}
      ${ice.length > 0 && iceRow(ice, frost, face)}`;
}

function waitBar({ me, players, game, face }) {
  const turn = active(game);
  return html`<p class="center">${game.ask.length ? decidesText(players, turn) : playsText(players, turn)}</p>
      ${game.rolled.length > 0 && html`<div class="row center">${game.rolled.map((d) => face(d))}</div>`}
      ${game.pool[me].length > 0 && ownDiceNote(game, me, face)}`;
}

const overBar = ({ game }) => html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'The Lord of Shadows is beaten!' : 'The Lord of Shadows wins.'}</p>${!game.won && lostReason(game)}`;

function barHtml(seat) {
  const { me, game, mine, ask, wide, face } = seat;
  if (isOver(game)) return overBar(seat);
  if (!game.order.includes(me)) return html`<p class="center">You are watching.</p>`;
  if (!mine) return waitBar(seat);
  if (ask) return ASKS[ask.t](seat);
  if (game.phase === 'place') return placeBar(seat);
  if (game.phase === 'start' && game.pool[me].length) {
    return html`<p class="center">Your turn!</p><div class="row center">${game.pool[me].map((d) => face(d, 'blank'))}</div><div class="cta">${wide('Roll the dice', { t: 'roll' })}</div>`;
  }
  return html`<p class="center">${game.phase === 'start' ? 'You have no dice now.' : 'All your dice are placed.'}</p><div class="cta">${wide('Show the next enemy', { t: 'enemy' })}</div>`;
}

// ---- The top ----

function heroCard({ players, game }, id) {
  const now = id === active(game);
  const dice = now && game.rolled.length ? game.rolled : game.pool[id];
  const bars = dice.map((d) => dieBar((owner) => colorOfOwner(owner, players), d));
  return html`<div class="ad-hero ${now ? 'now' : ''}"><img src="${art(heroArt(game, id))}" alt="" draggable="false"><div>${who(players, id)}<small>${tip(HEROES[game.heroes[id]][0], HEROES[game.heroes[id]][1])}</small>
    <span class="ad-count" aria-label="Free dice: ${game.pool[id].length}">${bars}</span></div></div>`;
}

// What the last enemy did. Before the first enemy: what the players did.
function newsHtml({ game }) {
  if (!game.last) return game.news.length > 0 && html`<p class="news center">${game.news.map((n) => newsPart(n))}</p>`;
  const list = (game.news.length ? game.news : game.lastNews).slice(-7);
  return html`<section class="ad-news"><img src="${art(foeArt(game))}" alt="" draggable="false"><div aria-live="polite">${list.map((n) => newsLine(n))}</div></section>`;
}

const stoneMark = (i, count) => html`<i class="${i < count ? 'on' : ''}">${i < count && gem(i)}</i>`;

function goalHtml({ goal, stones }) {
  const [, name] = GOALS.find(([n]) => n === goal) ?? GOALS[0];
  const picture = art(`goal-${goal}`);
  const marks = Array.from({ length: goal }, (_, i) => stoneMark(i, stones.length));
  return html`<section class="ad-goal"><img src="${picture}" alt="" draggable="false"><div><b>${name}</b><span class="ad-stones" role="img" aria-label="Power stones: ${stones.length} of ${goal}">${marks}</span></div></section>`;
}

function render(view, local) {
  const seat = seatOf(view, local);
  const { game, mine } = seat;
  const wild = game.foes.filter((f) => !FOES[f.kind][1]);
  return html`<div class="felt wide-felt ad-table">
    <div class="stats">${stat('Round', game.round)}${stat('Enemy cards', game.deck.length ?? game.deck)}
      ${!isOver(game) && steps(['Place dice', 'Enemy'], game.phase === 'enemy' ? 1 : 0)}</div>
    ${goalHtml(game)}
    ${newsHtml(seat)}
    <div class="ad-lands">${LANDS.map((land) => landBox(land, seat))}</div>
    ${wild.length > 0 && html`<div class="ad-foes wild">${wild.map((foe) => foeCard(foe, seat))}</div>`}
    ${vortexHtml(seat)}
    <div class="ad-heroes">${game.order.map((id) => heroCard(seat, id))}</div>
    <div class="sheet dock own ${mine ? 'my-turn' : ''}">${barHtml(seat)}</div>
  </div>`;
}

export { extras } from './extras.js';

function dieStamp(d) {
  return `${d.id}:${d.value}`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}${g.phase}${g.rolled.map((d) => dieStamp(d))}${g.ask.length}${g.ask[0]?.t}${g.ask[0]?.dice?.length}` });
