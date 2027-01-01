// Private marks on cards, words or players: a color and a short text.
// They stay on this device. Nobody else gets them, not even the host.
//
// A game marks things with data-note="key" and exports
//   notes(game)   'text', 'color' or null
import { tr } from './lang.js';
import { el, iconSvg, modal } from './ui.js';

const KEY = 'notes';
const SVG = 'http://www.w3.org/2000/svg';
export const MAX_NOTE = 24;
const COLORS = { red: '#ff6b7d', yellow: '#ffcf33', green: '#4fc46a', blue: '#4aa3ff', white: '#ffffff', black: '#26343a' };

function load(play) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.play === play ? saved.marks : {};
  } catch { return {}; }
}

export function createNotes({ button, table }) {
  let play = null; // name of this game
  let kind = null;
  let marks = {}; // key -> { color, text }
  let on = false;

  button.innerHTML = iconSvg('pencil');
  const keyOf = (node) => node.dataset.note ?? node.dataset.key;
  const targets = () => table.querySelectorAll('[data-note], #board .cell');

  function flag(mark, inSvg) {
    const color = COLORS[mark.color] ?? COLORS.yellow;
    if (!inSvg) {
      const node = el('span', { className: 'note-flag' });
      node.classList.toggle('dark', mark.color === 'black');
      node.textContent = mark.text ?? ''; // the words of the player, never translated
      node.style.setProperty('--note', color);
      return node;
    }
    const node = document.createElementNS(SVG, 'g');
    node.setAttribute('class', 'note-flag');
    const dot = document.createElementNS(SVG, 'circle');
    for (const [name, value] of Object.entries({ cx: 0, cy: -30, r: 9, fill: color })) dot.setAttribute(name, value);
    const text = document.createElementNS(SVG, 'text');
    text.setAttribute('y', 36);
    text.textContent = (mark.text ?? '').slice(0, 12);
    node.append(dot, text);
    return node;
  }

  // The game draws its screen again after each move. Then the marks come back.
  const watcher = new MutationObserver(() => draw());
  function draw() {
    watcher.disconnect();
    for (const old of table.querySelectorAll('.note-flag')) old.remove();
    if (kind) for (const node of targets()) if (marks[keyOf(node)]) node.append(flag(marks[keyOf(node)], node instanceof SVGElement));
    watcher.observe(table, { childList: true, subtree: true });
  }

  // While this is on, a line above the table says what to do.
  const bar = el('div', { id: 'noting-bar', hidden: true },
    el('p', { textContent: 'Your private notes. Tap a card or picture to give it a color and a few words.' }),
    el('button', { type: 'button', className: 'primary', textContent: 'Done', onclick: () => setMode(false) }));
  table.parentElement.before(bar);

  function setMode(next) {
    on = next;
    bar.hidden = !on;
    table.classList.toggle('noting', on);
    button.setAttribute('aria-pressed', String(on));
  }

  async function edit(key) {
    const old = marks[key] ?? {};
    let color = old.color ?? 'yellow';
    const row = el('div', { className: 'note-colors' });
    row.setAttribute('role', 'group');
    for (const [name, value] of Object.entries(COLORS)) {
      const dot = el('button', { type: 'button', onclick: () => { color = name; pick(); } });
      dot.style.background = value;
      dot.dataset.color = name;
      dot.setAttribute('aria-label', tr(name));
      row.append(dot);
    }
    const pick = () => { for (const dot of row.children) dot.setAttribute('aria-pressed', String(dot.dataset.color === color)); };
    pick();
    const text = el('input', { maxLength: MAX_NOTE, autocomplete: 'off', value: old.text ?? '', placeholder: 'For example: not this one' });
    text.setAttribute('aria-label', tr('Short note'));
    const answer = await modal({
      title: 'Your note',
      body: el('div', { className: 'note-form' }, row, ...(kind === 'text' ? [text] : []), el('p', { className: 'hint', textContent: 'Only you can see it.' })),
      actions: [...(marks[key] ? [{ label: 'Delete', value: 'delete' }] : []), { label: 'Save', value: 'save', primary: true }],
    });
    if (!answer) return;
    if (answer === 'save') marks[key] = { color, text: kind === 'text' ? text.value.trim() : '' };
    else delete marks[key];
    localStorage.setItem(KEY, JSON.stringify({ play, marks }));
    draw();
  }

  button.addEventListener('click', () => setMode(!on));
  // In this mode a tap writes a note and does not play. Disabled buttons count, too.
  table.addEventListener('click', (e) => {
    if (!on) return;
    e.stopPropagation();
    e.preventDefault();
    table.classList.replace('noting', 'peek');
    const node = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-note], #board .cell');
    table.classList.replace('peek', 'noting');
    if (node && table.contains(node)) void edit(keyOf(node));
  }, true);

  return {
    update(next) {
      kind = next?.kind ?? null;
      button.hidden = !kind;
      if (!kind) { setMode(false); play = null; marks = {}; }
      else if (next.play !== play) { ({ play } = next); marks = load(play); setMode(false); }
      draw();
    },
  };
}
