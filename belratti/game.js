import { dots, html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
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
export const tag = (game, id) => (game.phase === 'over' ? '' : { director: 'Museum', painter: 'Painter' }[game.roles[id]] ?? '');

export const story = (game) => game.phase === 'show' && { id: game.round, count: game.count, good: game.result.good, fakes: game.result.fakes };
export const tell = ({ id, count, good, fakes }) => html`<small>${`Round ${id}`}</small> <b class="${good === count ? 'good' : ''}">${good} of ${count} pictures are right.</b> ${fakes ? `Belratti sneaked in ${fakes}.` : 'No fakes!'}`;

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

const praise = (n) => (n > 30 ? 'A painting for the gods!' : n >= 25 ? 'A hit by every rule of art.' : n >= 20 ? 'Great art comes with practice.'
  : n >= 15 ? 'That could be called a painting.' : n >= 10 ? 'Is this art, or can it go?' : 'Pointless art.');

function render({ me, players, game }, local) {
  const { phase, hand, count } = game;
  const role = game.roles[me];
  const total = Object.values(game.placed).reduce((a, b) => a + b, 0);
  const asker = game.master ? 'painter' : 'director';
  const active = role === { ask: asker, judge: 'director', paint: 'painter' }[phase];
  const can = (name) => JOKERS[name].for === role && JOKERS[name].phase === phase && !game.used.includes(name);
  const playing = local.joker && can(local.joker) ? local.joker : null;
  const send = (action, label, look = '', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;

  const themes = html`<div class="be-themes">${game.themes.map((card, i) => html`<div class="be-theme t${i}"><b>${i ? 'Theme B' : 'Theme A'}</b>${painting(card)}</div>`)}</div>`;

  const jokers = html`<p class="hint center">Jokers. Each one works once.</p><div class="be-jokers">${Object.entries(JOKERS).map(([name, j]) => html`<button class="be-joker ${game.used.includes(name) ? 'used' : ''} ${playing === name ? 'chosen' : ''}" ${can(name) ? '' : 'disabled'}
    data-set="${json({ joker: name })}" aria-label="${j.name}"><img class="be-joker-art" src="${raw(`./belratti/art/joker-${name}.webp`)}" alt="" draggable="false"><em>${j.name}</em><small>${j.number}</small></button>`)}</div>`;
  const jokerBox = playing && html`<div class="be-play"><p class="center"><b>${JOKERS[playing].icon} ${JOKERS[playing].name}:</b> ${JOKERS[playing].text}</p>
    <div class="cta">${playing === 'themes' ? [[[0], 'Only A'], [[1], 'Only B'], [[0, 1], 'Both']].map(([which, label]) => send({ t: 'joker', name: 'themes', which }, label))
    : playing === 'count' ? [[-1, `Only ${count - 1}`], [1, `${count + 1} pictures`]].map(([by, label]) => send({ t: 'joker', name: 'count', by }, label))
    : playing === 'query' ? html`<p class="hint">Tap a picture.</p>` : send({ t: 'joker', name: playing }, 'Use this joker')}</div></div>`;

  let task = '';
  let table = '';
  if (phase === 'over') {
    task = html`<div class="sheet center"><p class="result ${game.team >= game.goal ? 'good' : 'bad'}">${game.team >= game.goal ? 'You beat Belratti!' : 'Belratti wins.'}</p>${!game.master && html`<p>${game.team} pictures. “${praise(game.team)}”</p>`}</div>`;
  } else if (phase === 'ask') {
    task = role === asker ? html`<p class="center"><b>${game.master ? 'How many pictures do you give?' : 'How many pictures do you want?'}</b><br><span class="hint">Talk about the number only, not about the themes.</span></p>
      <div class="cta be-numbers">${Array.from({ length: ASK[1] - ASK[0] + 1 }, (_, i) => send({ t: 'ask', count: ASK[0] + i }, ASK[0] + i, 'primary', game.master && !game.tokens.includes(ASK[0] + i)))}</div>`
      : html`<p class="center">${game.master ? 'The painters pick a number.' : 'The museum directors think about a number.'}</p>`;
  } else if (phase === 'paint') {
    const swapping = game.swapping.includes(me);
    const picked = hand?.includes(local.card) ? local.card : null;
    const drop = hand?.filter((c) => local[`x${c}`]) ?? [];
    if (role !== 'painter') task = html`<p class="center">The painters look for <b>${count}</b> pictures. ${total} of ${count} are ready.</p>`;
    else if (swapping) {
      task = html`<p class="center"><b>Tap all cards that you want to swap.</b></p><div class="cta">${send({ t: 'swap', cards: drop }, drop.length ? `Swap ${drop.length} cards` : 'Keep all', 'primary')}</div>`;
    } else if (game.swapping.length) task = html`<p class="center">The other painters swap cards.</p>`;
    else {
      task = html`<p class="center"><b>The museum wants ${count} pictures.</b> ${total} of ${count} are ready.</p>
        ${picked !== null ? html`<div class="cta">${[0, 1].map((theme) => send({ t: 'place', card: picked, theme }, `To theme ${'AB'[theme]}`, `be-to t${theme}`, total >= count))}</div>`
      : total < count ? html`<p class="hint center">Tap a picture that fits. You may say how well it fits, but not what it shows.</p>` : ''}
        ${game.mine.length > 0 && html`<p class="hint center">Your pictures. Tap one to take it back.</p><div class="be-mine">${game.mine.map((p) => html`<button class="be-card t${p.theme}" data-send="${json({ t: 'back', card: p.card })}">${painting(p.card)}<small>${'AB'[p.theme]}</small></button>`)}</div>`}
        ${total === count && html`<div class="cta">${send({ t: 'give' }, 'Give them to the museum', 'primary')}</div>`}`;
    }
    if (role === 'painter' && !(game.swapping.length && !swapping)) {
      table = html`<div class="be-hand">${hand.map((card) => html`<button class="be-card ${card === picked || (swapping && local[`x${card}`]) ? 'chosen' : ''}" data-set="${json(swapping ? { [`x${card}`]: true } : { card })}">${painting(card)}</button>`)}</div>`;
    }
  } else {
    const show = phase === 'show';
    const judge = role === 'director' && !show;
    const taken = game.choice.filter((c) => c !== null).length;
    table = html`<div class="be-table">${game.table.map((p, i) => {
      const to = game.choice[i];
      const ok = show && to !== null && to === p.theme;
      const mark = show ? (p.by === null ? 'Fake' : html`${nameOf(players, p.by)}: ${'AB'[p.theme]}`) : p.answer === true ? 'Real!' : p.answer === false ? 'Fake!' : p.mine !== undefined ? `Yours: ${'AB'[p.mine]}` : '';
      return html`<div class="be-picture ${to === null ? 'out' : `t${to}`} ${show ? (ok ? 'ok' : to !== null ? 'wrong' : '') : ''}">
        ${playing === 'query' && p.answer === undefined ? html`<button class="be-card target" data-send="${json({ t: 'joker', name: 'query', i })}">${painting(p.card)}</button>` : html`<div class="be-card">${painting(p.card)}</div>`}
        ${mark && html`<small>${mark}</small>`}
        <div class="be-choose">${[[0, 'A'], [1, 'B'], [null, ':cross:']].map(([value, label]) => html`<button class="${to === value ? 'on' : ''} t${value}" ${judge ? '' : 'disabled'} aria-pressed="${to === value}"
          aria-label="${value === null ? 'Fake' : `Theme ${label}`}" data-send="${json({ t: 'assign', i, to: value })}">${label}</button>`)}</div></div>`;
    })}</div>`;
    if (show) {
      const { good, fakes, back } = game.result;
      task = html`<p class="center"><b class="${good === count ? 'good' : ''}">${good} of ${count} pictures are right.</b> ${fakes ? `Belratti sneaked in ${fakes}.` : 'No fakes!'}</p>
        ${back.map((name) => html`<p class="center good">A joker comes back: ${JOKERS[name].icon} ${JOKERS[name].name}</p>`)}
        ${role && html`<div class="cta">${send({ t: 'next' }, game.belratti >= game.limit || (game.master && game.team >= game.goal) ? 'See the result' : 'Next round', 'primary')}</div>`}`;
    } else if (judge) {
      task = html`<p class="center"><b>Which ${count} pictures are real?</b> And to which theme? Talk about it.</p>
        <div class="cta">${send({ t: 'decide' }, taken === count ? 'Hang them up' : `${taken} of ${count} pictures`, 'primary', taken !== count)}</div>`;
    } else task = html`<p class="center">${role === 'painter' ? 'The directors decide. Keep a straight face!' : 'The directors decide.'}</p>`;
  }

  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', game.round)}${stat('Points', `${game.team} of ${game.goal}`)}${dots('Belratti', Math.min(game.belratti, game.limit), game.limit, '#e5484d')}
      ${phase !== 'over' && steps(['Number', 'Paint', 'Real or fake?', 'Result'], ['ask', 'paint', 'judge', 'show'].indexOf(phase))}</div>
    <div class="own side-bar ${phase === 'judge' && role === 'director' ? 'judging' : ''}">${phase !== 'over' && html`${themes}<div class="sheet ${active ? 'my-turn' : ''}">${task}${jokerBox}</div>${jokers}`}${phase === 'over' && task}</div>
    ${table}
    <div class="row center">${game.players.map((id) => html`<span class="stat">${who(players, id)} ${game.roles[id] === 'painter' ? ':palette: Painter' : ':bank: Museum'}${phase === 'paint' && game.placed[id] ? ` ${game.placed[id]}` : ''}</span>`)}</div>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.used}${json(g.placed)}` });
