// What a computer player sees on the pictures. It knows only what people can see there, too.
import { closeness, fit } from './ideas.js';

const POWER = [1, 0.8, 0.5, 0.3, 0.3, 0.25, 0.3]; // big things count more
// An eye is a list of things with their power, and the main colors.
export const seeDrawing = (names) => ({ things: names.map((name, i) => [name, POWER[i]]), colors: [] });

const eyes = new Map();
// A painted card: first the main things, then the small ones. The words come from the text next to the picture.
export function seeCard(card) {
  if (!eyes.has(card)) {
    eyes.set(card, {
      things: [...card.seen.map((word, i) => [word, Math.max(0.5, 1 - i * 0.12)]), ...card.small.map((word) => [word, 0.35])],
      colors: card.colors,
      painted: true,
    });
  }
  return eyes.get(card);
}

const same = (a, b) => a === b || `${a}s` === b || a === `${b}s`;
const near = (a, b) => Math.max(same(a, b) ? 1.2 : 0, closeness(a, b));
// A painting has many things. Only the best ones count, or each picture would fit to everything.
const best = (values, n) => values.sort((a, b) => b - a).slice(0, n).reduce((sum, v, i) => sum + v / (i + 1), 0);

const fits = new WeakMap();
// How well a picture fits to a card with a person, a place or an item.
export function dreamFit(eye, card) {
  if (!fits.has(eye)) fits.set(eye, new WeakMap());
  const known = fits.get(eye);
  if (!known.has(card)) known.set(card, compare(eye, card));
  return known.get(card);
}

function compare(eye, card) {
  const pairs = card.things.map(([name, a]) => eye.things.map(([thing, b]) => near(thing, name) * a * b));
  if (!eye.painted) return Math.max(0, ...pairs.map((list) => list.reduce((sum, v) => sum + v, 0)));
  const colors = eye.colors.filter((color) => card.colors.includes(color)).length / Math.max(1, Math.min(eye.colors.length, card.colors.length));
  return best(pairs.map((list) => Math.max(0, ...list)), 3) + colors * 0.2;
}

// How well it fits to a text of a player.
export function dreamText(eye, text) {
  const words = String(text).toLowerCase().split(/[^\p{L}]+/u);
  const values = eye.things.map(([thing, power]) => Math.max(fit(text, [thing]), words.some((word) => same(word, thing)) ? 1.2 : 0) * power);
  if (eye.painted) eye.things.forEach(([, power], i) => { if (power < 0.5) values[i] *= 0.5; }); // a story is about the main things
  return eye.painted ? best(values, 3) : values.reduce((sum, v) => sum + v, 0);
}
