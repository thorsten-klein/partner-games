// Draws the tropical treasure island as rich multi-layered SVG.
import { initial, playerColor } from '../shared/ui.js';
import { CELLS, isOpenCell } from './rules.js';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 50;

// Multi-layered illustrated 64x64 emblems for each landmark type.
const EMBLEMS = {
  treasure: `
    <ellipse cx="32" cy="54" rx="22" ry="5" fill="#000" opacity=".2"/>
    <rect x="11" y="27" width="42" height="25" rx="4" fill="#7c3f16" stroke="#3b1b06" stroke-width="2.2"/>
    <path d="M11 28c0-10 9-15 21-15s21 5 21 15z" fill="#9d511e" stroke="#3b1b06" stroke-width="2.2"/>
    <path d="M15 27l5-8h8l4 8zm14 0l5-10h9l4 10z" fill="#35e0ff"/>
    <circle cx="24" cy="25" r="5" fill="#ffd83b"/><circle cx="39" cy="25" r="5.5" fill="#ff5470"/><circle cx="32" cy="23" r="5.5" fill="#38e59b"/>
    <rect x="20" y="13" width="5" height="39" fill="#e6a929"/><rect x="39" y="13" width="5" height="39" fill="#e6a929"/>
    <rect x="10" y="26" width="44" height="5" rx="1.5" fill="#ffd44d" stroke="#3b1b06" stroke-width="1.8"/>
    <rect x="28" y="25" width="8" height="10" rx="2" fill="#ffe680" stroke="#3b1b06" stroke-width="1.8"/>
    <circle cx="32" cy="30" r="1.7" fill="#3b1b06"/>
    <path d="M17 11l2 4 4 2-4 2-2 4-2-4-4-2 4-2zm31-3l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" fill="#fff8c4"/>`,
  water: `
    <ellipse cx="32" cy="48" rx="24" ry="10" fill="#0d69a8"/>
    <ellipse cx="32" cy="47" rx="20" ry="7.5" fill="#38c6ff"/>
    <path d="M32 7c9 11 16 19 16 27a16 16 0 0 1-32 0C16 26 23 18 32 7z" fill="#1b9af0" stroke="#093b61" stroke-width="2.2"/>
    <path d="M32 11c6 9 11 15 11 22a11 11 0 0 1-22 0c0-7 5-13 11-22z" fill="#6be0ff"/>
    <path d="M25 26c-2 5-1 11 3 13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="26" cy="21" r="2.2" fill="#fff"/>
    <path d="M18 49c5 3 23 3 28 0" fill="none" stroke="#c9f6ff" stroke-width="2.2" stroke-linecap="round"/>`,
  trap: `
    <ellipse cx="32" cy="50" rx="23" ry="8" fill="#3b1708"/>
    <path d="M10 50c2-5 10-8 22-8s20 3 22 8c-4 5-12 7-22 7s-18-2-22-7z" fill="#230c03" stroke="#6b2910" stroke-width="2"/>
    <path d="M15 51l5-27 5 27zm12 2l5-35 5 35zm12-2l5-27 5 27z" fill="#f3ebd8" stroke="#3b1708" stroke-width="2" stroke-linejoin="round"/>
    <path d="M20 24l2.5 14h-2.5zm12-6l2.5 18h-2.5zm12 6l2.5 14h-2.5z" fill="#c7b293"/>
    <path d="M8 47q12-5 24 0t24 0" fill="none" stroke="#7ec850" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="15" cy="46" r="3" fill="#549e2d"/><circle cx="49" cy="46" r="3" fill="#549e2d"/>`,
  curse: `
    <ellipse cx="32" cy="55" rx="18" ry="4.5" fill="#000" opacity=".25"/>
    <path d="M17 12c4-4 26-4 30 0l3 36c-6 6-30 6-36 0z" fill="#472878" stroke="#1f0d3d" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M15 14c7-5 27-5 34 0l-3 8c-8-3-20-3-28 0z" fill="#6b3fb0"/>
    <path d="M19 25l10 4-3 6-8-3zm26 0l-10 4 3 6 8-3z" fill="#ff5cf4" stroke="#1f0d3d" stroke-width="1.6"/>
    <circle cx="24" cy="29" r="2.2" fill="#fff"/><circle cx="40" cy="29" r="2.2" fill="#fff"/>
    <path d="M22 41h20v8H22z" fill="#1a0933" stroke="#9f6ef5" stroke-width="1.6"/>
    <path d="M26 41v8M32 41v8M38 41v8" stroke="#e9d4ff" stroke-width="2.2"/>
    <path d="M12 18q-4-8 3-11m37 11q4-8-3-11" fill="none" stroke="#d98aff" stroke-width="2.4" stroke-linecap="round"/>`,
  amulet: `
    <g stroke="#fff3a8" stroke-width="2.6" stroke-linecap="round">
      <path d="M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M52 12l-6 6M18 46l-6 6"/>
    </g>
    <circle cx="32" cy="32" r="20" fill="#ffb81c" stroke="#613c00" stroke-width="2.4"/>
    <circle cx="32" cy="32" r="15.5" fill="#ffe066" stroke="#b87700" stroke-width="1.8" stroke-dasharray="4 3"/>
    <polygon points="32,19 43,32 32,45 21,32" fill="#0fd49b" stroke="#055941" stroke-width="2"/>
    <polygon points="32,22 39,32 32,37 25,32" fill="#7dffda"/>
    <circle cx="30" cy="28" r="2.2" fill="#fff"/>`,
  exit: `
    <path d="M6 51q8-4 17 0t18 0 17 0v6H6z" fill="#38c6ff"/>
    <path d="M33 9v31" stroke="#5c3416" stroke-width="3" stroke-linecap="round"/>
    <path d="M33 10l11 4-11 4z" fill="#ff5e4d"/>
    <path d="M35 16c11 4 16 12 17 22H35z" fill="#fff9eb" stroke="#1e3c47" stroke-width="2" stroke-linejoin="round"/>
    <path d="M31 19c-9 4-14 11-15 19h15z" fill="#ffe4b5" stroke="#1e3c47" stroke-width="2" stroke-linejoin="round"/>
    <path d="M11 40h42l-7 11H18z" fill="#8f491e" stroke="#2d1405" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M15 43h34" stroke="#e6a94e" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9 53q8-3 16 0t16 0 14 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`,
};

