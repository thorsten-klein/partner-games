// Paleo: a tribe in the Stone Age. By day all explore at the same time.
// At night everybody must eat. Five pictures win, five skulls lose.
import { shuffle } from '../shared/random.js';
import { BASIC, CARDS, FOLK, IDEAS, MODULES, PEOPLE, SETS, TOOLS } from './cards.js';

export const GOAL = 5;
export const LOOK = 3; // cards that a player can pick from

// Good pairs, from easy to hard.
export const LEVELS = {
  1: ['wolves', 'mammothbone'], 2: ['herd', 'mammothbone'], 3: ['wolves', 'winter'], 4: ['herd', 'winter'],
};

export function newGame({ players, level = 1, packs = LEVELS[level], food = 5, confirm = false, random = Math.random }) {
  const known = Object.keys(MODULES).filter((m) => packs.includes(m));
  const modules = known.length ? known : LEVELS[1];
  const state = {
    players: [...players],
    modules,
    day: 1,
    phase: 'pick', // pick -> face -> pick ... -> night -> pick, or over
    confirm, // all must accept what a player wants to do
    camp: { food, wood: 0, stone: 0, fur: 0 },
    river: [], // cards that need a raft
    quests: {}, // more to do than five pictures
    guards: 0, // wounds that the warriors can take
    mood: null, // of the jungle tribe
    recipes: [...BASIC],
    ideas: shuffle(IDEAS, random),
    paint: 0,
    skulls: 0,
    folk: shuffle(PEOPLE.slice(0, FOLK).map((_, i) => i), random),
    dreams: shuffle([...SETS.dreams, ...modules.flatMap((m) => SETS[m]).filter((c) => CARDS[c].back === 'dream')], random),
    pile: [],
    decks: {}, groups: {}, tools: {},
    table: {}, // player -> { card, done, help, used, hurt, heal, craft }
    bills: [], // night: { module, paid }
    news: [],
    won: null,
  };
  for (const m of modules) {
    const { camp = {}, recipes = [], ideas = 0, guards = 0, quest = {}, mood } = MODULES[m].setup ?? {};
    for (const [s, n] of Object.entries(camp)) state.camp[s] = (state.camp[s] ?? 0) + n;
    state.recipes.push(...recipes, ...state.ideas.splice(0, ideas));
    Object.assign(state.quests, quest);
    state.guards += guards;
    state.mood = mood ?? state.mood;
  }
  for (const id of players) {
    state.groups[id] = [];
    state.tools[id] = {};
    // With four players the tribe would be too hungry with two people each.
    for (let i = 0; i < (players.length > 3 ? 1 : 2); i++) addPerson(state, id);
  }
  state.pile = [...SETS.base, ...modules.flatMap((m) => SETS[m]).filter((c) => CARDS[c].back !== 'dream')];
  newDay(state, random);
  return state;
}

function newDay(state, random) {
  const all = shuffle([...state.pile, ...(state.river ?? [])], random);
  const cards = all.filter((c) => !CARDS[c].river);
  state.river = all.filter((c) => CARDS[c].river);
  state.pile = [];
  state.decks = Object.fromEntries(state.players.map((id) => [id, []]));
  cards.forEach((c, i) => state.decks[state.players[i % state.players.length]].push(c));
  state.phase = 'pick';
  state.table = {};
  state.bills = [];
}

function addPerson(state, id, kind = state.folk.pop()) {
  if (kind === undefined) return;
  state.groups[id].push({ kind, wounds: 0 });
  const { tool } = PEOPLE[kind];
  if (tool) addTool(state, id, tool);
}
const addTool = (state, id, tool) => { state.tools[id][tool] = (state.tools[id][tool] ?? 0) + 1; };

export const awake = (state) => state.players.filter((id) => deckSize(state, id) > 0);
const deckSize = (state, id) => (Array.isArray(state.decks[id]) ? state.decks[id].length : state.decks[id]);
export const people = (state) => state.players.reduce((n, id) => n + state.groups[id].length, 0);

