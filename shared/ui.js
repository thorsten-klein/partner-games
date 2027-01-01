// Small shared parts: modals, player badges, icons.
import { tr } from './lang.js';

// Texts are translated, see lang.js.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const key of ['textContent', 'placeholder', 'title']) if (props[key]) node[key] = tr(props[key]);
  node.append(...children.map(tr));
  return node;
}

function buttonClass(primary, danger) {
  if (primary) return 'primary';
  if (danger) return 'danger';
  return '';
}

// Shows a modal. Resolves with the value of the clicked button,
// or null if it is closed in another way.
// `body` is a text or an element.
export function modal({ title, body = '', actions = [{ label: 'OK', value: true, primary: true }], className = '' }) {
  return new Promise((done) => {
    let result = null;
    const heading = el('h2', { textContent: title, id: `modal-${Math.random().toString(36).slice(2)}` });
    const close = el('button', { type: 'button', className: 'icon-button', innerHTML: iconSvg('close') });
    close.setAttribute('aria-label', tr('Close'));
    const dialog = el('dialog', { className: `modal ${className}` },
      el('header', {}, heading, close),
      el('div', { className: 'modal-body' }, typeof body === 'string' ? el('p', { textContent: body }) : body));
    dialog.setAttribute('aria-labelledby', heading.id);
    if (actions.length) {
      dialog.append(el('footer', {}, ...actions.map(({ label, value, primary, danger }) =>
        el('button', {
          type: 'button',
          textContent: label,
          className: buttonClass(primary, danger),
          autofocus: Boolean(primary),
          onclick: () => { result = value; dialog.close(); },
        }))));
    }
    close.onclick = () => dialog.close();
    // A click on the dark area around the modal closes it. It must also start there:
    // people who select text often let go somewhere else.
    const outside = (e) => {
      const box = dialog.getBoundingClientRect();
      return e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
    };
    let started = false;
    dialog.addEventListener('pointerdown', (e) => { started = outside(e); });
    dialog.addEventListener('click', (e) => { if (started && outside(e)) dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); done(result); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// The keyboard of a phone lies on top of the page, and the page does not get smaller.
// So this tells style.css which part is still free. Open windows move up there.
const KEYBOARD = 120; // px, the bars of a browser are smaller
export function watchKeyboard() {
  const seen = window.visualViewport;
  if (!seen) return;
  const look = (e) => {
    const open = seen.scale < 1.05 && innerHeight - seen.height > KEYBOARD;
    const page = document.documentElement;
    page.classList.toggle('keyboard', open);
    if (!open) return;
    page.style.setProperty('--free-top', `${seen.offsetTop}px`);
    page.style.setProperty('--free-high', `${seen.height}px`);
    // Only when the keyboard opens, so nobody is stopped from scrolling.
    if (e.type === 'resize' && document.activeElement?.closest('dialog')) document.activeElement.scrollIntoView({ block: 'center' });
  };
  seen.addEventListener('resize', look);
  seen.addEventListener('scroll', look);
}

// Shows a short message for a moment.
export function toast(text) {
  document.querySelector('.toast')?.remove();
  const note = el('p', { className: 'toast', textContent: text });
  note.setAttribute('role', 'status');
  // An open modal covers the page, so the message must be inside of it.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(note);
  setTimeout(() => note.remove(), 2200);
}

export async function copyText(text, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Pages without https have no clipboard. This old way still works.
    const field = el('textarea', { value: text, readOnly: true, className: 'copy-field' });
    ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    if (!ok) return toast('Copy did not work');
  }
  toast(done);
}

export function closeModals() {
  for (const dialog of document.querySelectorAll('dialog.modal')) dialog.close();
}

const COLORS = ['#ffb84d', '#7cc6fe', '#ff94a6', '#9ddb7e', '#c9a4ff', '#5fd6c4', '#ffe066', '#f7a8e4'];

// Each player keeps one color, also on the board.
export const playerColor = (players, id) =>
  COLORS[Math.max(0, players.findIndex((p) => p.id === id)) % COLORS.length];

export const initial = (name) => [...name][0]?.toUpperCase() ?? '?';

export function badge(players, player) {
  const node = el('span', { className: 'badge', textContent: initial(player.name) });
  node.style.setProperty('--color', playerColor(players, player.id));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  'pics-in': 'M13 5H3v15h18v-9M3 17l5-5 4 4 3-3 6 5M19 1.5v7M15.500 5h7',
  'pics-out': 'M13 5H3v15h18v-9M3 17l5-5 4 4 3-3 6 5M15.500 5h7',
  close: 'M6 6l12 12M18 6 6 18',
  help: 'M9 9a3 3 0 1 1 4.200 2.700c-.900.400-1.200 1-1.200 2M12 17v.010M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  players: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.500 2.500-6 6.500-6s6.500 2.500 6.500 6M19 8v6M16 11h6',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  pencil: 'M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500zM14 6.500l3 3',
  grid: 'M4 5h16v14H4zM9.300 5v14M14.700 5v14M4 9.700h16M4 14.300h16',
  story: 'M4 12a8 8 0 1 0 2.600-5.900M4 4v4.500h4.500M12 7.500V12l3 2',
  chat: 'M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5',
  'chat-off': 'M9 5h11v11h-1M15 16h-4l-5 4v-4H4V5M3 3l18 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
};
export const iconSvg = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

// A row of buttons where one is chosen.
// With `many`, several can be on. Then the value is a list like "a,b".
export function choice(name, options, value, many = false) {
  const on = many ? String(value).split(',') : [String(value)];
  const row = el('div', { className: 'choice' });
  row.setAttribute('role', many ? 'group' : 'radiogroup');
  row.classList.toggle('many', many);
  row.append(...options.map(([key, label, mark]) => {
    const input = el('input', { type: many ? 'checkbox' : 'radio', name, value: key, checked: on.includes(String(key)) });
    return el('label', {}, input, el('span', {}, ...(mark ? [mark] : []), label));
  }));
  // At least one stays on.
  if (many) row.addEventListener('change', (e) => { if (!row.querySelector(':checked')) e.target.checked = true; });
  return row;
}
