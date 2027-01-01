// Draws the tropical treasure island as SVG with painted pictures.
import { initial, playerColor } from '../shared/ui.js';
import { CELLS, isOpenCell } from './rules.js';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 50;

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

const picture = (type) => `./landmarks/art/${type}.webp`;
// A painted symbol for the page.
export function icon(type) {
  const img = document.createElement('img');
  Object.assign(img, { src: picture(type), className: `icon ${type}`, alt: '', draggable: false });
  return img;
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

// 25 parts of the jungle picture. As patterns they are never bigger than their space.
const jungle = make('defs', {}, ...Array.from({ length: 25 }, (_, n) => {
  const [x, y] = [n % 5, Math.floor(n / 5)].map((i) => -SIZE - i * 20);
  const size = SIZE * 3.8;
  return make('pattern', { id: `jungle-${n}`, x, y, width: size, height: size, patternUnits: 'userSpaceOnUse' }, make('image', { href: picture('jungle'), width: size, height: size }));
}));

// Subtle organic jungle leaf tufts for unexplored / open tiles so the island feels alive.
function terrainDetail(key, explored, hasIcon) {
  if (hasIcon) return null;
  if (explored) {
    return make('polygon', { class: 'parchment-rim', points: hexPoints(SIZE - 8) });
  }
  // Jungle from above. Each space shows another part of the picture.
  const [q, r] = key.split(',').map(Number);
  const part = Math.abs(q * 7 + r * 3) % 5 + Math.abs(r * 5 + q) % 5 * 5;
  return make('polygon', { class: 'foliage', points: hexPoints(SIZE - 4), fill: `url(#jungle-${part})` });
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

function cellState(word, open) {
  if (word) return 'explored';
  if (open) return 'open';
  return 'far';
}

// A cell that a player can pick, also with the keyboard.
function makeButton(cell, key, { words, pressed, onPick }) {
  const near = CELLS.filter((k) => words[k] && isNeighbor(k, key)).map((k) => words[k]);
  cell.setAttribute('role', 'button');
  cell.setAttribute('tabindex', '0');
  cell.setAttribute('aria-pressed', String(pressed));
  cell.setAttribute('aria-label', `Space next to ${near.join(', ')}`);
  cell.addEventListener('click', () => onPick(key));
  cell.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); }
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
    const isLast = key === view.last?.key;
    const classes = ['cell', cellState(word, open), hasIcon && `known ${type}`, key === myKey && 'mine', isLast && 'last', isLast && isNew && 'new'].filter(Boolean);

    const tile = make('g', { class: 'tile' },
      make('polygon', { class: 'edge', points: hexPoints(SIZE - 3), transform: 'translate(0 8)' }),
      make('polygon', { class: 'top', points: hexPoints(SIZE - 3) }));
    const detail = terrainDetail(key, Boolean(word), hasIcon);
    if (detail) tile.append(detail);

    const cell = make('g', { class: classes.join(' '), transform: `translate(${x} ${y.toFixed(1)})` }, tile);
    cell.dataset.key = key;
    if (word) tile.append(wordText(word));
    if (hasIcon) {
      const size = word ? 28 : 56;
      tile.append(make('image', { href: picture(type), x: -size / 2, y: word ? 11 : -size / 2, width: size, height: size }));
    }
    if (marks[key]) drawMarks(tile, marks[key], players);
    if (canPick && open) makeButton(cell, key, { words: view.words, pressed: key === myKey, onPick });
    return cell;
  });
  svg.replaceChildren(jungle, shore, ...cells);
  if (focused) svg.querySelector(`[data-key="${focused}"][tabindex]`)?.focus();
}

function isNeighbor(a, b) {
  const [[q1, r1], [q2, r2]] = [a, b].map((k) => k.split(',').map(Number));
  return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(q1 + r1 - q2 - r2)) === 1;
}
