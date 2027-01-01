// Turns our pictures into simple lines, so a computer player can draw them.
import { shapesOf } from './art.js';

const curve = (points, t) => {
  let list = points;
  while (list.length > 1) list = list.slice(1).map(([x, y], i) => [list[i][0] + (x - list[i][0]) * t, list[i][1] + (y - list[i][1]) * t]);
  return list[0];
};
const round = (x, y, rx, ry) => Array.from({ length: 17 }, (_, i) => [x + rx * Math.cos((i * Math.PI) / 8), y + ry * Math.sin((i * Math.PI) / 8)]);

const SIZES = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }; // numbers that one step needs

// The pen: where it is, its line, and the control point before.
function closeLine(pen) {
  if (pen.line) {
    pen.line.push([...pen.line[0]]);
    [pen.x, pen.y] = pen.line[0];
  }
  pen.last = null;
}

// `at` gives a point of this step. Small letters count from where the pen is.
function endOf(kind, part, at, { x, y }, big) {
  if (kind === 'H') return [part[0] + (big ? 0 : x), y];
  if (kind === 'V') return [x, part[0] + (big ? 0 : y)];
  return at(part.length - 2);
}

function curveTo(pen, kind, at, end) {
  const { x, y, last } = pen;
  const mirror = last ? [2 * x - last[0], 2 * y - last[1]] : [x, y];
  const middle = { C: () => [at(0), at(2)], S: () => [mirror, at(0)], Q: () => [at(0)], T: () => [mirror] }[kind]();
  for (let s = 1; s <= 6; s++) pen.line.push(curve([[x, y], ...middle, end], s / 6));
  pen.last = middle.at(-1);
}

function drawStep(pen, kind, part, { big, first }) {
  const at = (k) => [part[k] + (big ? 0 : pen.x), part[k + 1] + (big ? 0 : pen.y)];
  const end = endOf(kind, part, at, pen, big);
  if ('CSQT'.includes(kind)) curveTo(pen, kind, at, end);
  else {
    if (kind === 'M' && first) { pen.line = []; pen.lines.push(pen.line); }
    pen.line.push(end);
    pen.last = null;
  }
  [pen.x, pen.y] = end;
}

// Lines of an SVG path. Arcs become straight lines, that is good enough here.
export function linesOf(path) {
  const pen = { lines: [], line: null, x: 0, y: 0, last: null };
  for (const [, command, numbers] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = (numbers.match(/-?\d+(?:\.\d+)?|-?\.\d+/g) ?? []).map(Number);
    const kind = command.toUpperCase();
    const size = SIZES[kind];
    if (kind === 'Z') closeLine(pen);
    else for (let i = 0; i + size <= n.length; i += size) drawStep(pen, kind, n.slice(i, i + size), { big: command === kind, first: i === 0 });
  }
  return pen.lines;
}

const known = new Map();
// All lines of a picture on a field of 64 x 64.
export function outline(name) {
  if (known.has(name)) return known.get(name);
  const lines = shapesOf(name).flatMap((word) => {
    if (word.startsWith('&')) {
      const [other, place] = word.slice(1).split('@');
      if (!place) return outline(other);
      const [px, py, scale = 1, turn = 0] = place.split(',').map(Number);
      const [cos, sin] = [Math.cos((turn * Math.PI) / 180) * scale, Math.sin((turn * Math.PI) / 180) * scale];
      return outline(other).map((line) => line.map(([x, y]) => [px + (x - 32) * cos - (y - 32) * sin, py + (x - 32) * sin + (y - 32) * cos]));
    }
    const rest = word.slice(2);
    const [a, b, c, d] = rest.split(',').map(Number);
    if (word[1] === 'o') return [round(a, b, c, d || c)];
    if (word[1] === 'b') return [[[a, b], [a + c, b], [a + c, b + d], [a, b + d], [a, b]]];
    return linesOf(word[1] === 'p' ? rest : rest.slice(rest.indexOf(':') + 1));
  });
  known.set(name, lines);
  return lines;
}