export const NAMES = {
  treasure: 'Treasure', water: 'Water', trap: 'Trap', curse: 'Curse',
  amulet: 'Amulet', exit: 'Exit', empty: 'Nothing',
};

const make = (tag, attrs = {}, ...children) => {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

export function icon(type, attrs = {}) {
  const svg = make('svg', { viewBox: '0 0 64 64', class: `icon ${type}`, 'aria-hidden': 'true', ...attrs });
  svg.innerHTML = EMBLEMS[type] ?? '';
  return svg;
}

const center = (key) => {
  const [q, r] = key.split(',').map(Number);
  return [SIZE * 1.5 * q, SIZE * Math.sqrt(3) * (r + q / 2)];
};

const hexPoints = (size) => [0, 1, 2, 3, 4, 5]
  .map((i) => [size * Math.cos(i * Math.PI / 3), size * Math.sin(i * Math.PI / 3)]
    .map((n) => n.toFixed(1)).join(','))
  .join(' ');

// Long words get two lines, so they stay readable.
function wordText(word) {
  const cut = word.length > 11 ? Math.ceil(word.length / 2) : 0;
  const lines = cut ? [`${word.slice(0, cut)}-`, word.slice(cut)] : [word];
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(18.5, 132 / longest);
  const text = make('text', { class: 'word', 'font-size': size.toFixed(1) });
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * size + size * 0.35;
    text.append(Object.assign(make('tspan', { x: 0, y: y.toFixed(1) }), { textContent: line }));
  });
  return text;
}

