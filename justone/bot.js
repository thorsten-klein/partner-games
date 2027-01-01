// Just One: a clue should help, but not be the first idea of everybody.
import { closeness, languageOf, vocabulary } from '../shared/ideas.js';
import { asIs, isBot, leads, weighted } from '../shared/bot-team.js';
import { cluesEach, plain } from './rules.js';

const near = (a, b) => a.length > 3 && Math.abs(a.length - b.length) < 2
  && [...a].filter((c, i) => c !== b[i]).length <= 1;

function pickNumber(view, random) {
  const free = [0, 1, 2, 3, 4].filter((n) => !view.banned.includes(n));
  return { action: { t: 'pick', n: free[Math.floor(random() * free.length)] } };
}

function writeClue(view, me, random) {
  const mine = view.clues.filter((c) => c.by === me).map((c) => plain(c.text));
  if (mine.length >= cluesEach(view)) return null;
  const target = plain(view.word);
  const list = vocabulary(languageOf(view.card)).map((word) => ({ word, fit: closeness(word, view.word), key: plain(word) }))
    .filter((c) => !c.key.includes(target) && !target.includes(c.key) && !mine.includes(c.key))
    .sort((a, b) => b.fit - a.fit).slice(0, 6 + (view.players.length - 1) * 2).filter((c, i) => c.fit > 0.3 || i < 3);
  // Equal clues are lost, so I do not always take the best one.
  return { action: { t: 'write', text: weighted(list, (c) => c.fit + 0.05, random).word } };
}

function guessWord(view) {
  const texts = view.clues.map((c) => c.text);
  const used = texts.map(plain);
  const list = vocabulary(languageOf(texts)).filter((w) => !used.some((u) => u.includes(plain(w)) || plain(w).includes(u)))
    .map((word) => {
      const fits = texts.map((t) => closeness(t, word));
      return { word, value: fits.reduce((n, f) => n + Math.min(f, 1.2), 0) + fits.filter(Boolean).length * 0.4 };
    }).sort((a, b) => b.value - a.value);
  const [a, b] = list;
  if (!texts.length || a.value < 0.9) return { action: { t: 'pass' }, say: ['These clues do not lead me to one word. I pass.'] };
  return {
    action: { t: 'guess', text: a.word },
    say: a.value - b.value < 0.1 ? ['I had to decide between {0} and {1}, and had a 50:50 chance. I decided for {0}.', asIs(a.word), asIs(b.word)] : null,
  };
}

const onlyTypo = (view) => view.outcome === 'wrong' && !isBot(view.guesser) && near(plain(view.guess), plain(view.word));

export function think(view, me, { random }) {
  if (!view.players.includes(me)) return null;
  if (me === view.guesser) {
    if (view.phase === 'pick') return pickNumber(view, random);
    return view.phase === 'guess' ? guessWord(view) : null;
  }
  if (view.phase === 'write') return writeClue(view, me, random);
  if (!leads(me, view.players.filter((id) => id !== view.guesser))) return null;
  if (view.phase === 'compare') return { action: { t: 'show' } };
  return view.phase === 'result' && onlyTypo(view) ? { action: { t: 'accept' }, say: ['That is only a typing error. It counts.'] } : null;
}
