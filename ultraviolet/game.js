import { html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { LANGUAGES, homeLanguage } from '../shared/words.js';
import { newGame, viewFor } from './rules.js';

export { act, removePlayer, viewFor } from './rules.js';
// The rounds can change while the game runs.
function changeRounds(game, value) {
  if (value < game.round) return false;
  game.rounds = Number(value);
  return true;
}
export const options = [
  { name: 'mode', label: 'Points', choices: [['team', 'One team'], ['solo', 'Each for yourself']] },
  { name: 'moving', label: 'Moving sheet: it drifts while you draw', choices: [['no', 'Off'], ['yes', 'On, harder']] },
  { name: 'rounds', live: changeRounds, label: 'Rounds', choices: [[3, '3'], [1, '1'], [5, '5']] },
  { name: 'timer', live: (game, value) => { game.timer = Number(value); }, label: 'Seconds after the first is done', choices: [[45, '45'], [30, '30'], [90, '90']] },
  { name: 'lang', label: 'Sentences', choices: LANGUAGES, preset: homeLanguage },
];
export const create = ({ options: { mode, moving, rounds, timer, lang }, players }) => newGame({
  players, lang, team: mode !== 'solo', moving: moving === 'yes', rounds: Number(rounds ?? 3), timer: Number(timer ?? 45),
});
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.artist && ['guess', 'show'].includes(game.phase) ? 'Artist' : '');
export const decided = (game, id) => (['draw', 'guess'].includes(game.phase) && game.players.includes(id) && id !== (game.phase === 'guess' && game.artist) ? game.done.includes(id) : null);

export const story = (game) => {
  if (game.phase !== 'show') return null;
  const { answer, guesses } = viewFor(game, game.artist);
  return { id: `${game.round}-${game.artist}`, artist: game.artist, text: answer.text, hits: Object.fromEntries(Object.entries(guesses).map(([id, g]) => [id, g.picks.filter((n, i) => n === answer.picks[i]).length])) };
};

function hitsRow(players, id, n) {
  return html`<div>${nameOf(players, id)}: ${n} of 4</div>`;
}

export const tell = ({ artist, text, hits }, players) => html`<b>${plain(text)}</b> ${nameOf(players, artist)}${Object.entries(hits).map(([id, n]) => hitsRow(players, id, n))}`;

export { extras } from './extras.js';
export const risky = ['done', 'guess']; // moves that cannot be changed later
export const realtime = true;

export const rules = `
  <p>Draw a silly sentence with invisible ink. You do not see your own lines!</p>
  <ol>
    <li>Everyone gets a secret sentence with four parts: who, does, how, what.</li>
    <li>All draw at the same time. The lines stay invisible. Letters and numbers are not allowed.</li>
    <li>When the first player is done, a timer runs for the others.</li>
    <li>Then the lamp goes on, one drawing after the other. All others pick the four parts they see.</li>
  </ol>
  <p><b>Each for yourself:</b> all four parts right is one point for the guesser and one for the artist. Did you draw one single picture with everything in it? Then the artist gets two. The first to finish loses a point if nobody is right.</p>
  <p><b>One team:</b> each right part is one point for all.</p>
  <p><b>Moving sheet:</b> the sheet drifts slowly while you draw. So nothing is where you think it is.</p>`;

const SIZE = 1000; // the sheet is 1000 x 1000
const PEN = 'Your lines are invisible. Trust your finger.';

const drawing = ({ lines }) => html`<svg class="uv-sheet lit" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="Drawing">${
  lines.map((line) => {
    const points = line.length === 2 ? [...line, line[0] + 1, line[1]] : line;
    return html`<polyline points="${points.join(' ')}"/>`;
  })}</svg>`;

function pointsRow(players, id, game) {
  return html`<p>${who(players, id)} ${game.points[id]}</p>`;
}

function artPraise(part) {
  if (part > 0.8) return 'You see in the dark!';
  if (part > 0.5) return 'Real art. Mostly.';
  return 'Modern art, very modern.';
}

function endPanel(game, part, best, players) {
  if (game.team) return html`
        <p class="result">${Math.round(part * 100)}% right</p><p>${artPraise(part)}</p>`;
  return html`<p class="result">${game.players.filter((id) => game.points[id] === best).map((id) => nameOf(players, id)).join(' and ')} wins!</p>
        ${[...game.players].sort((a, b) => game.points[b] - game.points[a]).map((id) => pointsRow(players, id, game))}`;
}

function nextLabelText(game) {
  if (game.queue.length) return 'Next drawing';
  if (game.round < game.rounds) return 'Next round';
  return 'See the result';
}

function nextButton(game) {
  return html`<div class="cta"><button class="primary" data-send='{"t":"next"}'>${nextLabelText(game)}</button></div>`;
}

function guessDock(ready, picks) {
  return html`<div class="dock cta"><button class="primary" ${ready ? '' : 'disabled'} data-send="${json({ t: 'guess', guess: picks })}">${ready ? 'Guess' : 'Pick one in each column'}</button></div>`;
}