// ---- Skills ----

// Own people and used tools, without helpers.
export function skillsOf(state, id) {
  const sum = { might: 0, sense: 0, craft: 0 };
  for (const { kind } of state.groups[id]) for (const [s, n] of Object.entries(PEOPLE[kind].skills)) sum[s] += n;
  for (const [tool, count] of Object.entries(state.table[id]?.used ?? {})) {
    for (const [s, n] of Object.entries(TOOLS[tool].adds)) sum[s] += n * count;
  }
  return sum;
}
export const helpersOf = (state, id) => state.players.filter((p) => state.table[p]?.help === id);

// Own people, used tools, and everybody who helps.
export function strength(state, id) {
  const sum = skillsOf(state, id);
  for (const p of helpersOf(state, id)) for (const [s, n] of Object.entries(skillsOf(state, p))) sum[s] += n;
  return sum;
}

// The skills that are missing for an option, like { might: 1 }, or null.
export function missing(state, id, option) {
  const have = strength(state, id);
  const gaps = Object.entries(option.need ?? {}).filter(([s, n]) => have[s] < n).map(([s, n]) => [s, n - have[s]]);
  return gaps.length ? Object.fromEntries(gaps) : null;
}

// Who can still come and help this player?
export const freeFor = (state, id) => Object.keys(state.table).filter((p) => {
  const seat = state.table[p];
  return p !== id && !seat.done && !seat.help && !CARDS[seat.card].danger && !helpersOf(state, p).length;
});

// The option that a player needs help with, as long as skills are missing.
export function asked(state, id) {
  const seat = state.table[id];
  const option = CARDS[seat?.card]?.options[seat.ask?.option ?? -1];
  return option && !seat.done && !seat.help && missing(state, id, option) ? option : null;
}

// Who offers help, and can still come?
export const offers = (state, id) => Boolean(state.table[id]?.offer) && !state.table[id].done && !state.table[id].help && !helpersOf(state, id).length;

// Does `id` still wait for an answer of this player?
export const asksMe = (state, id, me) => Boolean(asked(state, id)) && state.table[id].ask.to[me] === 'open' && freeFor(state, id).includes(me);

// Why an option does not work, or null.
export function blocked(state, id, option) {
  const have = strength(state, id);
  for (const [s, n] of Object.entries(option.need ?? {})) if (have[s] < n) return 'You need more skills.';
  for (const [s, n] of Object.entries(option.cost ?? {})) if (state.camp[s] < n) return 'The camp does not have enough.';
  for (const [t, n] of Object.entries(option.give ?? {})) if ((state.tools[id][t] ?? 0) - (state.table[id]?.used?.[t] ?? 0) < n) return 'You do not have these tools.';
  if (option.mood && option.mood !== state.mood) return 'The jungle tribe is angry.';
  if ((option.discard ?? 0) > deckSize(state, id)) return 'You do not have enough cards to discard.';
  if (option.gain?.idea && !option.gain.craft && !state.ideas.length) return 'There are no more ideas.';
  return null;
}

// ---- Resolving a card ----

function finishCard(state, id) {
  const mine = state.table[id];
  for (const p of [id, ...helpersOf(state, id)]) {
    const seat = state.table[p];
    if (p !== id) state.pile.push(seat.card);
    for (const [tool, count] of Object.entries(seat.used)) state.tools[p][tool] -= count;
    seat.used = {};
    seat.done = true;
  }
  return mine;
}

// What each gain of a card brings. Other names are things for the camp.
const GAINS = {
  paint(state, n) { state.paint += n; },
  guard(state, n) { state.guards += n; },
  hit(state, n) { state.quests.beast = Math.max(0, state.quests.beast - n); },
  saved(state, n) { state.quests.rescue = Math.max(0, state.quests.rescue - n); },
  person(state, n, { id }) { for (let i = 0; i < n; i++) addPerson(state, id); },
  heal(state, n, { mine }) { mine.heal += n; },
  craft(state, n, { mine }) { mine.craft += n; },
  dream(state, n, { id }) {
    const dream = state.dreams.pop();
    if (dream !== undefined) state.decks[id].unshift(dream);
  },
  idea(state, n, { news }) {
    const idea = state.ideas.pop();
    if (idea) { state.recipes.push(idea); news.idea = idea; }
  },
};

