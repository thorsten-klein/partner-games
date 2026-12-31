import { dots, html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { MISSIONS, act, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'mission', label: 'Mission', choices: MISSIONS.map((_, i) => [i + 1, `${i + 1}`]) },
  { name: 'pace', label: 'Lives', choices: [['relaxed', 'Relaxed'], ['normal', 'Normal']] },
];
export const create = ({ options: { mission, pace }, players }) =>
  newGame({ players, mission: Number(mission), relaxed: pace === 'relaxed' });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (game.phase === 'play' && game.turn === id ? 'Turn' : '');
export const nextOptions = (game, before) =>
  ({ ...before, mission: Math.min(MISSIONS.length, game.mission + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.mission < MISSIONS.length ? 'Next mission' : 'Try again');

export const rules = `
  <p>Cut all wires of the bomb, but never a red one. You see only your own wires. All stands are sorted from low to high.</p>
  <ol>
    <li>At the start each player shows the value of one own blue wire per stand.</li>
    <li>On your turn, pick a value that you have. Then point at a wire of another player that should have the same value.</li>
    <li>Right? Both wires are cut. Wrong? The team loses a life, and the real value is shown.</li>
    <li>You have <b>all</b> wires that are left of a value? Then cut them alone.</li>
  </ol>
  <p><b>Blue</b> wires: 1 to 12, four of each. <b>Yellow</b> wires all count as “yellow”. The list at the top shows where yellow and red wires may sit: 4.1 is just after the 4s.</p>
  <p><b>Red</b> wires: point at one and the bomb explodes. If you have only red wires left, show them.</p>
  <p><b>Double detector:</b> once per mission you can point at two wires of one stand. One of them must be right.</p>
  <p>The missions are our own. Equipment cards are not included.</p>`;

const text = (value) => (value === 'yellow' ? 'yellow' : value);

function newsLine(n, players, me) {
  if (!n) return '';
  const by = n.by === me ? 'You' : nameOf(players, n.by);
  const to = n.to === me ? 'you' : nameOf(players, n.to);
  const line = {
    hit: `${by} cut ${text(n.value)} with ${to}.`,
    miss: `${by} said ${text(n.value)} to ${to}. Wrong, it is ${text(n.real)}.`,
    red: `${by} touched a red wire of ${to}.`,
    solo: `${by} cut ${n.count} × ${text(n.value)} alone.`,
    reds: `${by} showed the last red wires.`,
  }[n.type];
  return html`<p class="news center ${n.type === 'miss' || n.type === 'red' ? 'bad' : 'good'}">${line}</p>`;
}

function render({ me, players, game }, local) {
  const { phase, turn, stands, cut } = game;
  const mine = phase === 'play' && turn === me;
  const own = stands.filter((s) => s.owner === me).flatMap((s) => s.wires).filter((w) => !w.cut);
  const chosen = Object.keys(local).filter((k) => k.startsWith('w')).map((k) => Number(k.slice(1)));
  const { value } = local;
  const total = (v) => (v === 'yellow' ? game.markers.yellow.count : 4);
  const alone = value !== undefined
    && own.filter((w) => w.value === value).length === total(value) - (cut[value] ?? 0);
  const onlyRed = own.length > 0 && own.every((w) => w.kind === 'red');

  const wire = (w, stand) => {
    const isMine = stand.owner === me;
    const kind = w.kind ?? 'closed';
    const classes = ['wire', kind];
    if (w.cut) classes.push('cut');
    let shown = '';
    if (w.kind) shown = w.kind === 'blue' ? w.value : w.kind === 'yellow' ? 'Y' : 'R';
    let act_ = '';
    if (!w.cut && phase === 'info' && isMine && w.kind === 'blue') act_ = html`data-send="${json({ t: 'info', wire: w.id })}"`;
    else if (!w.cut && mine && isMine && w.kind !== 'red') act_ = html`data-set="${json({ value: w.value })}"`;
    else if (!w.cut && mine && !isMine) act_ = html`data-set="${json({ [`w${w.id}`]: 1 })}"`;
    if (isMine && !w.cut && w.value === value) classes.push('picked');
    if (chosen.includes(w.id)) classes.push('picked');
    if (game.news?.wires?.includes(w.id)) classes.push('fresh');
    const name = w.cut ? `cut ${text(w.value)}` : w.kind ? `your ${text(w.value)}` : w.info ? `known ${text(w.info)}` : 'closed wire';
    return html`<button class="${classes.join(' ')}" ${act_ || 'disabled'} aria-label="${name}"><span>${shown}</span>${
      w.info && !w.cut && html`<b class="info ${w.info === 'yellow' ? 'y' : ''}">${w.info === 'yellow' ? 'Y' : w.info}</b>`}</button>`;
  };

  const standOf = (stand) => html`<div class="stand">${stand.wires.map((w) => wire(w, stand))}</div>`;
  const seat = (id) => html`<div class="seat ${turn === id && phase === 'play' ? 'turn' : ''}">
    <header>${id === me ? 'Your wires' : who(players, id)}
      <small>${game.detector.includes(id) && phase === 'play' ? 'Detector ready' : ''}</small></header>
    ${stands.filter((s) => s.owner === id).map(standOf)}</div>`;

  let action = '';
  if (phase === 'over') {
    action = html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'The bomb is safe. Well done!' : 'Boom! The bomb went off.'}</p>`;
  } else if (phase === 'info') {
    const missing = stands.filter((s) => !s.wires.some((w) => w.info));
    const need = missing.some((s) => s.owner === me);
    action = html`<div class="sheet center"><p><b>${need ? 'Tap one of your blue wires to show its value.' : 'Waiting for the others to show a wire.'}</b></p>
      ${need && stands.filter((s) => s.owner === me).length > 1 && html`<p class="hint">One on each of your two stands.</p>`}</div>`;
  } else if (mine) {
    const ready = value !== undefined && chosen.length > 0;
    const many = chosen.length > 2 || (chosen.length === 2 && !game.detector.includes(me));
    action = html`<div class="sheet center">
      ${onlyRed ? html`<p>Only red wires are left.</p><div class="cta"><button class="primary" data-send="${json({ t: 'reds' })}">Show them</button></div>`
    : html`<p>${value === undefined ? 'Your turn. Tap one of your wires.' : many ? 'Too many wires. Tap one again to clear it.'
      : chosen.length === 2 ? 'Double detector: one of the two must fit.' : `Where is another ${text(value)}? Tap a wire.`}</p>
        <div class="cta">
          ${alone && !chosen.length && html`<button class="primary" data-send="${json({ t: 'solo', value })}">Cut all ${text(value)} alone</button>`}
          ${ready && html`<button class="primary" ${many ? 'disabled' : ''} data-send="${json({ t: 'cut', value, wires: chosen })}">Cut ${text(value)}</button>`}
        </div>`}</div>`;
  } else action = html`<p class="center">${nameOf(players, turn)} is thinking. ${game.players.includes(me) ? 'Do not say what you have.' : ''}</p>`;

  const marker = (kind) => {
    const { sizes, count } = game.markers[kind];
    return sizes.length > 0 && html`<span class="stat marker ${kind}">${kind === 'red' ? 'Red' : 'Yellow'} <b>${sizes.join(', ')}</b>${sizes.length > count ? ` (${count} of them)` : ''}</span>`;
  };
  return html`<div class="felt">
    <div class="stats">${stat('Mission', game.mission)}${dots('Lives', game.lives, game.maxLives, '#e5484d')}${marker('yellow')}${marker('red')}</div>
    <div class="tally" aria-label="Cut wires">${Array.from({ length: game.blue }, (_, i) => i + 1).map((n) => html`
      <span class="${cut[n] === 4 ? 'all' : ''}" aria-label="${n}: ${cut[n] ?? 0} of 4 cut"><b>${n}</b><i style="--part:${(cut[n] ?? 0) / 4}"></i></span>`)}</div>
    ${newsLine(game.news, players, me)}
    ${phase === 'over' && action}
    ${game.players.filter((id) => id !== me).map(seat)}
    <div class="own side-bar">${phase !== 'over' && action}${game.players.includes(me) && seat(me)}</div>
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.phase}${g.turn}${json(g.news)}` });
