// Belratti: a computer player asks itself which pictures belong together.
import { closeness } from '../shared/ideas.js';
import { isBot, leads } from '../shared/bot-team.js';
import { PAINTINGS, colorOfPainting, nameOfPainting } from './paintings.js';

const fit = (card, theme) => closeness(nameOfPainting(card), nameOfPainting(theme))
  + (colorOfPainting(card) === colorOfPainting(theme) ? 0.16 : 0);
const art = (card) => `:${nameOfPainting(card)}:`;
const best = (card, themes) => { const [a, b] = themes.map((t) => fit(card, t)); return b > a ? { theme: 1, value: b, other: a } : { theme: 0, value: a, other: b }; };

function guessValue(p) {
  if (p.answer === true) return 9 + p.value;
  if (p.answer === false) return -9;
  return p.value;
}

const isFree = (view, joker) => !view.used.includes(joker);

// How many of all pictures fit to this theme?
const richness = (t) => Array.from({ length: PAINTINGS }, (_, n) => n).filter((n) => n !== t && fit(n, t) > 0.3).length;

function ask(view, { role, team, boss }) {
  if (!boss) return null;
  const rich = view.themes.map(richness);
  const poor = [0, 1].filter((i) => rich[i] < 8);
  if (role === 'director' && isFree(view, 'themes') && (poor.length || fit(...view.themes) > 0.4)) return { action: { t: 'joker', name: 'themes', which: poor.length ? poor : [1] }, say: ['These themes are hard. I swap them.'] };
  if (role !== (view.master ? 'painter' : 'director')) return null;
  // One mistake loses the round, so small numbers go first.
  if (view.master) return { action: { t: 'ask', count: Math.min(...view.tokens) } };
  const painters = view.players.length - team.length;
  const count = Math.max(3, Math.min(7, Math.round((rich[0] + rich[1]) / 18) + Math.min(2, painters)));
  return { action: { t: 'ask', count } };
}

// All pictures are there. Then only the boss acts.
function give(view, boss) {
  if (!boss) return null;
  if (isFree(view, 'fewer') && view.belratti >= 2) return { action: { t: 'joker', name: 'fewer' }, say: ['One fake less, please.'] };
  return { action: { t: 'give' } };
}

// A joker if the cards of the painters are bad.
function helpHand(view, cards, team) {
  const good = cards.filter((c) => c.value > 0.25).length * team.length;
  if (good >= view.count) return null;
  if (isFree(view, 'hand')) return { action: { t: 'joker', name: 'hand' }, say: ['My pictures do not fit. Let us swap some.'] };
  if (view.count > 3 && isFree(view, 'count')) return { action: { t: 'joker', name: 'count', by: -1 } };
  return null;
}

// Good pictures go first. With a weak one I wait for the others.
function place(view, me, { team, memory, now }, top) {
  const key = `${view.round}/${view.placed[me]}`;
  if (memory.key !== key) {
    const doubt = team.length > 1 ? Math.max(0, 0.9 - top.value) * 6000 : 0;
    Object.assign(memory, { key, at: now + doubt + (team.some((id) => !isBot(id)) ? 5000 : 0) });
  }
  if (memory.at > now) return { wait: memory.at - now };
  return { action: { t: 'place', card: top.card, theme: top.theme }, say: top.value > 0.8 ? ['I have one that fits perfectly.'] : null };
}

function paint(view, me, seat) {
  const { role, team, boss } = seat;
  if (role !== 'painter') return null;
  const cards = view.hand.map((card) => ({ card, ...best(card, view.themes) })).sort((a, b) => (b.value - b.other * 0.4) - (a.value - a.other * 0.4));
  if (view.swapping.includes(me)) return { action: { t: 'swap', cards: cards.filter((c) => c.value < 0.2).map((c) => c.card) } };
  if (view.swapping.length) return null;
  const total = Object.values(view.placed).reduce((a, b) => a + b, 0);
  if (total >= view.count) return give(view, boss);
  const joker = !total && boss ? helpHand(view, cards, team) : null;
  return joker ?? place(view, me, seat, cards[0]);
}

// People decide. I only say what I think, once per round.
function advise(view, me, { team, memory }, { close, last, next, worst }) {
  if (memory.told === view.round || team.find(isBot) !== me) return null;
  memory.told = view.round;
  return { say: close ? ['I am not sure about {0} and {1}. It is a 50:50 chance.', art(last.card), art(next.card)] : ['I think {0} is a fake.', art(worst.card)], wait: 60000 };
}

function judge(view, me, seat) {
  if (seat.role !== 'director') return null;
  const rated = view.table.map((p, i) => ({ i, card: p.card, answer: p.answer, ...best(p.card, view.themes) }))
    .map((p) => ({ ...p, value: guessValue(p) })).sort((a, b) => b.value - a.value);
  const taken = rated.slice(0, view.count);
  const [last, next] = [taken.at(-1), rated[view.count]];
  const close = next && last.value < 9 && last.value - next.value < 0.12;
  if (!seat.boss) return advise(view, me, seat, { close, last, next, worst: rated.at(-1) });
  if (close && isFree(view, 'query')) return { action: { t: 'joker', name: 'query', i: last.i }, say: ['I had to decide between {0} and {1}. So I ask the painters.', art(last.card), art(next.card)] };
  for (const p of rated) {
    const to = taken.includes(p) ? p.theme : null;
    if (view.choice[p.i] !== to) return { action: { t: 'assign', i: p.i, to }, quick: true };
  }
  return { action: { t: 'decide' }, say: close ? ['I had to decide between {0} and {1}, and had a 50:50 chance. I decided for {0}.', art(last.card), art(next.card)] : null };
}

export function think(view, me, { memory, now }) {
  const role = view.roles[me];
  if (!role || ['show', 'over'].includes(view.phase)) return null;
  const team = view.players.filter((id) => view.roles[id] === role);
  const seat = { role, team, boss: leads(me, team), memory, now };
  if (view.phase === 'ask') return ask(view, seat);
  return view.phase === 'paint' ? paint(view, me, seat) : judge(view, me, seat);
}
