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

// [highlight, midtone, shadow, contour]
const SHADES = {
  k: ['#484654', '#2b2a33', '#16151c', '#0e0d12'],
  w: ['#ffffff', '#f8fafc', '#dfe7ee', '#aebbc7'],
  r: ['#ff7578', '#e5484d', '#b8252d', '#7d161c'],
  R: ['#cc3b46', '#a3262f', '#73141c', '#4d0b10'],
  o: ['#ffb366', '#f28c38', '#cc6418', '#8c3f08'],
  O: ['#e37c34', '#c4601c', '#8f3f0c', '#5e2705'],
  y: ['#ffe875', '#ffcf40', '#e0a216', '#9e6c08'],
  Y: ['#f5c249', '#e0a52e', '#ad7612', '#734c07'],
  g: ['#80d98e', '#57b36a', '#358747', '#1f592c'],
  G: ['#49a368', '#2f7d4a', '#1b542f', '#10361d'],
  b: ['#7ac4f7', '#4aa3e0', '#2476b5', '#154c78'],
  B: ['#4682cc', '#2a5fa5', '#183f75', '#0d264a'],
  p: ['#ffc4d2', '#f7a1b5', '#d4728a', '#964559'],
  P: ['#b185f2', '#8d5fd0', '#6337a3', '#3f1f70'],
  n: ['#c78a5c', '#a56a3f', '#7a4925', '#4f2d14'],
  N: ['#8a5736', '#653c22', '#422411', '#291508'],
  s: ['#ffe0bf', '#f6c79c', '#d99e6c', '#9c683e'],
  S: ['#e3aa7b', '#c98d5e', '#9c653b', '#694021'],
  t: ['#f7d6a3', '#e4bd86', '#bd9259', '#825f32'],
  c: ['#fffaf0', '#fff1d6', '#e6cfa3', '#ab9268'],
  a: ['#cad4de', '#a9b4bf', '#7f8c99', '#535e69'],
  A: ['#8693a1', '#66727f', '#454f59', '#2a3138'],
  l: ['#f4f8fa', '#dfe6ea', '#bac6cf', '#83919c'],
  u: ['#e0f4ff', '#bfe4f5', '#8bc2de', '#558ba6'],
  m: ['#f573b4', '#d84a93', '#a62869', '#6e1443'],
  T: ['#4fd1c5', '#2ca59b', '#17756e', '#0c4a45'],
};

const PARTS = new Map(LIST.trim().split('\n').map((line) => {
  const [name, ...shapes] = line.trim().split(' ');
  return [name, shapes];
}));
// Painted symbols are small pictures: :pafood: is paleo/art/icon-food.webp.
const PAINTED = new Map();
const paint = (prefix, names, file) => names.split(' ').forEach((name) => PAINTED.set(prefix + name, `./${file}${name}.webp`));
paint('', 'apple arrow bank bomb clubs coffee cross diamond dice down eye frame fwblue fwgreen fwrainbow fwred fwwhite fwyellow goldstar hand heart idea love minus numbers palette plane question radio scales siren skull spade suitblue suitgreen suitpink suitrocket suitsub suityellow thumb tick ttgreen ttorange ttpink ttpurple turn up vault wildcard', 'shared/symbols/');
paint('pa', 'food wood stone fur might sense craft paint person dream idea heal tools heart wound skull moon sleep danger tribe grain trap glass egg guard friendly angry beast saved help', 'paleo/art/icon-');
paint('pa', 'torch axe spear charm bow lamp needle raft hatchet', 'paleo/art/tool-');
paint('ta', 'dates salt pepper gold star robber swords scales', 'targi/art/icon-');
paint('ta', 'well camel oasis targia camp', 'targi/art/tribe-');
paint('ds', 'fish kelp shell sonar', 'deepsea/art/');

export const hasArt = (name) => PARTS.has(name) || PAINTED.has(name);
export const artNames = () => [...PARTS.keys()];
export const shapesOf = (name) => PARTS.get(name) ?? [];

function gradientOf(k, hi, mid, lo) {
  return `<linearGradient id="ag-${k}" x1=".15" y1=".08" x2=".85" y2=".95"><stop offset="0" stop-color="${hi}"/><stop offset=".52" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>`;
}

const DEFS = `<defs>${Object.entries(SHADES).map(([k, [hi, mid, lo]]) =>
  gradientOf(k, hi, mid, lo)).join('')}</defs>`;

const known = new Map();

function inside(name) {
  if (!known.has(name)) known.set(name, PARTS.get(name).map(shape).join(''));
  return known.get(name);
}

function fillAttr(key) {
  if (key === 'x') return 'fill="currentColor"';
  const contour = SHADES[key][3];
  return `fill="url(#ag-${key})" stroke="${contour}" stroke-width="1.1" stroke-linejoin="round"`;
}

function strokeColor(key) {
  return key === 'x' ? 'currentColor' : SHADES[key][1];
}

function shape(word) {
  if (word[0] === '&') {
    const [name, place] = word.slice(1).split('@');
    if (!place) return inside(name);
    const [x, y, scale = 1, turn = 0] = place.split(',');
    return `<g transform="translate(${x} ${y})rotate(${turn})scale(${scale})translate(-32 -32)">${inside(name)}</g>`;
  }
  const key = word[0];
  const rest = word.slice(2);
  const [a, b, c, d, e = 0] = rest.split(',');
  switch (word[1]) {
    case 'o': return d === undefined
      ? `<circle cx="${a}" cy="${b}" r="${c}" ${fillAttr(key)}/>`
      : `<ellipse cx="${a}" cy="${b}" rx="${c}" ry="${d}" ${fillAttr(key)}/>`;
    case 'b': return `<rect x="${a}" y="${b}" width="${c}" height="${d}" rx="${e}" ${fillAttr(key)}/>`;
    case 'p': return `<path d="${rest}" ${fillAttr(key)}/>`;
    default: {
      const [width, path] = rest.split(':');
      return `<path d="${path}" fill="none" stroke="${strokeColor(key)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
}

export const art = (name) => PAINTED.has(name) ? `<img class="art" src="${PAINTED.get(name)}" alt draggable="false">` : `<svg class="art" viewBox="0 0 64 64" aria-hidden="true">${DEFS}${inside(name)}</svg>`;

// For use inside another SVG. x and y are the middle.
export const artAt = (name, x, y, size, turn = 0, opacity = 1) =>
  `<g transform="translate(${x} ${y})rotate(${turn})scale(${size / 64})translate(-32 -32)" opacity="${opacity}">${DEFS}${inside(name)}</g>`;

// Turns the names in a text into pictures.
export const withArt = (text) => text.replace(/:([a-z]+):/g, (all, name) => (hasArt(name) ? art(name) : all));
// For places that can only show plain text.
export const withoutArt = (text) => text.replace(/ ?:([a-z]+):/g, (all, name) => (hasArt(name) ? '' : all));
