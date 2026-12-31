// Draws the island as SVG.
import { CELLS, isOpenCell } from './rules.js';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 50;

// Simple icons, drawn in a 24 x 24 box.
const ICONS = {
  treasure: 'M6 4h12l4 6-10 11L2 10zM2 10h20M8.5 10 12 20l3.500-10L12 4z',
  water: 'M12 2.500c4 5 6.500 8.200 6.500 11.800a6.500 6.500 0 0 1-13 0C5.500 10.700 8 7.500 12 2.500z',
  trap: 'M2 20h20M3 20 6 6l3 14M9 20l3-16 3 16M15 20l3-14 3 14',
  curse: 'M5 16.500C3.500 15 3 13 3 11a9 8.500 0 0 1 18 0c0 2-.500 4-2 5.500l-2 .500v4H7v-4zM8 10v3M16 10v3M12 14v2',
  amulet: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4.200 4.200l2 2M17.800 17.800l2 2M19.800 4.200l-2 2M6.200 17.800l-2 2',
  exit: 'M2 16h20l-3 5H5zM12 14V3l7 9h-7M10 12H5l5-6z',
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
  return make('svg', { viewBox: '0 0 24 24', class: `icon ${type}`, 'aria-hidden': 'true', ...attrs },
    make('path', { d: ICONS[type] }));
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
  const size = Math.min(17, 128 / longest);
  const text = make('text', { class: 'word', 'font-size': size.toFixed(1) });
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * size + size * 0.35;
    text.append(Object.assign(make('tspan', { x: 0, y: y.toFixed(1) }), { textContent: line }));
  });
  return text;
}

export function drawBoard(svg, view, { canPick, myKey, markLabels, onPick }) {
  const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  svg.setAttribute('viewBox', '-280 -307 560 614');
  svg.replaceChildren(...CELLS.map((key) => {
    const [x, y] = center(key);
    const word = view.words[key];
    const type = view.map[key];
    const hasIcon = type && type !== 'empty';
    const open = isOpenCell(view.words, key);
    const pickable = canPick && open;
    const classes = ['cell', word ? 'explored' : open ? 'open' : 'far'];
    if (hasIcon) classes.push('known', type);
    if (key === myKey) classes.push('mine');
    if (key === view.last?.key) classes.push('last');

    const cell = make('g', { class: classes.join(' '), transform: `translate(${x} ${y.toFixed(1)})` },
      make('polygon', { points: hexPoints(SIZE - 1.5) }));
    cell.dataset.key = key;
    if (word) cell.append(wordText(word));
    if (hasIcon) {
      const size = word ? 20 : 38;
      cell.append(icon(type, { x: -size / 2, y: word ? 17 : -size / 2, width: size, height: size }));
    }
    const names = markLabels[key];
    if (names) {
      const label = make('text', { class: 'mark', y: hasIcon ? 36 : 5 });
      label.textContent = names.length > 2 ? `${names.length} votes` : names.map((n) => n.slice(0, 6)).join(' ');
      cell.append(label);
    }
    if (pickable) {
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
  }));
  if (focused) svg.querySelector(`[data-key="${focused}"][tabindex]`)?.focus();
}

function isNeighbor(a, b) {
  const [[q1, r1], [q2, r2]] = [a, b].map((k) => k.split(',').map(Number));
  return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(q1 + r1 - q2 - r2)) === 1;
}
