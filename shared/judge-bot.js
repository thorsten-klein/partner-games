// Computer players for Dark Cards and Meme Cards. They look for lines that fit
// to the prompt. What is funny is a matter of taste, so luck plays a part too.
import { asIs } from './bot-team.js';
import { fit } from './ideas.js';

// `wordsOf(prompt)` lists what the prompt is about.
export function judgeBot(wordsOf) {
  const rate = (view, text, random) => Math.min(2, fit(text, wordsOf(view.prompt))) + random() * 0.8;
  return function think(view, me, { random }) {
    if (!view.players.includes(me)) return null;
    if (view.phase === 'play' && me !== view.judge && !view.mine) {
      const cards = view.hand.map((card) => ({ card, value: rate(view, card, random) })).sort((a, b) => b.value - a.value);
      return { action: { t: 'hand', cards: cards.slice(0, view.prompt.pick).map((c) => c.card) } };
    }
    if (view.phase === 'judge' && me === view.judge) {
      const [a, b] = view.entries.map((e, i) => ({ i, value: rate(view, e.cards.join(' '), random), text: e.cards.join(' / ') })).sort((x, y) => y.value - x.value);
      return { action: { t: 'win', i: a.i }, say: b && a.value - b.value < 0.15 ? ['A close call! “{0}” was almost as good.', asIs(b.text)] : null };
    }
    return null;
  };
}
