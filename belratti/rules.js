// Belratti: painters give pictures, museum directors find them among four fakes.
import { shuffle } from '../shared/random.js';

export const FAKES = 4;
export const WIN = 15;
export const MASTER = 3; // rounds to win or lose in the game "Masterpieces"
export const ASK = [3, 7];

// `number` is on the back. A perfect round with so many pictures brings the joker back.
export const JOKERS = {
  themes: { name: 'New themes', icon: ':turn:', for: 'director', phase: 'ask', number: 3, text: 'Swap one or both themes.' },
  query: { name: 'Ask the painters', icon: ':question:', for: 'director', phase: 'judge', number: 4, text: 'Is this picture yours? They say yes or no.' },
  fewer: { name: 'One fake less', icon: ':minus:', for: 'painter', phase: 'paint', number: 5, text: 'Belratti adds one fake less.' },
  count: { name: 'Other number', icon: ':numbers:', for: 'painter', phase: 'paint', number: 6, text: 'One picture more or less.' },
  hand: { name: 'New pictures', icon: ':frame:', for: 'painter', phase: 'paint', number: 7, text: 'All painters may swap cards of their hand.' },
};

function cardsFor(n) {
  if (n === 3) return 18;
  if (n < 6) return 9;
  return 6;
}

export const handSize = (n) => cardsFor(n);
const directorCount = (n) => Math.ceil(n / 2);

export function newGame({ players, pictures, limit = 6, fakes = FAKES, master = false, random = Math.random }) {
  const state = {
    master, // the harder game: win three rounds without a mistake
    goal: master ? MASTER : WIN,
    perRound: fakes,
    tokens: master ? [3, 4, 5, 6, 7] : null, // brush tokens that are left
    players: [...players],
    limit: master ? MASTER : limit, // so many fakes in the museum end the game
    deck: shuffle(Array.from({ length: pictures }, (_, i) => i), random),
    trash: [],
    hands: Object.fromEntries(players.map((id) => [id, []])),
    round: 0,
    shift: -1, // the roles move one place each round
    team: 0,
    belratti: 0,
    used: master ? Object.keys(JOKERS) : [], // jokers. In "Masterpieces" a lost round brings one.
  };
  newRound(state, random);
  return state;
}

function draw(state, random) {
  if (!state.deck.length) state.deck = shuffle(state.trash.splice(0), random);
  return state.deck.pop();
}

export function roleOf(state, id) {
  const n = state.players.length;
  const seat = state.players.indexOf(id);
  if (seat < 0) return null;
  return (seat - (state.shift % n) + n) % n < directorCount(n) ? 'director' : 'painter';
}
const painters = (state) => state.players.filter((id) => roleOf(state, id) === 'painter');

function newRound(state, random) {
  state.round += 1;
  state.shift += 1;
  startRound(state, random);
}

function startRound(state, random) {
  for (const id of state.players) while (state.hands[id].length < handSize(state.players.length)) state.hands[id].push(draw(state, random));
  Object.assign(state, {
    phase: 'ask', // ask -> paint -> judge -> show -> ask ... -> over
    themes: [draw(state, random), draw(state, random)],
    count: null,
    fakes: state.perRound,
    placed: [], // { by, card, theme }
    swapping: [], // painters who may still swap cards
    table: [], // { card, by, theme, answer }
    choice: [], // theme for each picture, or null for a fake
    result: null,
  });
}

export function useJoker(state, player, name) {
  const joker = JOKERS[name];
  if (!joker || state.used.includes(name)) return 'This joker is used up.';
  if (joker.for !== roleOf(state, player)) return joker.for === 'painter' ? 'Only painters can use this.' : 'Only museum directors can use this.';
  if (joker.phase !== state.phase) return 'You cannot use this joker now.';
  return null;
}

const PLAY = {
  themes(state, { which }, random) {
    if (!Array.isArray(which) || !which.length || !which.every((i) => i === 0 || i === 1)) return 'Pick a theme.';
    for (const i of new Set(which)) { state.trash.push(state.themes[i]); state.themes[i] = draw(state, random); }
  },
  query(state, { i }) {
    if (!state.table[i] || state.table[i].answer !== undefined) return 'Pick a picture.';
    state.table[i].answer = state.table[i].by !== null;
  },
  fewer(state) { state.fakes -= 1; },
  count(state, { by }) {
    if (by !== 1 && by !== -1) return 'One more or one less.';
    if (state.placed.length) return 'Use this before you give pictures.';
    state.count += by;
  },
  hand(state) {
    if (state.placed.length) return 'Use this before you give pictures.';
    state.swapping = painters(state);
  },
};