function pay(state, id, { cost = {}, give = {} }) {
  for (const [s, n] of Object.entries(cost)) state.camp[s] -= n;
  for (const [t, n] of Object.entries(give)) state.tools[id][t] -= n;
}

// Cards go away from the own deck. Hurrying past a danger hurts.
function discard(state, count, { id, mine, news }) {
  for (let i = 0; i < count; i++) {
    const gone = state.decks[id].shift();
    state.pile.push(gone);
    if (CARDS[gone].back === 'danger') { mine.hurt += 1; news.wounds += 1; }
  }
}

function resolve(state, id, option) {
  const mine = state.table[id];
  const { card } = mine;
  const { out } = CARDS[card];
  finishCard(state, id);
  if (!out || option.stay) state.pile.push(card);
  pay(state, id, option);
  if (option.turn) state.mood = option.turn;
  if (option.join) addPerson(state, id, option.join);
  const news = { id, card, option: CARDS[card].options.indexOf(option), wounds: 0 };
  discard(state, option.discard ?? 0, { id, mine, news });
  for (const [what, n] of Object.entries(option.gain ?? {})) {
    if (what in state.camp) state.camp[what] += n;
    GAINS[what]?.(state, n, { id, mine, news });
  }
  mine.hurt += option.lose?.wound ?? 0;
  state.news.push(news);
  dropHeal(state, id);
}

// Nobody has a wound, and none will come: then nothing is left to heal.
function dropHeal(state, id) {
  const seat = state.table[id];
  if (!seat.hurt && !state.groups[id].some((p) => p.wounds)) seat.heal = 0;
}

function hurt(state, id, index) {
  const group = state.groups[id];
  const person = group[index];
  if (!person) return 'Tap one of your people.';
  person.wounds += 1;
  state.table[id].hurt -= 1;
  if (person.wounds > PEOPLE[person.kind].hearts) {
    group.splice(index, 1);
    state.folk.unshift(person.kind);
    addSkull(state);
    state.table[id].hurt = 0; // the rest is ignored
    if (!group.length) addPerson(state, id);
  }
  dropHeal(state, id);
  return null;
}

function addSkull(state) { state.skulls += 1; }

function check(state) {
  if (state.phase === 'over') return;
  if (state.paint >= GOAL && Object.values(state.quests ?? {}).every((n) => !n)) return end(state, true);
  if (state.skulls >= GOAL) return end(state, false);
  if (state.phase !== 'face') return;
  const seats = Object.values(state.table);
  if (seats.every((s) => s.done && !s.hurt && !s.heal && !s.craft)) {
    if (awake(state).length) { state.phase = 'pick'; state.table = {}; } else startNight(state);
  }
}

// ---- All accept or decline ----

// These end a card. With `confirm` they are only a plan, until all others accept it.
const PLANS = new Set(['do', 'skip', 'charm']);
export const planKey = ({ t, option }) => (t === 'do' ? t + option : t);

// Whose plans does this player still have to answer?
export const toVote = (state, id) => (state.phase === 'face' ? Object.keys(state.table).filter((p) => p !== id && state.table[p].plan && !state.table[p].plan.yes.includes(id)) : []);
// Who has not answered this plan yet?
export const votesLeft = (state, id) => state.players.filter((p) => p !== id && !state.table[id].plan.yes.includes(p));

function plan(state, id, { t, option }) {
  const error = FACE[t](structuredClone(state), id, { t, option }); // would it work?
  if (error) return error;
  const seat = state.table[id];
  seat.plan = { t, option, yes: [] };
  seat.declined = null;
  settle(state, id);
  return null;
}