function sidePanel({ phase, game, players, hits, inGame, artist, status, me, table, guessing, ready, picks }) {
  if (phase === 'show') return html`<div class="sheet center"><p>It was:</p><p class="news uv-text">${plain(game.answer.text)}</p>
            ${Object.entries(game.guesses).map(([id, guess]) => html`<p>${who(players, id)} ${hits(guess)} of 4<br><small>${plain(guess.text)}</small></p>`)}
            ${!game.team && Object.entries(game.gained).map(([id, n]) => html`<p class="${n > 0 ? 'good' : 'bad'}">${nameOf(players, id)} ${n > 0 ? '+' : ''}${n}</p>`)}
            ${inGame && nextButton(game)}</div>`;
  if (artist) return html`<div class="sheet center"><p class="news uv-text">${plain(game.mine.text)}</p><p>Stay quiet. The others guess.</p></div>${status(game.players.filter((id) => id !== me))}${table}`;
  return html`${table}${guessing && guessDock(ready, picks)}
            ${!guessing && status(game.players.filter((id) => id !== game.artist))}`;
}

function pickKey(part) {
  return `p${part}`;
}

function textButton(picks, part, n, guessing, text) {
  return html`
      <button class="${picks[part] === n ? 'chosen' : ''}" ${guessing ? '' : 'disabled'} data-set="${json({ [pickKey(part)]: n })}" aria-pressed="${picks[part] === n}">${plain(text)}</button>`;
}

function roundText(game) {
  return `${game.round} of ${game.rounds}`;
}

function playerStat(players, id) {
  return html`<span class="stat">${who(players, id)}</span>`;
}

function rowGroup(row, picks, part, guessing) {
  return html`<div role="group">${row.map((text, n) => textButton(picks, part, n, guessing, text))}</div>`;
}

const wordTable = (rows, picks, guessing = false) => html`<div class="uv-parts">${rows.map((row, part) => rowGroup(row, picks, part, guessing))}</div>`;

// Which words are marked: the answer, the own sentence of the artist, or the own guess.
function shownPicks(game, artist) {
  if (game.phase === 'show') return game.answer.picks;
  return artist ? game.mine.picks : game.myGuess;
}

// A round button shows all words of this round, also while drawing.
export function lookUp({ game }) {
  if (game.phase === 'over') return null;
  const own = game.phase === 'draw' && game.mine;
  return { title: 'All words', body: html`${wordTable(game.rows, own ? own.picks : [])}<p class="hint center">${own ? 'The purple ones are yours. The others must not mix them up with the rest.' : 'One of each column is in the sentence.'}</p>` };
}

const playerRow = (players, ids) => html`<div class="row center">${ids.map((id) => playerStat(players, id))}</div>`;

function statsRow({ me, game }) {
  const { phase } = game;
  const score = game.team ? stat('Right parts', `${game.parts} of ${game.asked}`)
    : game.players.includes(me) && stat('Your points', game.points[me]);
  return html`<div class="stats">${stat('Round', roundText(game))}${score}${phase !== 'over' && steps(['Draw', 'Guess', 'Result'], { draw: 0, guess: 1 }[phase] ?? 2)}</div>`;
}

function overScreen({ players, game }, stats) {
  const part = game.asked ? game.parts / game.asked : 0;
  const best = Math.max(...game.players.map((id) => game.points[id]));
  return html`<div class="felt">${stats}<div class="sheet center">${endPanel(game, part, best, players)}</div></div>`;
}

function drawScreen({ me, players, game }, stats, local) {
  if (!game.players.includes(me)) return html`<div class="felt">${stats}<p class="center">The others are drawing.</p></div>`;
  if (game.done.includes(me)) return html`<div class="felt">${stats}<div class="sheet center"><p class="result">Done!</p><p>Wait for the others.</p></div>${playerRow(players, game.players)}</div>`;
  return html`<div class="felt uv">${stats}
        <div class="split"><div class="uv-frame"><div class="uv-pad ${game.moving ? 'moving' : ''}" role="img" aria-label="Drawing sheet"><span>${PEN}</span></div></div>
        <div class="side-bar"><div class="sheet center"><p>Draw this:</p><p class="news uv-text">${plain(game.mine.text)}</p>
          <p class="hint">No letters, no numbers.</p>
          ${!game.team && html`<button class="mini" data-set='{"one":true}' aria-pressed="${Boolean(local.one)}">It is one single picture ${local.one ? ':tick:' : ''}</button>`}
          <div class="cta"><button data-uv="undo">Undo line</button><button class="primary" data-uv="done">Done <span class="uv-time"></span></button></div></div></div></div></div>`;
}

