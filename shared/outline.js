// Turns our pictures into simple lines, so a computer player can draw them.
import { shapesOf } from './art.js';

const curve = (points, t) => {
  let list = points;
  while (list.length > 1) list = list.slice(1).map(([x, y], i) => [list[i][0] + (x - list[i][0]) * t, list[i][1] + (y - list[i][1]) * t]);
  return list[0];
};
const round = (x, y, rx, ry) => Array.from({ length: 17 }, (_, i) => [x + rx * Math.cos((i * Math.PI) / 8), y + ry * Math.sin((i * Math.PI) / 8)]);

// Lines of an SVG path. Arcs become straight lines, that is good enough here.
export function linesOf(path) {
  const lines = [];
  let [x, y, line] = [0, 0, null];
  let last = null; // control point before
  for (const [, command, numbers] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = (numbers.match(/-?\d+(?:\.\d+)?|-?\.\d+/g) ?? []).map(Number);
    const big = command === command.toUpperCase();
    const kind = command.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[kind];
    if (kind === 'Z') { if (line) { line.push([...line[0]]); [x, y] = line[0]; } last = null; continue; }
    for (let i = 0; i + size <= n.length; i += size) {
      const part = n.slice(i, i + size);
      const at = (k) => [part[k] + (big ? 0 : x), part[k + 1] + (big ? 0 : y)];
      let end;
      if (kind === 'H') end = [part[0] + (big ? 0 : x), y];
      else if (kind === 'V') end = [x, part[0] + (big ? 0 : y)];
      else end = at(size - 2);
      if (kind === 'M' && i === 0) { line = [end]; lines.push(line); last = null; } else if ('CSQT'.includes(kind)) {
        const mirror = last ? [2 * x - last[0], 2 * y - last[1]] : [x, y];
        const middle = { C: () => [at(0), at(2)], S: () => [mirror, at(0)], Q: () => [at(0)], T: () => [mirror] }[kind]();
        for (let s = 1; s <= 6; s++) line.push(curve([[x, y], ...middle, end], s / 6));
        last = middle.at(-1);
      } else { line.push(end); last = null; }
      [x, y] = end;
    }
  }
  return lines;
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
