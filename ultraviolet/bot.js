// Ultraviolet: a computer player draws four small pictures, one for each part of the
// sentence. It reads other drawings by comparing their lines with pictures it knows.
import { outline } from '../shared/outline.js';
import { isBot } from '../shared/bot-team.js';
import { SENTENCES } from './sentences.js';

// One picture for each card, in the order of sentences.js.
const PICTURES = [
  'wizard astronaut penguin stethoscope swords granny snowman robot crown clown shark octopus vampire target baby dino mermaid parcel rooster masks giraffe ghost santa bone hedgehog lightning spider wing shield cat snail star elephant plaster cook frog',
  'spade love juggler cutlery horse palette basketball thief heart soap ladder scissors carrot football basket ring campfire thought camera chair rope hammer runner icecream drop bomb scales alarmclock shirt dancer knife door lifter trumpet dress paw',
  'mammoth ant fire beard ice wing broken finish icecream boom circle bang sleep garlic plaster diamond frame dice bubbles cactus sun turn snake beer muscle crown needle beardman flashlight bell arrow pig skull curlywoman question twins',
  'volcano cake bicycle toilet cactus umbrella guitar tractor snowflake hotdog piano rocket banana moustache castle shoe phone mushroom whale balloon bed clock egg trumpet tree fish car tophat bathtub pizza skull cow moon lamp gift snake',
].map((text) => text.split(' '));
PICTURES[2][7] = 'zebra';

// Pictures that are not in our list are drawn by hand here, on 64 x 64.
const OWN = {
  zebra: [[[6, 12], [58, 12]], [[6, 24], [58, 24]], [[6, 36], [58, 36]], [[6, 48], [58, 48]]],
  moustache: [[[32, 30], [22, 26], [12, 32], [4, 26], [10, 42], [24, 42], [32, 34], [40, 42], [54, 42], [60, 26], [52, 32], [42, 26], [32, 30]]],
};
const lines = (name) => OWN[name] ?? outline(name);

// Four fields: who and does on top, how and what below.
const place = (part) => [[40, 40], [530, 40], [40, 530], [530, 530]][part];

function drawing(picks, cards) {
  return picks.flatMap((n, part) => {
    const [x, y] = place(part);
    return lines(cards[part][n]).map((line) => line.flatMap(([a, b]) => [Math.round(x + a * 6.6), Math.round(y + b * 6.6)].map((v) => Math.max(0, Math.min(1000, v)))));
  });
}

// Dots along the lines, on a grid of 16 x 16, moved and scaled to fit.
function grid(list) {
  const dots = list.flatMap((line) => line.slice(1).flatMap(([x, y], i) => {
    const [a, b] = line[i];
    const steps = Math.max(1, Math.min(40, Math.ceil(Math.hypot(x - a, y - b) / 2)));
    return Array.from({ length: steps }, (_, s) => [a + ((x - a) * s) / steps, b + ((y - b) * s) / steps]);
  }));
  if (!dots.length) return new Map();
  const [xs, ys] = [dots.map((d) => d[0]), dots.map((d) => d[1])];
  const [left, top] = [xs.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.min(a, b))];
  const size = Math.max(1, xs.reduce((a, b) => Math.max(a, b)) - left, ys.reduce((a, b) => Math.max(a, b)) - top);
  const map = new Map();
  for (const [x, y] of dots) {
    const key = Math.min(15, Math.floor(((x - left) / size) * 16)) * 16 + Math.min(15, Math.floor(((y - top) / size) * 16));
    map.set(key, 1);
  }
  return map;
}

function alike(a, b) {
  let both = 0;
  for (const key of a.keys()) if (b.has(key)) both += 1;
  return both / Math.sqrt(a.size * b.size || 1);
}

// The cards on the table, as pictures.
const cardsOf = (view) => view.rows.map((row, part) => row.map((text) => PICTURES[part][SENTENCES[view.lang][part].findIndex((c) => c.text === text)]));

function guess(view) {
  const cards = cardsOf(view);
  const strokes = view.drawing.lines.map((line) => Array.from({ length: line.length / 2 }, (_, i) => [line[i * 2], line[i * 2 + 1]])).filter((l) => l.length > 1);
  return cards.map((row, part) => {
    const [x, y] = place(part);
    const here = grid(strokes.filter((line) => { const [a, b] = line[Math.floor(line.length / 2)]; return a >= x - 40 && a < x + 450 && b >= y - 40 && b < y + 450; }));
    const all = grid(strokes);
    const rated = row.map((name, n) => { const mine = grid(lines(name)); return { n, value: Math.max(alike(here, mine), alike(all, mine)) }; }).sort((a, b) => b.value - a.value);
    return { n: rated[0].n, sure: rated[0].value > 0.6 };
  });
}

export function think(view, me, { memory, now }) {
  if (!view.players.includes(me)) return null;
  if (view.phase === 'draw' && view.mine && !view.done.includes(me)) {
    // I draw fast. But the first one starts the timer, so people get time.
    const people = view.players.filter((id) => !isBot(id));
    if (memory.round !== view.round) Object.assign(memory, { round: view.round, at: now + (people.length ? 120000 : 3000) });
    if (!people.some((id) => view.done.includes(id)) && memory.at > now) return { wait: Math.min(memory.at - now, 5000) };
    return { action: { t: 'done', lines: drawing(view.mine.picks, cardsOf(view)), one: false } };
  }
  if (view.phase === 'guess' && me !== view.artist && !view.myGuess) {
    const parts = guess(view);
    const sure = parts.filter((p) => p.sure).length;
    return { action: { t: 'guess', guess: parts.map((p) => p.n) }, say: sure < 2 ? ['This drawing is hard to read for me. I had to guess {0} of 4 parts.', 4 - sure] : null };
  }
  return null;
}
