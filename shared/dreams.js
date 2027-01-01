// Dreamlike pictures for Dixit and Mysterium. Each number always gives the same picture.
import { html, pictureAt } from './screen.js';
import { seeded } from './random.js';

export const DREAMS = 160;

const SKIES = [
  ['#1b1446', '#7a4fa3', '#ffb38a'], ['#0b2a4a', '#2f7f9e', '#c9f2d8'], ['#ff9a76', '#ffd3a1', '#fff2cc'], ['#23123f', '#c2447a', '#ffc27a'],
  ['#8fd3f4', '#c7ecff', '#fff6e0'], ['#0a1022', '#233a6b', '#5d7fb8'], ['#3a5f41', '#9bbf73', '#f3efb5'], ['#4a1530', '#a83a4a', '#f2a65a'],
  ['#5a4b8a', '#a998d6', '#ffe3f1'], ['#0f3b3a', '#3d8f7c', '#f7e39c'],
];
const GROUNDS = ['#2b2350', '#24505c', '#a8623b', '#3f6b3c', '#e9d9b8', '#5b2f52', '#dfeaf2', '#1d2b3f'];
const HEROES = 'elephant fox whale owl turtle deer blackcat rabbit lion octopus butterfly dragon peacock wolf dove monkey giraffe bear frog swan wizard mermaid crown juggler astronaut princess robot vampire ghost clown dancer fairy stoneface snowman masks eye heartorgan brain rose mushroom'.split(' ');
const THINGS = 'key candle book balloon umbrella hourglass violin mirror tophat needle clock anchor lantern apple circus carousel kite gem bell compass letter chair door bed coffee dice pawn teddy egg sunflower wineglass gift feather telescope briefcase bicycle piano scales dagger shell'.split(' ');
const FAR = 'castle sailboat volcano tower wheel bank train island ufo tent ruin bridge ship liberty mosque coaster'.split(' ');
const BITS = 'sparkle maple music bird snowflake bubbles blossom goldstar fish wing fire drop leaf bat key dove'.split(' ');

const put = pictureAt;
const LINE = '#ffffffcc';

const known = new Map();

const drawn = (n) => {
  if (!known.has(n)) known.set(n, draw(n));
  return known.get(n);
};
export const dream = (n) => drawn(n).picture;
// What everybody can see on the picture. The first ones are the biggest.
export const inDream = (n) => drawn(n).seen;

function waveLine(i, line) {
  return html`<path d="M-5 ${90 + i * 8}q8-5 16 0t16 0 16 0 16 0 16 0 16 0" fill="none" stroke="${line}" stroke-width="1.2" opacity="${0.7 - i * 0.12}"/>`;
}

function roofTile(i) {
  return html`<path d="M${(i % 6) * 15 + (i > 5 ? 7 : 0)} ${i > 5 ? 103 : 86}h8l${(i % 6) - 2} 17h-9z" fill="#2a2140"/>`;
}

function shelfLine(lx, i, ly) {
  return html`<path d="M${lx - 3 + ((20 - lx + 3) * (i + 1)) / 7} ${ly + 10 + ((82 - ly) * (i + 1)) / 7}h6.500"/>`;
}

function stripeLine(x, i) {
  return html`<path d="M${x} 0V${22 + i * 5}"/>`;
}

