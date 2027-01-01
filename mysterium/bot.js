import { wrongOf } from './rules.js';
// Mysterium: the ghost thinks how the others will read its pictures.
import { dreamFit } from '../shared/dream-bot.js';
import { lookOf } from './themes/index.js';

const value = ({ eye, cardEye }, vision, step, card) => dreamFit(eye(vision), cardEye(step, card));
const read = (look, visions, step, card) => visions.reduce((n, v) => n + value(look, v, step, card), 0);
const softmax = (values) => { const e = values.map((v) => Math.exp(v * 4)); const sum = e.reduce((a, b) => a + b, 0); return e.map((x) => x / sum); };

// Cards that others have found already are out.
const openCards = (view, one, step) => view.rows[step].filter((card) => !view.cases.some((c) => c !== one && c.step > step && c.answer[step] === card));

export function watch(view, me, memory) {
  memory.wrong ??= {};
  if (view.phase !== 'morning') return;
  view.cases.forEach((c, i) => {
    if (c.guess !== null && !view.right.includes(i)) memory.wrong[`${i}/${c.step}/${c.guess}`] = true;
  });
}

function haunt(view) {
  const look = lookOf(view);
  const list = view.cases.map((one, i) => ({ one, i })).filter(({ one }) => one.step < 3 && !one.given);
  if (!list.length) return null;
  // All pictures for all cases: the best pair first.
  const ideas = list.flatMap(({ one, i }) => {
    const cards = openCards(view, one, one.step);
    const goal = cards.indexOf(one.answer[one.step]);
    const chance = (extra) => softmax(cards.map((c) => read(look, [...one.visions, ...extra], one.step, c)))[goal];
    const single = view.hand.map((v) => ({ i, cards: [v], chance: chance([v]) })).sort((a, b) => b.chance - a.chance);
    const pairs = single.slice(0, 4).flatMap((a, x) => single.slice(x + 1, 4).map((b) => ({ i, cards: [...a.cards, ...b.cards], chance: chance([...a.cards, ...b.cards]) - 0.08 })));
    return [...single, ...pairs];
  }).sort((a, b) => b.chance - a.chance);
  if (ideas[0].chance < 0.3 && view.swaps && view.hour > 1) return { action: { t: 'swap' } };
  return { action: { t: 'give', case: ideas[0].i, cards: ideas[0].cards } };
}

// The ghost: which case can be told best with three pictures?
function tellCulprit(view, look) {
  const fit = (v, step, one) => value(look, v, step, one.answer[step])
    - view.cases.reduce((n, c) => n + (c === one ? 0 : value(look, v, step, c.answer[step]) / view.cases.length), 0);
  const all = view.cases.map((one, i) => {
    const picked = [];
    for (const step of [0, 1, 2]) {
      const list = view.hand.map((v) => ({ v, value: fit(v, step, one) })).sort((a, b) => b.value - a.value);
      picked.push(list.find((x) => !picked.some((p) => p.v === x.v)));
    }
    return { i, cards: picked.map((p) => p.v), value: picked.reduce((n, p) => n + p.value, 0) };
  }).sort((a, b) => b.value - a.value);
  return { action: { t: 'final', case: all[0].i, cards: all[0].cards } };
}

const isOpen = (one, me) => one.by === me && one.step <= 2 && one.given && one.guess === null;

function guessCard(view, me, look, memory) {
  const i = view.cases.findIndex((one) => isOpen(one, me));
  if (i < 0) return null;
  const one = view.cases[i];
  const cards = openCards(view, one, one.step).filter((c) => !wrongOf(one).includes(c) && !memory.wrong?.[`${i}/${one.step}/${c}`]);
  const [a, b] = cards.map((card) => ({ card, value: read(look, one.visions, one.step, card) })).sort((x, y) => y.value - x.value);
  const [first, second] = [a, b].map((x) => x && look.name(one.step, x.card));
  return {
    action: { t: 'guess', case: i, card: a.card },
    say: b && a.value - b.value < 0.12 ? ['I had to decide between {0} and {1}, and had a 50:50 chance. I decided for {0}.', first, second] : ['My pictures remind me of {0}.', first],
  };
}

function vote(view, me, look) {
  if (view.votes[me] !== undefined || !view.cases.some((c) => c.by === me)) return null;
  const [a, b] = view.cases.map((c, i) => ({ i, value: [0, 1, 2].reduce((n, step) => n + read(look, view.culprit.visions, step, c.answer[step]), 0) })).sort((x, y) => y.value - x.value);
  return { action: { t: 'vote', case: a.i }, say: b && a.value - b.value < 0.15 ? ['Two cases fit equally well for me. It was a 50:50 chance.'] : null };
}

export function think(view, me, { memory }) {
  const look = lookOf(view);
  // A ghost is silent, so it never says why.
  if (me === view.ghost) {
    if (view.phase === 'night') return haunt(view);
    return view.phase === 'final' ? tellCulprit(view, look) : null;
  }
  if (view.phase === 'night') return guessCard(view, me, look, memory);
  return view.phase === 'vote' ? vote(view, me, look) : null;
}