// All said yes: now it happens.
function settle(state, id) {
  const seat = state.table[id];
  if (!seat?.plan || (state.confirm && votesLeft(state, id).length)) return;
  const action = seat.plan;
  seat.plan = null;
  if (FACE[action.t](state, id, action)) seat.declined = { by: null }; // somebody else took the food, for example
}

function vote(state, id, { who, key, yes }) {
  const seat = state.table[who];
  if (!toVote(state, id).includes(who)) return 'This does not work now.';
  if (planKey(seat.plan) !== key) return 'The plan is a new one. Look again.';
  if (yes) {
    seat.plan.yes.push(id);
    settle(state, who);
  } else {
    seat.no = [...(seat.no ?? []), key];
    seat.declined = { by: id };
    seat.plan = null;
  }
  return null;
}

function faceAction(state, id, action) {
  if (action.t === 'vote') return vote(state, id, action);
  const seat = state.table[id];
  if (!seat) return 'Your group sleeps.';
  if (action.t === 'unplan') { seat.plan = null; return null; }
  if (!Object.hasOwn(FACE, action.t)) return 'This does not work now.';
  if (state.confirm && PLANS.has(action.t) && state.players.length > 1) return plan(state, id, action);
  const error = FACE[action.t](state, id, action);
  if (!error && action.t !== 'decline') seat.plan = null; // something else now
  return error;
}

// The setting can change while a game runs.
export function setConfirm(state, on) {
  state.confirm = on;
  if (on || state.phase !== 'face') return;
  for (const id of Object.keys(state.table)) settle(state, id);
  check(state);
}

function end(state, won) { state.phase = 'over'; state.won = won; }

function startNight(state) {
  state.phase = 'night';
  state.table = {};
  const eaters = people(state);
  const fed = Math.min(eaters, state.camp.food);
  state.camp.food -= fed;
  state.hungry = eaters - fed;
  state.fed = fed;
  state.skulls += state.hungry;
  state.bills = tonight(state).map((module) => ({ module, paid: null }));
  check(state);
}

// With many packs only four send a task each night. They take turns.
const MOST_TASKS = 4;

export function tonight({ modules, day }) {
  if (modules.length <= MOST_TASKS) return modules;
  return Array.from({ length: MOST_TASKS }, (_, i) => modules[((day - 1) * MOST_TASKS + i) % modules.length]);
}

// What the packs together need tonight, like { food: 3, wood: 2 }.
export function nightCost(state) {
  const sum = { food: 0, wood: 0, stone: 0, fur: 0 };
  for (const module of tonight(state)) for (const [s, n] of Object.entries(MODULES[module].night.cost)) sum[s] = (sum[s] ?? 0) + n;
  return sum;
}
export const canPayBill = (state, module) =>
  Object.entries(MODULES[module].night.cost).every(([s, n]) => state.camp[s] >= n);

