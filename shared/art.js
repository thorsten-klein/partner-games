// Our own small pictures, so they look the same on each device.
// Texts name them like :apple:. The list is in art-list.js.
//
// A picture is a list of shapes on a field of 64 x 64. Each shape is one word:
//   ro32,32,10       red circle: x, y, radius. Four numbers make an ellipse.
//   rb8,8,20,10,3    red box: x, y, width, height, round corners
//   rpM8,8L20,20Z    red area from a path
//   rl4:M8,8L20,20   red line, 4 wide
//   &cat             another picture, or &cat@x,y,scale,turn to place it
// Small letters are light colors, big letters dark ones. x is the text color.
import { LIST } from './art-list.js';

const COLORS = {
  k: '#2b2a33', w: '#ffffff', r: '#e5484d', R: '#a3262f', o: '#f28c38', O: '#c4601c', y: '#ffcf40', Y: '#e0a52e',
  g: '#57b36a', G: '#2f7d4a', b: '#4aa3e0', B: '#2a5fa5', p: '#f7a1b5', P: '#8d5fd0', n: '#a56a3f', N: '#653c22',
  s: '#f6c79c', S: '#c98d5e', t: '#e4bd86', c: '#fff1d6', a: '#a9b4bf', A: '#66727f', l: '#dfe6ea', u: '#bfe4f5',
  m: '#d84a93', T: '#2ca59b', x: 'currentColor',
};
const PARTS = new Map(LIST.trim().split('\n').map((line) => {
  const [name, ...shapes] = line.trim().split(' ');
  return [name, shapes];
}));
export const hasArt = (name) => PARTS.has(name);
export const artNames = () => [...PARTS.keys()];
export const shapesOf = (name) => PARTS.get(name) ?? [];

const known = new Map();
function inside(name) {
  if (!known.has(name)) known.set(name, PARTS.get(name).map(shape).join(''));
  return known.get(name);
}
function shape(word) {
  if (word[0] === '&') {
    const [name, place] = word.slice(1).split('@');
    if (!place) return inside(name);
    const [x, y, scale = 1, turn = 0] = place.split(',');
    return `<g transform="translate(${x} ${y})rotate(${turn})scale(${scale})translate(-32 -32)">${inside(name)}</g>`;
  }
  const color = COLORS[word[0]];
  const rest = word.slice(2);
  const [a, b, c, d, e = 0] = rest.split(',');
  switch (word[1]) {
    case 'o': return d === undefined ? `<circle cx="${a}" cy="${b}" r="${c}" fill="${color}"/>` : `<ellipse cx="${a}" cy="${b}" rx="${c}" ry="${d}" fill="${color}"/>`;
    case 'b': return `<rect x="${a}" y="${b}" width="${c}" height="${d}" rx="${e}" fill="${color}"/>`;
    case 'p': return `<path d="${rest}" fill="${color}"/>`;
    default: {
      const [width, path] = rest.split(':');
      return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
}

export const art = (name) => `<svg class="art" viewBox="0 0 64 64" aria-hidden="true">${inside(name)}</svg>`;

// For use inside another SVG. x and y are the middle.
export const artAt = (name, x, y, size, turn = 0, opacity = 1) =>
  `<g transform="translate(${x} ${y})rotate(${turn})scale(${size / 64})translate(-32 -32)" opacity="${opacity}">${inside(name)}</g>`;

// Turns the names in a text into pictures.
export const withArt = (text) => text.replace(/:([a-z]+):/g, (all, name) => (PARTS.has(name) ? art(name) : all));
// For places that can only show plain text.
export const withoutArt = (text) => text.replace(/ ?:([a-z]+):/g, (all, name) => (PARTS.has(name) ? '' : all));