// The lamp is on: guess a drawing, or see what it was.
function lampScreen({ me, players, game }, stats, local) {
  const { phase } = game;
  const inGame = game.players.includes(me);
  const artist = me === game.artist;
  const guessing = phase === 'guess' && inGame && !artist && !game.myGuess;
  const mine = shownPicks(game, artist);
  const picks = [0, 1, 2, 3].map((part) => mine?.[part] ?? local[`p${part}`]);
  const ready = picks.every((n) => n !== undefined);
  const table = wordTable(game.rows, picks, guessing);
  const hits = (guess) => guess.picks.filter((n, i) => n === game.answer.picks[i]).length;
  const status = (ids) => playerRow(players, ids);
  return html`<div class="felt wide-felt">${stats}
      <p class="center">Lamp on! Drawing by ${who(players, game.artist)}</p>
      <div class="split">${drawing(game.drawing ?? { lines: [] })}<div class="side-bar">
        ${sidePanel({ phase, game, players, hits, inGame, artist, status, me, table, guessing, ready, picks })}
      </div></div></div>`;
}

const SCREENS = { over: overScreen, draw: drawScreen };
const render = (view, local) => (SCREENS[view.game.phase] ?? lampScreen)(view, statsRow(view), local);

export function mount(root, { send }) {
  let lines = [];
  let line = null; // the line under the finger
  let pointer = null;
  let sheet = ''; // round of the lines
  let view = null;
  let end = null; // time when the timer is over
  let asked = false;

  // Keeps the lines if the page is refreshed.
  const store = () => { try { sessionStorage.setItem('uv-lines', JSON.stringify({ sheet, lines })); } catch { /* fine */ } };

  let one = false;
  const screen = mountScreen(root, {
    send, keyOf: (g) => `${g.round}${g.phase}${g.artist}`,
    render(v, local) { one = Boolean(local.one); return render(v, local); },
  });

  const finish = () => send({ t: 'done', lines, one });
  const canDraw = () => view?.game.phase === 'draw' && view.game.mine && !view.game.done.includes(view.me);

  function place(e) {
    const box = root.querySelector('.uv-pad')?.getBoundingClientRect();
    if (!box) return;
    const at = (v, from, size) => Math.min(SIZE, Math.max(0, Math.round(((v - from) / size) * SIZE)));
    const [x, y] = [at(e.clientX, box.left, box.width), at(e.clientY, box.top, box.height)];
    const n = line.length;
    // Skips tiny steps, to keep the drawing small.
    if (n && Math.hypot(x - line[n - 2], y - line[n - 1]) < 7) return;
    line.push(x, y);
  }
  function down(e) {
    if (!canDraw() || pointer !== null || !e.target.closest?.('.uv-pad')) return;
    e.preventDefault();
    pointer = e.pointerId;
    line = [];
    lines.push(line);
    root.querySelector('.uv-pad').classList.add('used');
    place(e);
  }
  function move(e) {
    if (e.pointerId !== pointer) return;
    for (const step of e.getCoalescedEvents?.() ?? [e]) place(step);
  }
  function up(e) {
    if (e.pointerId !== pointer) return;
    pointer = null;
    line = null;
    store();
  }
  function click(e) {
    const job = e.target.closest('[data-uv]')?.dataset.uv;
    if (job === 'undo') { lines.pop(); store(); }
    if (job === 'done') finish();
  }
  // A finger on the sheet must not scroll the page.
  const hold = (e) => { if (e.target.closest?.('.uv-pad')) e.preventDefault(); };
  root.addEventListener('pointerdown', down);
  root.addEventListener('touchmove', hold, { passive: false });
  root.addEventListener('click', click);
  for (const [name, job] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) addEventListener(name, job);

  let frame = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const pad = root.querySelector('.uv-pad.moving');
    if (pad && canDraw()) {
      // Slow waves of different length, so nobody can learn them.
      const t = now / 1000;
      const x = 5 * Math.sin(t * 0.9) + 3 * Math.sin(t * 1.7 + 1);
      const y = 5 * Math.sin(t * 0.7 + 2) + 3 * Math.sin(t * 1.3);
      pad.style.translate = `${x.toFixed(2)}% ${y.toFixed(2)}%`;
    }
    if (end === null) return;
    const left = Math.ceil((end - now) / 1000);
    const time = root.querySelector('.uv-time');
    if (time) time.textContent = `(${Math.max(0, left)})`;
    if (left <= 0 && canDraw() && !asked) { asked = true; finish(); }
    if (left <= -5 && view.game.players.includes(view.me)) { end = null; send({ t: 'skip' }); }
  }
  frame = requestAnimationFrame(tick);

  return {
    error: screen.error,
    update(next) {
      view = next;
      const { game } = next;
      const now = `${game.round}:${game.mine?.text}`;
      if (sheet !== now) {
        sheet = now;
        lines = [];
        asked = false;
        try {
          const saved = JSON.parse(sessionStorage.getItem('uv-lines'));
          if (saved?.sheet === sheet) lines = saved.lines;
        } catch { /* nothing saved */ }
      }
      end = game.msLeft === null ? null : performance.now() + game.msLeft;
      const old = root.querySelector('.uv-pad')?.classList.contains('used');
      screen.update(next);
      if (old) root.querySelector('.uv-pad')?.classList.add('used');
    },
    unmount() {
      cancelAnimationFrame(frame);
      screen.unmount();
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('touchmove', hold);
      root.removeEventListener('click', click);
      for (const [name, job] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(name, job);
    },
  };
}
