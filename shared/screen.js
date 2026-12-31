// Draws a game screen from a text template, and turns clicks into actions.
//
//   data-send='{"t":"play"}'  sends an action to the host
//   data-set='{"card":3}'     changes local choices, a second click clears them
//   data-put='{"card":3}'     the same, but a second click keeps them
//   Both on one element: first set, then send.
//   <form data-form="clue">   sends { t: 'clue', ...fields }
import { initial, modal, playerColor } from './ui.js';

class Html { constructor(text) { this.text = text; } }

const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const toText = (value) => {
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(toText).join('');
  return value === null || value === undefined || value === false ? '' : escape(value);
};

// All values are escaped. Nested html`` parts and lists stay as they are.
export const html = (parts, ...values) =>
  new Html(parts.reduce((text, part, i) => text + toText(values[i - 1]) + part));

export const json = (value) => JSON.stringify(value);

// `keyOf(game)` names the current step. Local choices are cleared when it changes.
export function mountScreen(root, { send, render, keyOf = () => '' }) {
  let view = null;
  let local = {};

  function draw(keepInputs = true) {
    const inputs = new Map([...root.querySelectorAll('input[id]')].map((i) => [i.id, i.value]));
    const focused = document.activeElement;
    const focusId = root.contains(focused) ? focused.id : '';
    const focusAct = root.contains(focused) ? focused.dataset.send ?? focused.dataset.set : null;
    root.innerHTML = toText(render(view, local));
    if (keepInputs) {
      for (const [id, value] of inputs) {
        const input = root.querySelector(`#${id}`);
        if (input) input.value = value;
      }
    }
    if (focusId) root.querySelector(`#${focusId}`)?.focus({ preventScroll: true });
    else if (focusAct) {
      [...root.querySelectorAll('button')]
        .find((b) => (b.dataset.send ?? b.dataset.set) === focusAct)?.focus({ preventScroll: true });
    }
  }

  function onclick(e) {
    const target = e.target.closest('[data-send], [data-set], [data-put]');
    if (!target || !root.contains(target) || target.disabled) return;
    const { set, send: action } = target.dataset;
    if (set) {
      for (const [name, value] of Object.entries(JSON.parse(set))) {
        if (!action && json(local[name]) === json(value)) delete local[name];
        else local[name] = value;
      }
    }
    if (target.dataset.put) Object.assign(local, JSON.parse(target.dataset.put));
    draw();
    if (action) send(JSON.parse(action));
  }
  function onsubmit(e) {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    send({ t: form.dataset.form, ...Object.fromEntries(new FormData(form, e.submitter)) });
  }
  root.addEventListener('click', onclick);
  root.addEventListener('submit', onsubmit);

  return {
    error: (text) => modal({ title: 'Not possible', body: text }),
    update(next) {
      const same = view && keyOf(view.game) === keyOf(next.game);
      if (!same) local = {};
      view = next;
      draw(Boolean(same));
    },
    unmount() {
      root.removeEventListener('click', onclick);
      root.removeEventListener('submit', onsubmit);
    },
  };
}

// ---- Small parts for all games ----

const player = (players, id) => players.find((p) => p.id === id);

export const nameOf = (players, id) => (id === 'robot' ? 'Robot' : player(players, id)?.name ?? 'Someone');

export const who = (players, id) => html`<span class="who"><span class="badge" aria-hidden="true"
  style="--color:${id === 'robot' ? '#c6d3d6' : playerColor(players, id)}">${initial(nameOf(players, id))}</span>${nameOf(players, id)}</span>`;

export const dots = (label, on, all, color = 'var(--main)') => html`<span class="stat" role="img"
  aria-label="${label}: ${on} of ${all}">${label}<span class="dots" style="--dot:${color}">${
  Array.from({ length: all }, (_, i) => html`<i class="${i < on ? 'on' : ''}"></i>`)}</span></span>`;

export const stat = (label, value) => html`<span class="stat">${label} <b>${value}</b></span>`;