// The parts of a dream. `d` has the pictures and places that were picked, and the random numbers.
const LIGHTS = [
  ({ lx, ly, sky }) => html`<circle cx="${lx}" cy="${ly}" r="11" fill="#fff6d6"/><circle cx="${lx + 5}" cy="${ly - 2}" r="10" fill="${sky[0]}"/>`,
  ({ lx, ly }) => html`<circle cx="${lx}" cy="${ly}" r="13" fill="#ffe9a8" opacity=".9"/><circle cx="${lx}" cy="${ly}" r="19" fill="#ffe9a8" opacity=".25"/>`,
  ({ lx, ly, sky }) => html`<path d="M${lx - 16} ${ly}q16-15 32 0q-16 15-32 0z" fill="#fff6e6"/><circle cx="${lx}" cy="${ly}" r="6" fill="${sky[0]}"/><circle cx="${lx + 2}" cy="${ly - 2}" r="1.6" fill="#fff"/>`,
  ({ between }) => Array.from({ length: 16 }, () => html`<circle cx="${between(3, 87)}" cy="${between(3, 55)}" r="${between(0.3, 1)}" fill="#fff"/>`),
];
const LANDS = [
  ({ ground }) => html`<path d="M0 88q22-12 45-3t45-5v40H0z" fill="${ground}"/>`,
  ({ sky }) => html`<rect y="86" width="90" height="34" fill="${sky[1]}"/>${[0, 1, 2, 3].map((i) => waveLine(i, LINE))}`,
  () => html`<path d="M0 86h90v34H0z" fill="#f4eee0"/>${Array.from({ length: 12 }, (_, i) => roofTile(i))}`,
  () => html`<g fill="#ffffffd9"><ellipse cx="14" cy="100" rx="24" ry="13"/><ellipse cx="46" cy="104" rx="26" ry="15"/><ellipse cx="78" cy="99" rx="22" ry="13"/><rect y="104" width="90" height="16"/></g>`,
  ({ ground }) => html`<path d="M20 92h50l-9 13-14 12-12-9z" fill="${ground}"/><ellipse cx="45" cy="92" rx="25" ry="4" fill="#8ccf7e"/>`,
  ({ ground }) => html`<path d="M0 120V112h18v-8h18v-8h18v-8h18v-8h18v40z" fill="${ground}"/>`,
];
// The strange part of the dream.
const TWISTS = [
  ({ far, between }) => put(far, between(20, 70), 46, 24, 180),
  ({ lx, ly }) => html`<g stroke="${LINE}" stroke-width="1.4"><path d="M${lx - 3} ${ly + 10}L20 92M${lx + 3} ${ly + 10}L27 92"/>${[0, 1, 2, 3, 4, 5].map((i) => shelfLine(lx, i, ly))}</g>`,
  ({ thing, between }) => Array.from({ length: 9 }, () => put(thing, between(6, 84), between(8, 74), between(6, 10), between(-60, 60))),
  ({ far, between }) => [put(far, between(16, 74), 62, 16), put(far, between(16, 74), 66, 10)],
  () => html`<path d="M62 86V52a9 9 0 0 1 18 0v34z" fill="#fff3c4"/><path d="M62 86V52a9 9 0 0 1 9-9v43z" fill="#7a3b2a"/>`,
  ({ any }) => html`<g stroke="${LINE}" stroke-width=".7">${[14, 32, 50, 68].map((x, i) => stripeLine(x, i))}</g>${[14, 32, 50, 68].map((x, i) => put(any(THINGS), x, 26 + i * 5, 10))}`,
  ({ lx, ly }) => html`<path d="M45 120C20 100 80 84 40 70S62 48 ${lx} ${ly + 8}" fill="none" stroke="${LINE}" stroke-width="3" stroke-dasharray="1 5" stroke-linecap="round"/>`,
  ({ hero, hx, hy, size }) => [html`<ellipse cx="${hx}" cy="${hy + 24}" rx="26" ry="7" fill="#0006"/>`, put(hero, hx, hy + 34, size * 0.6, 180, 0.35)],
];

// Sometimes the thing is huge, sometimes it is tiny and held up high.
function thingBeside({ random, between, thing, hx }) {
  const side = hx > 45 ? between(12, 22) : between(68, 78);
  return random() < 0.4 ? put(thing, side, between(38, 52), between(22, 28), between(-25, 25))
    : put(thing, side, between(84, 96), between(14, 19), between(-15, 15));
}

// The view is 90 x 120. The order of the random numbers must stay: it makes the picture.
function draw(n) {
  const random = seeded(n * 7919 + 13);
  const between = (a, b) => a + random() * (b - a);
  const any = (list) => list[Math.floor(random() * list.length)];
  const sky = SKIES[n % SKIES.length];
  const d = { random, between, any, sky, ground: any(GROUNDS) };
  // Every hero comes up equally often.
  d.hero = HEROES[n % HEROES.length];
  d.thing = THINGS[(n * 7 + Math.floor(n / 40) * 11) % THINGS.length];
  const parts = [];

  const light = Math.floor(random() * 4);
  [d.lx, d.ly] = [between(18, 72), between(14, 28)];
  parts.push(LIGHTS[light](d));
  const land = Math.floor(random() * 6);
  parts.push(LANDS[land](d));

  const twist = Math.floor(random() * 8);
  d.far = any(FAR);
  [d.hx, d.hy, d.size] = [between(34, 56), between(70, 78), between(34, 44)];
  parts.push(TWISTS[twist](d), put(d.hero, d.hx, d.hy, d.size, between(-8, 8)), thingBeside(d));
  const bit = any(BITS);
  for (let i = 0; i < 5; i++) parts.push(put(bit, between(6, 84), between(30, 110), between(3.5, 7), between(-40, 40)));

  const seen = [d.hero, d.thing, [0, 3].includes(twist) ? d.far : null, bit,
    ['moon', 'sun', 'eye', 'star'][light], { 1: 'ocean', 3: 'cloud' }[land], { 1: 'ladder', 4: 'door' }[twist]].filter(Boolean);
  const picture = html`<svg class="dream" viewBox="0 0 90 120" role="img" aria-label="Dream picture ${n + 1}: ${d.hero} ${d.thing}"><defs><linearGradient id="sky-${n % SKIES.length}" x2="0" y2="1">
    <stop stop-color="${sky[0]}"/><stop offset=".55" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient></defs>
    <rect width="90" height="120" fill="url(#sky-${n % SKIES.length})"/>${parts}</svg>`;
  return { picture, seen };
}