const FACE = {
  tool(state, id, { tool, back }) {
    const seat = state.table[id];
    const target = seat.help ?? id;
    if (state.table[target].done || !TOOLS[tool]) return 'You cannot use this now.';
    const used = seat.used[tool] ?? 0;
    if (back) {
      if (!used) return 'You do not use this tool.';
      seat.used[tool] = used - 1;
    } else {
      if ((state.tools[id][tool] ?? 0) <= used || !Object.keys(TOOLS[tool].adds).length) return 'You do not have this tool.';
      seat.used[tool] = used + 1;
    }
    return null;
  },
  charm(state, id) {
    const seat = state.table[id];
    if (seat.done || !CARDS[seat.card].danger || !state.tools[id].charm) return 'You need a talisman and a danger.';
    state.tools[id].charm -= 1;
    finishCard(state, id);
    state.pile.push(seat.card);
    state.news.push({ id, card: seat.card, charm: true });
    return null;
  },
  // Asks some players for help with one option. `null` takes it back.
  ask(state, id, { option: index, to = [] }) {
    const seat = state.table[id];
    if (seat.done || seat.help) return 'This does not work now.';
    if (index === null) { seat.ask = null; return null; }
    const option = CARDS[seat.card].options[index];
    if (!option || !missing(state, id, option)) return 'You do not need help with this.';
    const free = freeFor(state, id).filter((p) => to.includes(p));
    if (!free.length) return 'These players cannot come now.';
    seat.ask = { option: index, to: Object.fromEntries(free.map((p) => [p, 'open'])) };
    return null;
  },
  // Tells the others: I can come. They see it when they look for help.
  offer(state, id, { on }) {
    const seat = state.table[id];
    if (seat.done || seat.help) return 'This does not work now.';
    if (on && CARDS[seat.card].danger) return 'First you must face your own danger.';
    if (on && helpersOf(state, id).length) return 'Somebody helps you. Play your own card.';
    seat.offer = Boolean(on);
    return null;
  },
  decline(state, id, { who }) {
    if (!asksMe(state, who, id)) return 'This does not work now.';
    state.table[who].ask.to[id] = 'no';
    return null;
  },
  help(state, id, { who }) {
    const seat = state.table[id];
    if (seat.done) return 'Your card is done.';
    if (who === null) { seat.help = null; return null; }
    if (CARDS[seat.card].danger) return 'First you must face your own danger.';
    if (helpersOf(state, id).length) return 'Somebody helps you. Play your own card.';
    const other = state.table[who];
    if (who === id || !other || other.done || other.help) return 'You cannot help there.';
    seat.help = who;
    seat.ask = null;
    seat.offer = false;
    return null;
  },
  skip(state, id) {
    const seat = state.table[id];
    if (seat.done || seat.help) return 'This does not work now.';
    if (CARDS[seat.card].danger) return 'You cannot ignore a danger.';
    finishCard(state, id);
    state.pile.push(seat.card);
    state.news.push({ id, card: seat.card, skip: true });
    return null;
  },
  do(state, id, { option: index }) {
    const seat = state.table[id];
    const option = CARDS[seat.card].options[index];
    if (seat.done || seat.help || !option) return 'This does not work now.';
    const error = blocked(state, id, option);
    if (!error) resolve(state, id, option);
    return error;
  },
  hurt(state, id, { person }) { return state.table[id].hurt ? hurt(state, id, person) : 'Nobody is hurt.'; },
  // A warrior takes the wound.
  guard(state, id) {
    const seat = state.table[id];
    if (!seat.hurt || !state.guards) return 'No warrior can help.';
    state.guards -= 1;
    seat.hurt -= 1;
    dropHeal(state, id);
    return null;
  },
  heal(state, id, { person }) {
    const seat = state.table[id];
    const target = state.groups[id][person];
    if (!seat.heal || !target?.wounds) return 'Tap a person with a wound.';
    target.wounds -= 1;
    seat.heal = state.groups[id].some((p) => p.wounds) ? seat.heal - 1 : 0;
    return null;
  },
  craft(state, id, { tool }) {
    const seat = state.table[id];
    if (!seat.craft || !state.recipes.includes(tool)) return 'You cannot make this.';
    const { cost } = TOOLS[tool];
    if (Object.entries(cost).some(([s, n]) => state.camp[s] < n)) return 'The camp does not have enough.';
    for (const [s, n] of Object.entries(cost)) state.camp[s] -= n;
    addTool(state, id, tool);
    seat.craft -= 1;
    return null;
  },
  enough(state, id) { state.table[id].craft = 0; return null; },
};

const NO = 'This does not work now.';

// All who are awake have a card: turn them over.
function turnCards(state) {
  if (!state.players.every((id) => state.table[id] || !state.decks[id].length)) return;
  if (Object.keys(state.table).length) { state.phase = 'face'; state.news = []; } else startNight(state);
}

const newSeat = (card, from) => ({ card, from, done: false, help: null, used: {}, hurt: 0, heal: 0, craft: 0 });

