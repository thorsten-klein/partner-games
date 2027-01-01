// Draws a game screen from a text template, and turns clicks into actions.
//
//   data-send='{"t":"play"}'  sends an action to the host
//   data-set='{"card":3}'     changes local choices, a second click clears them
//   data-put='{"card":3}'     the same, but a second click keeps them
//   Both on one element: first set, then send.
//   <form data-form="clue">   sends { t: 'clue', ...fields }
import { art, artAt, withArt, withoutArt } from './art.js';
import { tr, translateParts } from './lang.js';
import { initial, modal, playerColor } from './ui.js';

class Html { constructor(text) { this.text = text; } }

const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);
const toText = (value) => {
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(toText).join('');
  return value === null || value === undefined || value === false ? '' : escape(tr(value));
};

// The same for a text on the page: names like :apple: become pictures.
function toPage(value) {
  if (Array.isArray(value)) return value.map(toPage).join('');
  if (value instanceof Html) return value.text;
  return withArt(toText(value));
}

// Splits a template once, in the language of this device. A piece is a fixed text or
// { n, place }: value n goes into a text, into a text inside of a tag, or into the code of a tag.
const templates = new WeakMap();

function placeOf(inTag, tag) {
  if (!inTag) return 'text';
  if (/\s(aria-label|title|placeholder|alt)="[^"]*$/.test(tag)) return 'spoken';
  return 'code';
}

function prepare(parts) {
  let before = '';
  const pieces = translateParts(parts).map((piece) => {
    if (typeof piece === 'string') { before += piece; return withArt(piece); }
    const tag = before.slice(before.lastIndexOf('<'));
    const inTag = tag.startsWith('<') && !tag.includes('>');
    before += '?';
    return { n: piece, place: placeOf(inTag, tag) };
  });
  templates.set(parts, pieces);
  return pieces;
}

// All values are escaped. Nested html`` parts and lists stay as they are.
// Texts are translated, see lang.js. Names like :apple: become pictures.
export function html(parts, ...values) {
  return new Html((templates.get(parts) ?? prepare(parts)).map((piece) => {
    if (typeof piece === 'string') return piece;
    const value = values[piece.n];
    if (piece.place === 'code') return typeof value === 'string' ? escape(value) : toText(value);
    return piece.place === 'spoken' ? withoutArt(toText(value)) : toPage(value);
  }).join(''));
}
// Text of players and cards. It is never translated.
export const plain = (text) => new Html(escape(text ?? ''));
// Ready html, like a drawing. Never for words of players.
export const raw = (text) => new Html(text);
export const picture = (name) => new Html(art(name));
export const pictureAt = (...args) => new Html(artAt(...args));

export const json = (value) => JSON.stringify(value);

// `keyOf(game)` names the current step. Local choices are cleared when it changes.
export function mountScreen(root, { send, render, keyOf = () => '' }) {
  let view = null;
  let local = {};
  let last = { action: '', at: 0 }; // a fast second tap must not send the same again

  function draw(keepInputs = true) {
    const inputs = new Map([...root.querySelectorAll('input[id]')].map((i) => [i.id, i.value]));
    // <details data-fold="name"> stays open, also after the turns of others.
    const unfolded = new Set([...root.querySelectorAll('details[data-fold][open]')].map((node) => node.dataset.fold));
    const focused = document.activeElement;
    const focusId = root.contains(focused) ? focused.id : '';
    const focusAct = root.contains(focused) ? focused.dataset.send ?? focused.dataset.set : null;
    root.innerHTML = toText(render(view, local));
    for (const node of root.querySelectorAll('details[data-fold]')) if (unfolded.has(node.dataset.fold)) node.open = true;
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
    if (!action || (action === last.action && performance.now() - last.at < 500)) return;
    last = { action, at: performance.now() };
    send(JSON.parse(action));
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
    error: (text) => modal({ title: 'Not possible', body: withoutArt(tr(text)) }),
    update(next) {
      last.action = '';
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

export const who = (players, id) => html`<span class="who" data-who="${id}"><span class="badge" aria-hidden="true"
  style="--color:${id === 'robot' ? '#c6d3d6' : playerColor(players, id)}">${initial(nameOf(players, id))}</span>${plain(nameOf(players, id))}</span>`;

function lifeDot(i, on) {
  return html`<i class="${i < on ? 'on' : ''}"></i>`;
}

export const dots = (label, on, all, color = 'var(--main)') => html`<span class="stat" role="img"
  aria-label="${label}: ${on} of ${all}">${label}<span class="dots" style="--dot:${color}">${
  Array.from({ length: all }, (_, i) => lifeDot(i, on))}</span></span>`;

function iconDot(i, on, icon) {
  return html`<i class="${i < on ? 'on' : ''}">${icon}</i>`;
}

const iconNote = (note) => html`<small>${note}</small>`;

// The same with small pictures, like hearts. Lost ones are pale. `note` is a small text below them.
export const icons = (label, icon, on, all, note = '') => html`<span class="stat" role="img"
  aria-label="${label}: ${on} of ${all}"><span class="stat-name">${label}</span><span class="icons-box"><span class="icons">${
  Array.from({ length: Math.max(on, all) }, (_, i) => iconDot(i, on, icon))}</span>${note && iconNote(note)}</span></span>`;

function stepClass(i, now) {
  if (i === now) return 'now';
  if (i < now) return 'past';
  return '';
}

function stepItem(i, now, name) {
  return html`<li class="${stepClass(i, now)}" aria-current="${i === now ? 'step' : 'false'}">${name}</li>`;
}

// The steps of a round. The step of now is marked.
export const steps = (names, now) => html`<ol class="steps" aria-label="Steps of a round">${names.map((name, i) =>
  stepItem(i, now, name))}</ol>`;

function stepDot() {
  return html`<i></i>`;
}

// A goal with a tick if it is reached.
export const goal = (done, text) => html`<li class="${done ? 'done' : ''}">${done ? ':tick:' : stepDot()}<span>${text}</span></li>`;

// The name of a row, like "Players:"
export const rowName = (text) => html`<b class="row-name">${text}</b>`;

const rowSeat = (players, id, active, note) => html`<span class="stat ${active ? 'active' : ''}">${who(players, id)} ${note}</span>`;

// All players in one row, also the own one. Who is active now is green.
export const playerRow = (players, ids, { active = () => false, note = () => '' } = {}) => html`<div class="row center people">${rowName('Players:')}${
  ids.map((id) => rowSeat(players, id, active(id), note(id)))}</div>`;

export const stat = (label, value) => html`<span class="stat">${label} <b>${value}</b></span>`;
