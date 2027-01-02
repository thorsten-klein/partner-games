// Extra help in a game. Each part has its own switch in the rules of the game, and is off at first.
//
// A game exports `extras`, a list of
//   name, label     the switch
//   button, title   the button above the table, and the title of its window
//   data(game, id)  host only: what this player may know for it. Without it, the normal view is enough.
//   draw(view, data)  the window as html
import { nameOf, html, who } from './screen.js';
import { tr } from './lang.js';
import { el, modal } from './ui.js';

const UNDO = { name: 'undo', label: 'Take back a move' };
const CLOCK = { name: 'clock', label: 'Show how long a turn takes' };
const PHRASES = { name: 'phrases', label: 'Quick messages in the chat' };

// Games against the clock cannot go back.
export const extrasOf = (module) => [...(module.extras ?? []), ...(module.realtime ? [] : [UNDO, CLOCK]), PHRASES];
export const ON_OFF = [['off', 'Off'], ['on', 'On']];
export const switches = (module) => extrasOf(module).map(({ name, label }) => ({ name: `x_${name}`, label, choices: ON_OFF, live: () => true }));
export const isOn = (options, name) => options[`x_${name}`] === 'on';

// Host: what one player gets.
export const extraData = (module, game, options, id) => Object.fromEntries(extrasOf(module)
  .filter(({ name }) => isOn(options, name)).map(({ name, data }) => [name, data ? data(game, id) : true]));

// Does the table wait for this player?
export function waits(module, game, id) {
  if (module.isOver(game)) return false;
  return Boolean(module.waits?.(game, id)) || ['Turn', 'Picks'].includes(module.tag?.(game, id)) || module.decided?.(game, id) === false;
}

function goalText(goal, n) {
  return `${goal - n} to go`;
}

function goalNote(n, goal) {
  return html`<small>${n >= goal ? ':tick:' : goalText(goal, n)}</small>`;
}

function scoreRow(players, id, n, goal) {
  return html`<li>${who(players, id)}<b>${n}</b>${goal && goalNote(n, goal)}</li>`;
}

// Points of all players, best first. `goals` has the goal of somebody who needs more or less than the others.
export const ranking = (points, players, goal, goals = {}) => html`<ol class="x-rank">${Object.entries(points).sort((a, b) => b[1] - a[1]).map(([id, n]) =>
  scoreRow(players, id, n, goals[id] ?? goal))}</ol>`;

const time = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

function playersText(ids) {
  return `${ids.length} players`;
}

export function createExtras({ bar, onUndo }) {
  let now = null; // { module, view }
  let open = null; // { extra, body }
  let thinking = ''; // who the table waits for
  let since = 0;
  const clock = el('span', { className: 'x-clock' });
  clock.setAttribute('role', 'timer');

  const fill = () => {
    open.body.innerHTML = open.extra.draw(now.view, now.view.extras[open.extra.name])?.text ?? '';
    for (const node of open.body.querySelectorAll('[data-who]')) delete node.dataset.who; // nobody is waiting here
  };
  async function show(extra) {
    open = { extra, body: el('div', { className: 'x-body' }) };
    fill();
    await modal({ title: extra.title ?? extra.button, body: open.body, actions: [] });
    open = null;
  }
  function tick() {
    if (!now || !thinking) { clock.hidden = true; return; }
    const ids = thinking.split(' ');
    clock.hidden = false;
    clock.textContent = `${ids.length > 1 ? tr(playersText(ids)) : nameOf(now.view.players, ids[0])} ${time(Date.now() - since)}`;
  }
  setInterval(tick, 1000);

  return {
    update(next) {
      now = next;
      const on = next?.view.extras ?? {};
      if (!next) { bar.hidden = true; thinking = ''; return; }
      const { module, view } = next;
      const ids = on.clock ? view.players.filter((p) => waits(module, view.game, p.id)).map((p) => p.id).join(' ') : '';
      if (ids !== thinking) { thinking = ids; since = Date.now(); }
      const wasHidden = bar.hidden;
      bar.replaceChildren(
        ...(module.extras ?? []).filter(({ name }) => name in on).map((extra) => {
          const button = el('button', { type: 'button', textContent: extra.button, onclick: () => show(extra) });
          button.dataset.extra = extra.name;
          return button;
        }),
        ...(on.undo ? [el('button', { type: 'button', id: 'take-back', textContent: 'Take back', onclick: onUndo })] : []),
        ...(on.clock ? [clock] : []));
      bar.hidden = !bar.children.length;
      tick();
      if (bar.hidden !== wasHidden) dispatchEvent(new Event('resize')); // the table gets another size
      if (open && open.extra.name in on) fill();
    },
  };
}
