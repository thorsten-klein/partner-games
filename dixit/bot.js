// Dixit: tells a word that is not too clear, and votes for the best match.
import { closeness, vocabulary } from '../shared/ideas.js';
import { dreamText } from '../shared/dream-bot.js';
import { weighted } from '../shared/bot-team.js';
import { lookOf } from './themes/index.js';

function voteWords(a, b) {
  if (a.value < 0.2) return ['No picture reminds me of this. I have to guess.'];
  if (b && a.value - b.value < 0.15) return ['I had to decide between two pictures. It was a 50:50 chance.'];
  return null;
}

export function think(view, me, { random, lang = 'en' }) {
  if (!view.players.includes(me)) return null;
  const { eye } = lookOf(view);
  const teller = me === view.teller;
  if (view.phase === 'tell' && teller) {
    // The perfect word fits to my picture, but not at first sight.
    const ideas = view.hand.flatMap((card) => {
      const [[hero], [thing] = [hero]] = eye(card).things;
      return vocabulary(lang).map((word) => ({ card, word, a: closeness(word, hero), b: closeness(word, thing) }))
        .filter(({ a, b }) => a + b > 0.35 && a < 1.2 && b < 1.2)
        .map((x) => ({ ...x, value: 0.3 + Math.min(x.a, x.b) * 3 }));
    });
    // On a painting with many things, the word must fit to all of it.
    if (eye(view.hand[0]).painted) for (const idea of ideas) idea.value = 0.1 + dreamText(eye(idea.card), idea.word) * 2;
    if (!ideas.length) ideas.push({ card: view.hand[0], word: eye(view.hand[0]).things[0][0], value: 1 });
    // In a team of two, both want to be found. So the clue is clearer.
    const { card, word } = weighted(ideas, (x) => x.value ** (view.race ? 6 : 2), random);
    return { action: { t: 'tell', card, clue: word } };
  }
  if (view.phase === 'hide' && !teller && view.given < view.each) {
    const [best] = view.hand.map((card) => ({ card, value: dreamText(eye(card), view.clue) + random() * 0.1 })).sort((a, b) => b.value - a.value);
    return { action: { t: 'hide', card: best.card } };
  }
  if (view.phase === 'vote' && (view.race || !teller) && view.myVote === null) {
    const [a, b] = view.table.map((c, i) => ({ i, mine: c.mine, value: dreamText(eye(c.card), view.clue) + random() * 0.02 }))
      .filter((c) => !c.mine).sort((x, y) => y.value - x.value);
    return {
      action: { t: 'vote', i: a.i },
      // No details here, the others may still vote.
      say: voteWords(a, b),
    };
  }
  return null;
}
