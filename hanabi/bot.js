// Hanabi: a computer player only plays a card if it must fit.
// It works out what its own cards can be from clues and from all cards it sees.
import { COLORS, COPIES, MAX_CLUES, narrow, touches } from './rules.js';

const isBot = (id) => id.startsWith('bot-');
const key = (color, number) => `${color}${number}`;

const LOW = [1, 2, 3, 4];

// What this player can work out: which cards are gone, and what a card can still be.
function knowledge(view, others) {
  const { fires } = view;
  const gone = {};
  const count = (map, card) => { map[key(card.color, card.number)] = (map[key(card.color, card.number)] ?? 0) + 1; };
  for (const card of view.trash) count(gone, card);
  const seen = { ...gone };
  for (const color of Object.keys(fires)) for (let n = 1; n <= fires[color]; n++) count(seen, { color, number: n });
  for (const id of others) for (const card of view.hands[id]) count(seen, card);
  const next = (card) => fires[card.color] === card.number - 1;
  // Useless: already there, or a card below it is lost.
  const useless = (card) => card.number <= fires[card.color]
    || LOW.some((n) => n < card.number && n > fires[card.color] && (gone[key(card.color, n)] ?? 0) >= COPIES[n]);
  const lastOne = (card) => !useless(card) && (gone[key(card.color, card.number)] ?? 0) === COPIES[card.number] - 1;
  const options = (card, extra = {}) => card.colors.flatMap((color) => card.numbers.map((number) => ({ color, number })))
    .filter((c) => (seen[key(c.color, c.number)] ?? 0) - (extra[key(c.color, c.number)] ?? 0) < COPIES[c.number]);
  // Would the owner of this card know that it fits?
  const sure = (card) => { const can = options(card, { [key(card.color, card.number)]: 1 }); return can.length && can.every(next); };
  return { next, useless, lastOne, options, sure };
}

const lowest = ({ can }) => Math.min(...can.map((c) => c.number));

function playCard(view, me, mine, { next, useless }, nameOf) {
  const safe = mine.filter(({ can }) => can.length && can.every(next));
  if (safe.length) {
    // The lowest card first. It opens the way for others.
    const pick = safe.sort((a, b) => lowest(a) - lowest(b))[0];
    return { action: { t: 'play', card: pick.card.id }, say: ['This card must fit. My clues leave no other choice.'] };
  }
  // Computer players only point at a single card if it can be played.
  const { news } = view;
  const pointed = news?.type === 'clue' && news.to === me && news.cards.length === 1 && isBot(news.by);
  if (!pointed || (news.kind === 'number' && news.value === 5)) return null;
  const told = mine.find(({ card }) => card.id === news.cards[0]);
  if (!told?.can.some(next) || told.can.every(useless)) return null;
  return { action: { t: 'play', card: told.card.id }, say: ['{0} pointed at just this card. That means: play it.', nameOf(news.by)] };
}

// How much a clue helps. Returns null if it fits no card, or if it would be misread.
function rateClue({ to, hand, distance, kind, value }, { next, useless, lastOne, options, sure }) {
  const hits = hand.filter((card) => touches(card, kind, value));
  if (!hits.length) return null;
  const list = `${kind}s`;
  const after = hits.map((card) => ({ ...card, [list]: narrow(card, kind, value, true) }));
  const single = hits.length === 1 && isBot(to);
  // A single card that does not fit would be misread by a computer player.
  if (single && !next(hits[0]) && value !== 5 && options(after[0]).some(next)) return null;
  const known = hand.some(sure);
  const newSure = after.filter((card, i) => sure(card) && !sure(hits[i]) && next(card)).length;
  const one = single && next(hits[0]) && !sure(hits[0]);
  const risk = !known && [...hand].reverse().find((card) => !card.hinted); // the oldest card
  const save = risk && hits.includes(risk) && lastOne(risk) ? 1 : 0;
  const fresh = hits.filter((card) => !card.hinted && !useless(card)).length;
  const worth = newSure * 10 + (one ? 9 : 0) + save * (distance === 0 ? 8 : 3) + fresh * 0.6 - distance * 0.4 - (known && !newSure ? 3 : 0);
  return { to, kind, value, newSure, save, worth };
}

const ALL_CLUES = [...COLORS.map((value) => ({ kind: 'color', value })), ...[1, 2, 3, 4, 5].map((value) => ({ kind: 'number', value }))];

function bestClue(view, others, facts) {
  if (!view.clues) return undefined;
  return others.flatMap((to, distance) => ALL_CLUES.map((clue) => rateClue({ ...clue, to, distance, hand: view.hands[to] }, facts)))
    .filter(Boolean).sort((a, b) => b.worth - a.worth)[0];
}

const giveClue = ({ to, kind, value }, say) => ({ action: { t: 'clue', to, kind, value }, say });

function throwAway(view, mine, clue, { useless, lastOne }) {
  const trash = mine.find(({ can }) => can.length && can.every(useless));
  if (trash) return { action: { t: 'discard', card: trash.card.id }, say: ['We do not need this card any more.'] };
  if (clue && view.clues > 3 && clue.worth > 1.5) return giveClue(clue, ['Nothing to play for me, so I give you a clue.']);
  // The chance to lose a last copy, card by card. The oldest wins a tie.
  const risk = ({ can }) => can.filter(lastOne).length / Math.max(1, can.length);
  const danger = (x) => risk(x) + (x.card.hinted ? 0.35 : 0);
  const drop = [...mine].reverse().sort((a, b) => danger(a) - danger(b))[0];
  const percent = Math.round(risk(drop) * 100);
  if (percent >= 40 && clue) return null;
  return { action: { t: 'discard', card: drop.card.id }, say: ['I throw away the card that hurts least. The risk is {0} %.', percent] };
}

export function think(view, me, { nameOf }) {
  if (view.over || view.players[view.turn] !== me) return null;
  const others = LOW.map((i) => view.players[(view.turn + i) % view.players.length])
    .filter((id, i, all) => id !== me && all.indexOf(id) === i);
  const facts = knowledge(view, others);
  const mine = view.hands[me].map((card) => ({ card, can: facts.options(card) }));
  const play = playCard(view, me, mine, facts, nameOf);
  if (play) return play;
  const clue = bestClue(view, others, facts);
  if (clue?.worth >= 5) {
    return giveClue(clue, clue.save && !clue.newSure ? ['{0}, please keep this card. It is the last one of its kind.', nameOf(clue.to)]
      : ['{0}, this helps you to play a card.', nameOf(clue.to)]);
  }
  const away = view.clues < MAX_CLUES ? throwAway(view, mine, clue, facts) : null;
  if (away) return away;
  if (clue) return giveClue(clue, ['I give a clue, to win time.']);
  return { action: { t: 'discard', card: mine.at(-1).card.id } };
}
