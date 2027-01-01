import { dots, html, json, mountScreen, nameOf, playerRow, raw, stat, steps } from '../shared/screen.js';
import { PAINTINGS, painting } from './paintings.js';
import { ASK, JOKERS, newGame } from './rules.js';

export { act, removePlayer, viewFor } from './rules.js';
// The limit can change while the game runs.
function changeLimit(game, value) {
  if (game.master || value <= game.belratti) return false;
  game.limit = Number(value);
  return true;
}
export const options = [
  { name: 'mode', label: 'Game', choices: [['normal', 'Normal'], ['master', 'Masterpieces, 5 rounds, hard']] },
  { name: 'fakes', label: 'Fakes each round', choices: [[4, '4'], [3, '3, easier'], [5, '5, harder']] },
  { name: 'limit', live: changeLimit, label: 'The game ends after', choices: [[6, '6 fakes in the museum'], [4, '4 fakes, short'], [8, '8 fakes, easier']] }];
export const create = ({ options: { limit, mode, fakes }, players }) => newGame({ players, pictures: PAINTINGS, master: mode === 'master', fakes: Number(fakes ?? 4), limit: Number(limit ?? 6) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);

// Who acts now?
function activeRole({ phase, master }) {
  if (phase === 'ask') return master ? 'painter' : 'director';
  return { paint: 'painter', judge: 'director' }[phase];
}

export const tag = (game, id) => (game.phase === 'over' ? '' : { director: 'Museum', painter: 'Painter' }[game.roles[id]] ?? '');

export const story = (game) => game.phase === 'show' && { id: game.round, count: game.count, good: game.result.good, fakes: game.result.fakes };

function roundName(id) {
  return `Round ${id}`;
}

function fakesText(fakes) {
  return `Belratti sneaked in ${fakes}.`;
}

export const tell = ({ id, count, good, fakes }) => html`<small>${roundName(id)}</small> <b class="${good === count ? 'good' : ''}">${good} of ${count} pictures are right.</b> ${fakes ? fakesText(fakes) : 'No fakes!'}`;

export { extras } from './extras.js';
export const risky = ['give', 'decide']; // moves that cannot be changed later
export const waits = (game, id) => (['ask', 'judge'].includes(game.phase) && game.roles[id] === 'director') || (game.phase === 'paint' && game.roles[id] === 'painter');

export const rules = `
  <p>Together you fill a museum. But the forger Belratti sneaks in his fakes. Find them!</p>
  <ol>
    <li><b>Museum directors</b> see two themes. They ask for 3 to 7 pictures. They do not talk about the themes.</li>
    <li><b>Painters</b> pick pictures from their hands that fit a theme. They may say “I have one that fits perfectly”, but not what is on it.</li>
    <li>Fakes from the deck are mixed in, normally four.</li>
    <li>The directors talk openly. They put the real pictures to the right theme and leave out the fakes. The painters give no hints.</li>
  </ol>
  <p>Each picture at the right theme gives 1 point. Each fake in the museum goes to Belratti. After each round the roles move on.</p>
  <p>When Belratti has 6 pictures, the game ends. With 15 points you win.</p>
  <p><b>Jokers</b> work once. Each has a number. Get all pictures of a round right, and the used joker with this number comes back.</p>
  <p><b>Masterpieces:</b> a harder game with at most five rounds. The painters pick the number, each number only once. The fakes come from their own hands. A round is won if all real pictures are found. The theme does not matter. Three won rounds win the game, three lost rounds lose it. Jokers start used. A lost round brings the joker with its number.</p>
  <p>The pictures are our own.</p>`;

function praiseFor(n) {
  if (n > 30) return 'A painting for the gods!';
  if (n >= 25) return 'A hit by every rule of art.';
  if (n >= 20) return 'Great art comes with practice.';
  if (n >= 15) return 'That could be called a painting.';
  if (n >= 10) return 'Is this art, or can it go?';
  return 'Pointless art.';
}

const praise = (n) => praiseFor(n);

function jokerPanel(playing, send, count) {
  if (playing === 'themes') return [[[0], 'Only A'], [[1], 'Only B'], [[0, 1], 'Both']].map(([which, label]) => send({ t: 'joker', name: 'themes', which }, label));
  if (playing === 'count') return [[-1, `Only ${count - 1}`], [1, `${count + 1} pictures`]].map(([by, label]) => send({ t: 'joker', name: 'count', by }, label));
  if (playing === 'query') return html`<p class="hint">Tap a picture.</p>`;
  return send({ t: 'joker', name: playing }, 'Use this joker');
}

function askPanel(role, asker, game, send) {
  if (role === asker) return html`<p class="center"><b>${game.master ? 'How many pictures do you give?' : 'How many pictures do you want?'}</b><br><span class="hint">Talk about the number only, not about the themes.</span></p>
      <div class="cta be-numbers">${Array.from({ length: ASK[1] - ASK[0] + 1 }, (_, i) => send({ t: 'ask', count: ASK[0] + i }, ASK[0] + i, 'primary', game.master && !game.tokens.includes(ASK[0] + i)))}</div>`;
  return html`<p class="center">${game.master ? 'The painters pick a number.' : 'The museum directors think about a number.'}</p>`;
}

function themeText(theme) {
  return `To theme ${'AB'[theme]}`;
}

function themeClass(theme) {
  return `be-to t${theme}`;
}

function placePanel(picked, send, total, count) {
  if (picked !== null) return html`<div class="cta">${[0, 1].map((theme) => send({ t: 'place', card: picked, theme }, themeText(theme), themeClass(theme), total >= count))}</div>`;
  if (total < count) return html`<p class="hint center">Tap a picture that fits. You may say how well it fits, but not what it shows.</p>`;
  return null;
}

function answerMark(show, p, players) {
  if (show) {
    if (p.by === null) return html`Fake`;
    return html`${nameOf(players, p.by)}: ${'AB'[p.theme]}`;
  }
  if (p.answer === true) return html`Real!`;
  if (p.answer === false) return html`Fake!`;
  if (p.mine !== undefined) return html`Yours: ${'AB'[p.mine]}`;
  return null;
}

function answerClass(show, ok, to) {
  if (show) {
    if (ok) return 'ok';
    if (to !== null) return 'wrong';
    return '';
  }
  return '';
}

function themeLabel(label) {
  return `Theme ${label}`;
}

function cardKey(card) {
  return `x${card}`;
}

function jokerArt(name) {
  return `./belratti/art/joker-${name}.webp`;
}

function themeHtml(i, card) {
  return html`<div class="be-theme t${i}"><b>${i ? 'Theme B' : 'Theme A'}</b>${painting(card)}</div>`;
}

function jokerButton(game, name, playing, can, j) {
  return html`<button class="be-joker ${game.used.includes(name) ? 'used' : ''} ${playing === name ? 'chosen' : ''}" ${can(name) ? '' : 'disabled'}
    data-set="${json({ joker: name })}" aria-label="${j.name}"><img class="be-joker-art" src="${raw(jokerArt(name))}" alt="" draggable="false"><em>${j.name}</em><small>${j.number}</small></button>`;
}

function teamResult(game) {
  return html`<p>${game.team} pictures. “${praise(game.team)}”</p>`;
}

function swapText(drop) {
  return `Swap ${drop.length} cards`;
}

function ownCard(p) {
  return html`<button class="be-card t${p.theme}" data-send="${json({ t: 'back', card: p.card })}">${painting(p.card)}<small>${'AB'[p.theme]}</small></button>`;
}

function giveButton(send) {
  return html`<div class="cta">${send({ t: 'give' }, 'Give them to the museum', 'primary')}</div>`;
}

function handCard(card, picked, swapping, local) {
  return html`<button class="be-card ${card === picked || (swapping && local[cardKey(card)]) ? 'chosen' : ''}" data-set="${json(swapping ? { [cardKey(card)]: true } : { card })}">${painting(card)}</button>`;
}

function toClass(to) {
  return `t${to}`;
}

function answerButton(to, value, judge, label, i) {
  return html`<button class="${to === value ? 'on' : ''} t${value}" ${judge ? '' : 'disabled'} aria-pressed="${to === value}"
          aria-label="${value === null ? 'Fake' : themeLabel(label)}" data-send="${json({ t: 'assign', i, to: value })}">${label}</button>`;
}

function fakesNews(fakes) {
  return `Belratti sneaked in ${fakes}.`;
}

function nextButton(send, game) {
  return html`<div class="cta">${send({ t: 'next' }, game.belratti >= game.limit || (game.master && game.team >= game.goal) ? 'See the result' : 'Next round', 'primary')}</div>`;
}

function takenText(taken, count) {
  return `${taken} of ${count} pictures`;
}

function placedCount(game, id) {
  return ` ${game.placed[id]}`;
}

const send = (action, label, look = '', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;

// What this player sees and can do now.
function seatOf({ me, players, game }, local) {
  const { phase } = game;
  const role = game.roles[me];
  const asker = game.master ? 'painter' : 'director';
  const can = (name) => JOKERS[name].for === role && JOKERS[name].phase === phase && !game.used.includes(name);
  return {
    me, players, game, local, phase, role, asker, can,
    active: role === { ask: asker, judge: 'director', paint: 'painter' }[phase],
    playing: local.joker && can(local.joker) ? local.joker : null,
  };
}

function jokersHtml({ game, playing, can }) {
  return html`<p class="hint center">Jokers. Each one works once.</p><div class="be-jokers">${Object.entries(JOKERS).map(([name, j]) => jokerButton(game, name, playing, can, j))}</div>`;
}

function jokerBox({ game, playing }) {
  return html`<div class="be-play"><p class="center"><b>${JOKERS[playing].icon} ${JOKERS[playing].name}:</b> ${JOKERS[playing].text}</p>
    <div class="cta">${jokerPanel(playing, send, game.count)}</div></div>`;
}

function overTask({ game }) {
  const won = game.team >= game.goal;
  return html`<div class="sheet center"><p class="result ${won ? 'good' : 'bad'}">${won ? 'You beat Belratti!' : 'Belratti wins.'}</p>${!game.master && teamResult(game)}</div>`;
}

const pickedCard = ({ game, local }) => (game.hand?.includes(local.card) ? local.card : null);

function paintTask(seat) {
  const { me, game, local, role } = seat;
  const { count } = game;
  const total = Object.values(game.placed).reduce((a, b) => a + b, 0);
  if (role !== 'painter') return html`<p class="center">The painters look for <b>${count}</b> pictures. ${total} of ${count} are ready.</p>`;
  if (game.swapping.includes(me)) {
    const drop = game.hand.filter((c) => local[`x${c}`]);
    return html`<p class="center"><b>Tap all cards that you want to swap.</b></p><div class="cta">${send({ t: 'swap', cards: drop }, drop.length ? swapText(drop) : 'Keep all', 'primary')}</div>`;
  }
  if (game.swapping.length) return html`<p class="center">The other painters swap cards.</p>`;
  return html`<p class="center"><b>The museum wants ${count} pictures.</b> ${total} of ${count} are ready.</p>
        ${placePanel(pickedCard(seat), send, total, count)}
        ${game.mine.length > 0 && html`<p class="hint center">Your pictures. Tap one to take it back.</p><div class="be-mine">${game.mine.map((p) => ownCard(p))}</div>`}
        ${total === count && giveButton(send)}`;
}

function paintTable(seat) {
  const { me, game, local, role } = seat;
  const swapping = game.swapping.includes(me);
  if (role !== 'painter' || (game.swapping.length && !swapping)) return html``;
  return html`<div class="be-hand">${game.hand.map((card) => handCard(card, pickedCard(seat), swapping, local))}</div>`;
}

function showTask({ game, role }) {
  const { good, fakes, back } = game.result;
  return html`<p class="center"><b class="${good === game.count ? 'good' : ''}">${good} of ${game.count} pictures are right.</b> ${fakes ? fakesNews(fakes) : 'No fakes!'}</p>
        ${back.map((name) => html`<p class="center good">A joker comes back: ${JOKERS[name].icon} ${JOKERS[name].name}</p>`)}
        ${role && nextButton(send, game)}`;
}

function judgeTask({ game, role }) {
  if (role !== 'director') return html`<p class="center">${role === 'painter' ? 'The directors decide. Keep a straight face!' : 'The directors decide.'}</p>`;
  const taken = game.choice.filter((c) => c !== null).length;
  return html`<p class="center"><b>Which ${game.count} pictures are real?</b> And to which theme? Talk about it.</p>
        <div class="cta">${send({ t: 'decide' }, taken === game.count ? 'Hang them up' : takenText(taken, game.count), 'primary', taken !== game.count)}</div>`;
}

// One picture on the table of the museum.
function pictureHtml({ game, players, phase, role, playing }, p, i) {
  const show = phase === 'show';
  const to = game.choice[i];
  const ok = show && to !== null && to === p.theme;
  const mark = answerMark(show, p, players);
  const asked = playing === 'query' && p.answer === undefined;
  return html`<div class="be-picture ${to === null ? 'out' : toClass(to)} ${answerClass(show, ok, to)}">
        ${asked ? html`<button class="be-card target" data-send="${json({ t: 'joker', name: 'query', i })}">${painting(p.card)}</button>` : html`<div class="be-card">${painting(p.card)}</div>`}
        ${mark && html`<small>${mark}</small>`}
        <div class="be-choose">${[[0, 'A'], [1, 'B'], [null, ':cross:']].map(([value, label]) => answerButton(to, value, role === 'director' && !show, label, i))}</div></div>`;
}

const museumTable = (seat) => html`<div class="be-table">${seat.game.table.map((p, i) => pictureHtml(seat, p, i))}</div>`;

// For each part of a round: what to do, and what lies on the table.
const PARTS = {
  over: { task: overTask },
  ask: { task: ({ role, asker, game }) => askPanel(role, asker, game, send) },
  paint: { task: paintTask, table: paintTable },
  judge: { task: judgeTask, table: museumTable },
  show: { task: showTask, table: museumTable },
};

function playerNote({ game, phase }, id) {
  return html`${game.roles[id] === 'painter' ? ':palette: Painter' : ':bank: Museum'}${phase === 'paint' && game.placed[id] ? placedCount(game, id) : ''}`;
}

function ownPart(seat) {
  const { game, phase, role, active, playing } = seat;
  const task = PARTS[phase].task(seat);
  const themes = html`<div class="be-themes">${game.themes.map((card, i) => themeHtml(i, card))}</div>`;
  const all = html`${themes}<div class="sheet ${active ? 'my-turn' : ''}">${task}${playing && jokerBox(seat)}</div>${jokersHtml(seat)}`;
  return html`<div class="own side-bar ${phase === 'judge' && role === 'director' ? 'judging' : ''}">${phase === 'over' ? task : all}</div>`;
}

function render(view, local) {
  const seat = seatOf(view, local);
  const { players, game, phase } = seat;
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', game.round)}${stat('Points', `${game.team} of ${game.goal}`)}${dots('Belratti', Math.min(game.belratti, game.limit), game.limit, '#e5484d')}
      ${phase !== 'over' && steps(['Number', 'Paint', 'Real or fake?', 'Result'], ['ask', 'paint', 'judge', 'show'].indexOf(phase))}</div>
    ${ownPart(seat)}
    ${PARTS[phase].table?.(seat)}
    ${playerRow(players, game.players, { active: (id) => game.roles[id] === activeRole(game), note: (id) => playerNote(seat, id) })}
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.used}${json(g.placed)}` });