// Where does the group go?
const PICKS = {
  pick(state, id, { i }) {
    const deck = state.decks[id];
    if (!(i >= 0 && i < Math.min(LOOK, deck.length))) return NO;
    const [card] = deck.splice(i, 1);
    state.table[id] = newSeat(card, i);
    return null;
  },
  river(state, id) {
    if (!state.tools[id].raft) return 'You need a raft.';
    if (!state.river?.length) return 'The river deck is empty.';
    state.table[id] = newSeat(state.river.pop(), 'river');
    return null;
  },
  sleep(state, id) {
    state.pile.push(...state.decks[id].splice(0));
    return null;
  },
};

function undoPick(state, id) {
  const { from, card } = state.table[id];
  if (from === 'river') state.river.push(card); else state.decks[id].splice(from, 0, card);
  delete state.table[id];
  return null;
}

function pickAction(state, id, action) {
  if (!state.decks[id].length) return 'Your group sleeps.';
  if (state.table[id]) return action.t === 'undo' ? undoPick(state, id) : 'You have a card already.';
  const error = Object.hasOwn(PICKS, action.t) ? PICKS[action.t](state, id, action) : NO;
  if (!error) turnCards(state);
  return error;
}

const NIGHT = {
  bill(state, { i, pay: pays }) {
    const bill = state.bills[i];
    if (bill?.paid !== null) return 'This is done.';
    if (pays && !canPayBill(state, bill.module)) return 'The camp does not have enough.';
    if (pays) for (const [s, n] of Object.entries(MODULES[bill.module].night.cost)) state.camp[s] -= n;
    else addSkull(state);
    bill.paid = Boolean(pays);
    return null;
  },
  morning(state, action, random) {
    if (state.bills.some((b) => b.paid === null)) return 'First look at the tasks of the night.';
    state.day += 1;
    state.news = [];
    newDay(state, random);
    return null;
  },
};

// What happens depends on the time of the day.
function dayAction(state, player, action, random) {
  if (state.phase === 'pick') return pickAction(state, player, action);
  if (state.phase === 'face') return faceAction(state, player, action);
  return Object.hasOwn(NIGHT, action.t) ? NIGHT[action.t](state, action, random) : NO;
}

export function act(state, player, action, random = Math.random) {
  if (!state.players.includes(player)) return 'You can join the next game.';
  if (state.phase === 'over') return 'The game is over.';
  const error = dayAction(state, player, action, random);
  if (!error) check(state);
  return error ?? null;
}

// The group walks away. Its cards go back, the others play on.
export function removePlayer(state, id) {
  const seat = state.table[id];
  if (seat && (!seat.done || state.phase === 'pick')) state.pile.push(seat.card);
  for (const p of helpersOf(state, id)) state.table[p].help = null;
  for (const { ask } of Object.values(state.table)) if (ask) delete ask.to[id];
  state.pile.push(...(state.decks[id] ?? []));
  state.players = state.players.filter((p) => p !== id);
  for (const part of ['decks', 'groups', 'tools', 'table']) delete state[part][id];
  if (state.phase === 'face') for (const p of Object.keys(state.table)) settle(state, p); // nobody waits for who left
  if (state.phase === 'pick') turnCards(state);
  check(state);
}

export function viewFor(state, player) {
  const { decks, pile, folk, dreams, ideas, table, river, ...open } = state;
  const hidden = state.phase === 'pick';
  return {
    ...open,
    ideas: ideas.length,
    river: river?.length ?? 0,
    decks: Object.fromEntries(state.players.map((id) => [id, decks[id].length])),
    // Only the backs, for the own group.
    backs: (decks[player] ?? []).slice(0, LOOK).map((c) => CARDS[c].back),
    table: Object.fromEntries(Object.entries(table).map(([id, seat]) =>
      [id, hidden ? { hidden: true, back: CARDS[seat.card].back } : seat])),
  };
}
