// Hanabi: a computer player only plays a card if it must fit.
// It works out what its own cards can be from clues and from all cards it sees.
import { COLORS, COPIES, MAX_CLUES, narrow, touches } from './rules.js';

const isBot = (id) => id.startsWith('bot-');
const key = (color, number) => `${color}${number}`;

export function think(view, me, { random, nameOf }) {
  if (view.over || view.players[view.turn] !== me) return null;
  const { fires, clues } = view;
  const others = [1, 2, 3, 4].map((i) => view.players[(view.turn + i) % view.players.length])
    .filter((id, i, all) => id !== me && all.indexOf(id) === i);

  // ---- What is still possible ----
  const gone = {};
  const count = (map, card) => { map[key(card.color, card.number)] = (map[key(card.color, card.number)] ?? 0) + 1; };
  for (const card of view.trash) count(gone, card);
  const seen = { ...gone };
  for (const color of Object.keys(fires)) for (let n = 1; n <= fires[color]; n++) count(seen, { color, number: n });
  for (const id of others) for (const card of view.hands[id]) count(seen, card);
  const next = (card) => fires[card.color] === card.number - 1;
  // Useless: already there, or a card below it is lost.
  const useless = (card) => card.number <= fires[card.color]
    || [1, 2, 3, 4].some((n) => n < card.number && n > fires[card.color] && (gone[key(card.color, n)] ?? 0) >= COPIES[n]);
  const lastOne = (card) => !useless(card) && (gone[key(card.color, card.number)] ?? 0) === COPIES[card.number] - 1;
  const options = (card, extra = {}) => card.colors.flatMap((color) => card.numbers.map((number) => ({ color, number })))
    .filter((c) => (seen[key(c.color, c.number)] ?? 0) - (extra[key(c.color, c.number)] ?? 0) < COPIES[c.number]);

  // ---- Play ----
  const mine = view.hands[me].map((card) => ({ card, can: options(card) }));
  const safe = mine.filter(({ can }) => can.length && can.every(next));
  if (safe.length) {
    // The lowest card first. It opens the way for others.
    const pick = safe.sort((a, b) => Math.min(...a.can.map((c) => c.number)) - Math.min(...b.can.map((c) => c.number)))[0];
    return { action: { t: 'play', card: pick.card.id }, say: ['This card must fit. My clues leave no other choice.'] };
  }
  // Computer players only point at a single card if it can be played.
  const { news } = view;
  const told = view.players.length && (news?.type === 'clue' && news.to === me && news.cards.length === 1 && isBot(news.by))
    ? mine.find(({ card }) => card.id === news.cards[0]) : null;
  if (told && told.can.some(next) && !told.can.every(useless) && !(news.kind === 'number' && news.value === 5)) {
    return { action: { t: 'play', card: told.card.id }, say: ['{0} pointed at just this card. That means: play it.', nameOf(news.by)] };
  }

  // ---- Clues ----
  const sure = (card) => { const can = options(card, { [key(card.color, card.number)]: 1 }); return can.length && can.every(next); };
  const oldest = (hand) => [...hand].reverse().find((card) => !card.hinted);
  const ideas = [];
  if (clues) {
    others.forEach((to, distance) => {
      const hand = view.hands[to];
      const known = hand.some(sure);
      for (const kind of ['color', 'number']) {
        for (const value of kind === 'color' ? COLORS : [1, 2, 3, 4, 5]) {
          const hits = hand.filter((card) => touches(card, kind, value));
          if (!hits.length) continue;
          const list = `${kind}s`;
          const after = hits.map((card) => ({ ...card, [list]: narrow(card, kind, value, true) }));
          const newSure = after.filter((card, i) => sure(card) && !sure(hits[i]) && next(card)).length;
          const one = hits.length === 1 && next(hits[0]) && !sure(hits[0]) && isBot(to);
          // A single card that does not fit would be misread by a computer player.
          const wrong = hits.length === 1 && !next(hits[0]) && isBot(to) && value !== 5
            && options(after[0]).some(next);
          const risk = !known && oldest(hand);
          const save = risk && hits.includes(risk) && lastOne(risk) ? 1 : 0;
          const fresh = hits.filter((card) => !card.hinted && !useless(card)).length;
          if (wrong) continue;
          ideas.push({
            to, kind, value, hits, newSure, save, value2: newSure * 10 + (one ? 9 : 0) + save * (distance === 0 ? 8 : 3) + fresh * 0.6 - distance * 0.4 - (known && !newSure ? 3 : 0),
          });
        }
      }
    });
  }
  ideas.sort((a, b) => b.value2 - a.value2);
  const clue = ideas[0];
  const give = (say) => ({ action: { t: 'clue', to: clue.to, kind: clue.kind, value: clue.value }, say });
  if (clue && clue.value2 >= 5) {
    return give(clue.save && !clue.newSure ? ['{0}, please keep this card. It is the last one of its kind.', nameOf(clue.to)]
      : ['{0}, this helps you to play a card.', nameOf(clue.to)]);
  }

  // ---- Discard ----
  if (clues < MAX_CLUES) {
    const trash = mine.find(({ can }) => can.length && can.every(useless));
    if (trash) return { action: { t: 'discard', card: trash.card.id }, say: ['We do not need this card any more.'] };
    if (clue && clues > 3 && clue.value2 > 1.5) return give(['Nothing to play for me, so I give you a clue.']);
    // The chance to lose a last copy, card by card. The oldest wins a tie.
    const danger = ({ card, can }) => can.filter(lastOne).length / Math.max(1, can.length) + (card.hinted ? 0.35 : 0);
    const drop = [...mine].reverse().sort((a, b) => danger(a) - danger(b))[0];
    const percent = Math.round((drop.can.filter(lastOne).length / Math.max(1, drop.can.length)) * 100);
    if (percent < 40 || !clue) return { action: { t: 'discard', card: drop.card.id }, say: ['I throw away the card that hurts least. The risk is {0} %.', percent] };
  }
  if (clue) return give(['I give a clue, to win time.']);
  return { action: { t: 'discard', card: mine.at(-1).card.id } };
}