// Shallow turquoise lagoon, white ocean surf, and golden sandy shore around the whole island.
const shore = make('g', { class: 'shore' }, ...['reef', 'surf', 'sand', 'beach-rim'].map((name) =>
  make('g', { class: name }, ...CELLS.map((key) => {
    const [x, y] = center(key);
    return make('polygon', { points: hexPoints(SIZE), transform: `translate(${x} ${y.toFixed(1)})` });
  }))));

// Subtle organic jungle leaf tufts for unexplored / open tiles so the island feels alive.
function terrainDetail(key, explored, hasIcon) {
  if (hasIcon) return null;
  if (explored) {
    return make('polygon', { class: 'parchment-rim', points: hexPoints(SIZE - 8) });
  }
  const [q, r] = key.split(',').map(Number);
  const variant = Math.abs(q * 7 + r * 13) % 3;
  const paths = [
    'M-16 14q6-11 14-3q5-13 15-2q5 5-29 5zM10-16q7-7 12 2q-6 4-12-2z',
    'M-18-8q8-10 15-1q7-8 14 2q-14 4-29-1zM-6 18q9-9 18 0q-9 4-18 0z',
    'M-12 12q7-12 14-2q8-10 14 2zM-16-14q8-6 13 2q-7 3-13-2z',
  ];
  return make('path', { class: 'foliage', d: paths[variant] });
}

function drawMarks(cell, ids, players) {
  const shown = ids.slice(0, 3);
  shown.forEach((id, i) => {
    const x = (i - (shown.length - 1) / 2) * 27;
    const name = players.find((p) => p.id === id)?.name ?? '?';
    const text = make('text', { x, y: 6, class: 'mark' });
    text.textContent = i === 2 && ids.length > 3 ? `+${ids.length - 2}` : initial(name);
    cell.append(make('circle', { cx: x, r: 15, fill: playerColor(players, id), class: 'mark-back' }), text);
  });
}

export function drawBoard(svg, view, { players, canPick, myKey, marks, isNew, onPick }) {
  const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  svg.setAttribute('viewBox', '-308 -338 616 684');
  const cells = CELLS.map((key) => {
    const [x, y] = center(key);
    const word = view.words[key];
    const type = view.map[key];
    const hasIcon = type && type !== 'empty';
    const open = isOpenCell(view.words, key);
    const classes = ['cell', word ? 'explored' : open ? 'open' : 'far'];
    if (hasIcon) classes.push('known', type);
    if (key === myKey) classes.push('mine');
    if (key === view.last?.key) classes.push('last');
    if (key === view.last?.key && isNew) classes.push('new');

    const tile = make('g', { class: 'tile' },
      make('polygon', { class: 'edge', points: hexPoints(SIZE - 3), transform: 'translate(0 8)' }),
      make('polygon', { class: 'top', points: hexPoints(SIZE - 3) }));
    const detail = terrainDetail(key, Boolean(word), hasIcon);
    if (detail) tile.append(detail);

    const cell = make('g', { class: classes.join(' '), transform: `translate(${x} ${y.toFixed(1)})` }, tile);
    cell.dataset.key = key;
    if (word) tile.append(wordText(word));
    if (hasIcon) {
      const size = word ? 25 : 44;
      tile.append(icon(type, { x: -size / 2, y: word ? 11 : -size / 2, width: size, height: size }));
    }
    if (marks[key]) drawMarks(tile, marks[key], players);
    if (canPick && open) {
      const near = CELLS.filter((k) => view.words[k] && isNeighbor(k, key)).map((k) => view.words[k]);
      cell.setAttribute('role', 'button');
      cell.setAttribute('tabindex', '0');
      cell.setAttribute('aria-pressed', String(key === myKey));
      cell.setAttribute('aria-label', `Space next to ${near.join(', ')}`);
      cell.addEventListener('click', () => onPick(key));
      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); }
      });
    }
    return cell;
  });
  svg.replaceChildren(shore, ...cells);
  if (focused) svg.querySelector(`[data-key="${focused}"][tabindex]`)?.focus();
}

function isNeighbor(a, b) {
  const [[q1, r1], [q2, r2]] = [a, b].map((k) => k.split(',').map(Number));
  return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(q1 + r1 - q2 - r2)) === 1;
}
