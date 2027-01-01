// Codenames Duet: looks for a clue that fits many own agents and nothing else.
import { closeness, languageOf, vocabulary } from '../shared/ideas.js';
import { asIs, isBot, leads } from '../shared/bot-team.js';
import { canGuess, checkClue, guessers, missing, sideOf } from './rules.js';

// Everybody can remember the old clues.
export function watch(view, me, memory) {
  memory.clues ??= [];
  const key = view.clue && `${view.turns}/${view.clue.word}`;
  if (key && memory.clues.at(-1)?.key !== key) memory.clues.push({ key, ...view.clue, giver: view.giver, before: view.found.filter(Boolean).length });
  if (key) memory.clues.at(-1).got = view.guesses;
}

function giveClue(view, random) {
  const key = view.keys[view.side];
  const open = view.words.map((word, i) => ({ word, type: key[i] })).filter((_, i) => canGuess(view, 1 - view.side, i));
  const lang = languageOf(view.words);
  let best = null;
  for (const word of vocabulary(lang)) {
    const list = open.map((o) => ({ ...o, fit: closeness(word, o.word) })).filter((o) => o.fit).sort((a, b) => b.fit - a.fit);
    const wrong = list.find((o) => o.type !== 'a')?.fit ?? 0;
    const killer = list.find((o) => o.type === 'k')?.fit ?? 0;
    // Only count agents that fit clearly better than everything else.
    const good = list.filter((o) => o.type === 'a' && o.fit > wrong + 0.12 && o.fit > 0.25);
    if (!good.length || checkClue(view, word)) continue;
    const value = good.length + Math.min(0.6, good.at(-1).fit - wrong) - killer * 1.5 + random() * 0.05;
    if (!best || value > best.value) best = { word, number: Math.min(9, good.length), value };
  }
  if (best) return best;
  // No clean clue: at least stay away from the killer.
  const rest = vocabulary(lang).filter((w) => !checkClue(view, w)).map((word) => {
    const fits = (type) => Math.max(0, ...open.filter((o) => o.type === type).map((o) => closeness(word, o.word)));
    return { word, number: 1, value: fits('a') - fits('n') * 0.7 - fits('k') * 3 };
  });
  return rest.sort((a, b) => b.value - a.value)[0];
}

function guessWords(a, b, now_, clue) {
  if (!a.fit) return ['I see no word that fits. I have to guess.'];
  if (b && a.fit - b.fit < 0.03) return ['I had to decide between {0} and {1}, and had a 50:50 chance. I decided for {0}.', asIs(a.word), asIs(b.word)];
  if (now_) return ['“{0}” makes me think of {1}.', asIs(clue), asIs(a.word)];
  return ['From the old clues, {0} fits best.', asIs(a.word)];
}

export function think(view, me, { memory, random, nameOf, now }) {
  if (view.side === null || view.phase === 'over') return null;
  const mates = sideOf(view, me);
  if (view.phase === 'clue') {
    if (view.side !== view.giver || !leads(me, mates)) return null;
    const { word, number } = giveClue(view, random);
    return { action: { t: 'clue', word, number } };
  }
  if (!guessers(view).includes(me)) return null;
  const giver = 1 - view.side;
  if (!view.left[giver]) return null;
  const open = view.words.map((word, i) => ({ word, i })).filter(({ i }) => canGuess(view, view.side, i));
  const old = memory.clues?.filter((c) => c.giver === giver && c.got < c.number) ?? [];
  const now_ = view.phase === 'guess' ? view.clue : null;
  const rated = open.map((o) => ({
    ...o,
    fit: (now_ ? closeness(now_.word, o.word) : 0) + Math.max(0, ...old.filter((c) => c.word !== now_?.word).map((c) => closeness(c.word, o.word))) * (now_ ? 0.15 : 1),
  })).sort((a, b) => b.fit - a.fit);
  const [a, b] = rated;
  const mine = view.picks[me];
  const people = mates.filter((id) => !isBot(id));
  const boss = view.decider ? view.decider === me : leads(me, mates);

  if (mine === undefined) {
    if (now_ && view.guesses >= Math.max(1, now_.number)) {
      return boss ? { action: { t: 'stop' }, say: ['We found {0}. I stop here, that is safer.', view.guesses] } : null;
    }
    if (now_ && view.guesses && a.fit < 0.25) return boss ? { action: { t: 'stop' }, say: ['No other word fits well enough. I stop.'] } : null;
    // At the very end a wrong word loses. Let the surer side go first.
    if (view.phase === 'sudden' && a.fit < 0.3) {
      memory.sudden ??= now + 8000;
      if (memory.sudden > now) return { wait: memory.sudden - now };
    }
    const clue = now_?.word ?? '';
    return {
      action: { t: 'pick', i: a.i },
      say: guessWords(a, b, now_, clue),
    };
  }
  if (!missing(view, me, mine).length) return boss ? { action: { t: 'guess', i: mine } } : null;
  // Join the pick of a person on my side.
  const friend = people.find((id) => view.picks[id] !== undefined && view.picks[id] !== mine)
    ?? (mates[0] === me ? undefined : mates.slice(0, 1).find((id) => isBot(id) && !people.length && view.picks[id] !== undefined && view.picks[id] !== mine));
  if (!friend) return null;
  const key = `${view.turns}/${view.guesses}/${view.picks[friend]}`;
  if (memory.join !== key) Object.assign(memory, { join: key, at: now + 2500 });
  if (memory.at > now) return { wait: memory.at - now };
  return { action: { t: 'pick', i: view.picks[friend] }, say: ['OK, I go with {0}.', nameOf(friend)] };
}