export function act(state, player, action, random = Math.random) {
  const role = roleOf(state, player);
  if (!role) return 'You can join the next game.';
  if (state.phase === 'over') return 'The game is over.';
  if (action.t === 'joker') {
    const error = useJoker(state, player, action.name) ?? PLAY[action.name](state, action, random);
    if (!error) state.used.push(action.name);
    return error ?? null;
  }
  if (state.phase === 'show') {
    if (['assign', 'decide'].includes(action.t)) return null; // another director was faster
    if (action.t !== 'next') return 'Unknown action.';
    if (state.belratti >= state.limit || (state.master && state.team >= state.goal)) state.phase = 'over';
    else newRound(state, random);
    return null;
  }
  const asker = state.master ? 'painter' : 'director';
  if (state.phase === 'ask') {
    if (role !== asker) return state.master ? 'The painters pick the number.' : 'The museum directors decide now. No hints!';
    if (action.t !== 'ask' || !Number.isInteger(action.count) || action.count < ASK[0] || action.count > ASK[1]) return 'Ask for 3 to 7 pictures.';
    if (state.master) {
      if (!state.tokens.includes(action.count)) return 'This number is gone.';
      state.tokens = state.tokens.filter((n) => n !== action.count);
    }
    state.token = action.count;
    state.count = action.count;
    state.phase = 'paint';
    return null;
  }
  if (state.phase === 'paint') return role === 'painter' ? paint(state, player, action, random) : 'The painters are at work.';
  if (role !== 'director') return 'The museum directors decide now. No hints!';
  if (action.t === 'assign') {
    if (!state.table[action.i] || ![0, 1, null].includes(action.to)) return 'Pick a picture and a theme.';
    state.choice[action.i] = action.to;
    return null;
  }
  if (action.t === 'decide') {
    const taken = state.choice.filter((c) => c !== null).length;
    if (taken !== state.count) return `Take exactly ${state.count} pictures.`;
    evaluate(state);
    return null;
  }
  return 'Unknown action.';
}

function paint(state, player, action, random) {
  const hand = state.hands[player];
  if (action.t === 'swap') {
    if (!state.swapping.includes(player) || !Array.isArray(action.cards)) return 'You cannot swap now.';
    const cards = [...new Set(action.cards)];
    if (!cards.every((c) => hand.includes(c))) return 'Pick cards of your hand.';
    state.hands[player] = [...hand.filter((c) => !cards.includes(c)), ...cards.map(() => draw(state, random))];
    state.trash.push(...cards);
    state.swapping = state.swapping.filter((id) => id !== player);
    return null;
  }
  if (state.swapping.length) return 'First all painters swap their cards.';
  if (action.t === 'place') {
    if (!hand.includes(action.card) || ![0, 1].includes(action.theme)) return 'Pick a picture and a theme.';
    if (state.placed.length >= state.count) return 'There are enough pictures.';
    state.hands[player] = hand.filter((c) => c !== action.card);
    state.placed.push({ by: player, card: action.card, theme: action.theme });
    return null;
  }
  if (action.t === 'back') {
    const mine = state.placed.find((p) => p.by === player && p.card === action.card);
    if (!mine) return 'This is not your picture.';
    state.placed = state.placed.filter((p) => p !== mine);
    hand.push(mine.card);
    return null;
  }
  if (action.t === 'give') {
    if (state.placed.length !== state.count) return `The museum wants ${state.count} pictures.`;
    const fakes = Array.from({ length: state.fakes }, (_, i) => ({ by: null, card: state.master ? fromHands(state, i, random) : draw(state, random), theme: null }));
    state.table = shuffle([...state.placed, ...fakes], random);
    state.choice = state.table.map(() => null);
    state.phase = 'judge';
    return null;
  }
  return 'Unknown action.';
}

// "Masterpieces": the fakes come from the hands of the painters, one after the other.
function fromHands(state, i, random) {
  const full = painters(state).filter((id) => state.hands[id].length);
  if (!full.length) return draw(state, random);
  const hand = state.hands[full[i % full.length]];
  return hand.splice(Math.floor(random() * hand.length), 1)[0];
}

function evaluate(state) {
  let good = 0;
  let fakes = 0;
  state.table.forEach((picture, i) => {
    const to = state.choice[i];
    if (to !== null && picture.by === null) fakes += 1;
    else if (to !== null && (state.master || to === picture.theme)) good += 1;
    else state.trash.push(picture.card);
  });
  state.trash.push(...state.themes);
  if (state.master) {
    const won = good === state.count;
    if (won) state.team += 1;
    else state.belratti += 1;
    // A lost round brings the joker with the number of its token.
    const back = won ? [] : Object.keys(JOKERS).filter((name) => JOKERS[name].number === state.token);
    state.used = state.used.filter((name) => !back.includes(name));
    state.result = { good, fakes, back, won };
    state.phase = 'show';
    return;
  }
  state.team += good;
  state.belratti += fakes;
  // A perfect round brings back the joker with this number.
  const back = good === state.count ? state.used.filter((name) => JOKERS[name].number === state.count) : [];
  state.used = state.used.filter((name) => !back.includes(name));
  state.result = { good, fakes, back };
  state.phase = 'show';
}

// The round starts again with new themes, so the roles still fit.
export function removePlayer(state, id, players, random = Math.random) {
  if (state.players.length < 4) return false;
  const over = ['show', 'over'].includes(state.phase);
  if (!over) {
    if (state.master && state.phase !== 'ask') state.tokens.push(state.token);
    for (const p of state.placed) if (p.by && p.by !== id && state.phase === 'paint') state.hands[p.by].push(p.card);
    state.trash.push(...state.themes, ...(state.phase === 'judge' ? state.table.map((p) => p.card) : []));
  }
  state.trash.push(...state.hands[id]);
  delete state.hands[id];
  state.players = state.players.filter((p) => p !== id);
  if (!over) startRound(state, random);
  return true;
}

export function viewFor(state, player) {
  const { deck, trash, hands, placed, table, ...open } = state;
  const shown = ['show', 'over'].includes(state.phase);
  return {
    ...open,
    hand: hands[player] ?? null,
    roles: Object.fromEntries(state.players.map((id) => [id, roleOf(state, id)])),
    // Painters only know how many pictures the others give.
    placed: Object.fromEntries(state.players.map((id) => [id, placed.filter((p) => p.by === id).length])),
    mine: placed.filter((p) => p.by === player),
    table: table.map((p) => (shown ? p : { card: p.card, answer: p.answer, mine: p.by === player ? p.theme : undefined })),
  };
}
