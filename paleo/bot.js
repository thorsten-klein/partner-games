// Paleo: a computer player reads the open cards, helps where a picture can be won,
// and keeps enough food for the night.
import { CARDS, PEOPLE, TOOLS } from './cards.js';
import { asked, asksMe, blocked, freeFor, helpersOf, missing, nightCost, offers, people, planKey, strength, toVote } from './rules.js';

const SKILL = 'You need more skills.';
const TOOL_ORDER = ['raft', 'hatchet', 'bow', 'axe', 'spear', 'lamp', 'torch', 'needle', 'charm'];

function moodValue(o, view) {
  if (o.turn === 'angry' && view.mood === 'friendly') return -6;
  if (o.turn === 'friendly' && view.mood === 'angry') return 7;
  return 0;
}

function worth(view, o) {
  const g = { ...o.gain };
  const night = nightCost(view);
  const eaters = people(view) + night.food;
  const hungry = view.camp.food < eaters;
  const wood = view.camp.wood < 3 + night.wood ? 1.8 : 0.8;
  const spent = o.cost ?? {};
  // Things of the packs: take them as long as there are few.
  const special = ['grain', 'trap', 'glass', 'egg'].reduce((n, s) => n + (g[s] ?? 0) * ((view.camp[s] ?? 0) < 4 ? 3 : 0.4) - (spent[s] ?? 0) * 1.5, 0);
  const mood = moodValue(o, view);
  return special + mood + (g.hit ?? 0) * (view.quests?.beast ? 20 : 0) + (g.saved ?? 0) * (view.quests?.rescue ? 15 : 0) + (g.guard ?? 0) * (view.guards < 3 ? 1.5 : 0.5) + (o.join ? 2 : 0) + (g.paint ?? 0) * 40 + (g.food ?? 0) * (hungry ? 2.6 : 0.5) + (g.wood ?? 0) * wood + (g.stone ?? 0) * (view.camp.stone < 2 + Math.max(1, night.stone) ? 1.6 : 0.7)
    + (g.fur ?? 0) * (view.camp.fur < night.fur * 2 ? 1.8 : 0.5) + (g.person ?? 0) * (hungry ? 0.5 : 3) + (g.idea ?? 0) * 1.5 + (g.dream ?? 0) * 3
    + (g.heal ?? 0) * 0.3 + (g.craft ?? 0) * (view.camp.wood + view.camp.stone > 1 ? 2 : 0) - (o.discard ?? 0) * 0.8
    - (spent.food ?? 0) * (hungry ? 2.6 : 0.8) - ((spent.wood ?? 0) + (spent.stone ?? 0)) * 0.8 - (o.lose?.wound ?? 0) * 5;
}
const paints = ({ gain = {} }) => Boolean(gain.paint || gain.hit || gain.saved);

// The own tool that closes a gap, if there is one.
const toolFor = (view, me, gaps) => Object.keys(view.tools[me]).find((x) =>
  view.tools[me][x] > (view.table[me].used[x] ?? 0) && Object.keys(gaps).some((s) => TOOLS[x].adds[s]));

// Can my people or my tools do something for this option of a friend?
function canAdd(view, me, friend, option) {
  const gaps = missing(view, friend, option);
  if (!gaps) return false;
  const own = strength(view, me);
  return Object.keys(gaps).some((s) => own[s]) || Boolean(toolFor(view, me, gaps));
}

// A friend asked me for help: go there, or say no.
function answer(view, me, { nameOf }, free) {
  const friend = Object.keys(view.table).find((p) => p !== me && asksMe(view, p, me));
  if (!friend) return null;
  const card = CARDS[view.table[friend].card].name;
  if (free && canAdd(view, me, friend, asked(view, friend))) return { action: { t: 'help', who: friend }, say: ['I help {0} with “{1}”.', nameOf(friend), card] };
  return { action: { t: 'decline', who: friend }, say: ['Sorry {0}, I cannot help you with “{1}”.', nameOf(friend), card] };
}

// People need time to ask. So wait for everybody whom I could help, but not forever.
const PATIENCE = 60000;
function waitForPeople(view, me, { memory, now, bots }) {
  const people = Object.keys(view.table).filter((p) => bots && !bots.includes(p) && !view.table[p].done && !view.table[p].help && !view.table[p].plan);
  if (!people.some((p) => CARDS[view.table[p].card].options.some((o) => canAdd(view, me, p, o)))) return null;
  const key = `${view.day}/${view.table[me].card}/${view.decks[me]}`;
  if (memory.patient !== key) Object.assign(memory, { patient: key, patientUntil: now + PATIENCE });
  if (memory.patientUntil > now && !view.table[me].offer) return { action: { t: 'offer', on: true }, quick: true };
  return memory.patientUntil > now ? { wait: memory.patientUntil - now } : null;
}

export function think(view, me, tools) {
  const { memory, nameOf, now } = tools;
  if (!view.players.includes(me)) return null;
  if (view.phase === 'pick') {
    if (view.table[me] || !view.backs.length) return null;
    if (view.river && view.tools[me].raft) return { action: { t: 'river' } };
    const rate = { dream: 6, camp: 4, mountain: 4.5, forest: view.camp.food < people(view) ? 5 : 3.5, river: view.camp.food < people(view) ? 5 : 3, danger: 1 };
    // Many different cards at once help more.
    const taken = Object.values(view.table).map((s) => s.back);
    const value = (back) => rate[back] - taken.filter((t) => t === back).length * 0.7;
    const i = view.backs.map((b, k) => [value(b), k]).sort((a, b) => b[0] - a[0])[0][1];
    return { action: { t: 'pick', i } };
  }
  if (view.phase !== 'face') return null; // the night is for people
  // Friends decide for themselves, so their plans are fine.
  const [friend] = toVote(view, me);
  if (friend) return { action: { t: 'vote', who: friend, key: planKey(view.table[friend].plan), yes: true }, quick: true };
  const seat = view.table[me];
  if (!seat) return null;
  const group = view.groups[me];
  const left = (p) => PEOPLE[p.kind].hearts - p.wounds;
  if (seat.hurt && view.guards) return { action: { t: 'guard' } };
  if (seat.hurt) return { action: { t: 'hurt', person: group.map((p, i) => [left(p), i]).sort((a, b) => b[0] - a[0])[0][1] } };
  if (seat.heal) return { action: { t: 'heal', person: group.map((p, i) => [p.wounds ? left(p) : 99, i]).sort((a, b) => a[0] - b[0])[0][1] } };
  if (seat.craft) {
    const tool = TOOL_ORDER.find((x) => view.recipes.includes(x) && !(x === 'raft' && view.tools[me].raft) && Object.entries(TOOLS[x].cost).every(([s, k]) => (view.camp[s] ?? 0) >= k));
    return { action: tool ? { t: 'craft', tool } : { t: 'enough' } };
  }
  if (seat.done) return null;
  if (seat.help) {
    // Add a tool, if the friend asked and my people are not enough.
    const option = asked(view, seat.help);
    const tool = option && toolFor(view, me, missing(view, seat.help, option));
    return tool ? { action: { t: 'tool', tool } } : null;
  }

  const { options, danger, name } = CARDS[seat.card];
  // A tool that closes the gap for something important.
  const tooled = (option) => {
    if (blocked(view, me, option) !== SKILL) return null;
    const have = strength(view, me);
    const gaps = Object.entries(option.need).filter(([s, k]) => have[s] < k);
    const mine = Object.keys(view.tools[me]).filter((x) => view.tools[me][x] > (seat.used[x] ?? 0));
    const reach = gaps.every(([s, k]) => have[s] + mine.reduce((n, x) => n + (TOOLS[x].adds[s] ?? 0) * (view.tools[me][x] - (seat.used[x] ?? 0)), 0) >= k);
    return reach ? mine.find((x) => TOOLS[x].adds[gaps[0][0]]) : null;
  };
  const big = options.find(paints) ?? (danger ? options.find((o) => o.need) : null);
  const ready = Boolean(big && !blocked(view, me, big));
  const free = !danger && !helpersOf(view, me).length && !(ready && paints(big));
  const reply = answer(view, me, tools, free);
  if (reply) return reply;
  if (seat.plan) return null; // the others still think about it
  if (big && tooled(big)) return { action: { t: 'tool', tool: tooled(big) } };

  const others = Object.keys(view.table).filter((p) => p !== me && !view.table[p].done && !view.table[p].help);
  const wants = (p) => CARDS[view.table[p].card].options.find((o) => (paints(o) || CARDS[view.table[p].card].danger) && blocked(view, p, o) === SKILL);
  if (!danger && !helpersOf(view, me).length && !(big && !blocked(view, me, big))) {
    // Help where my people really add something.
    const own = strength(view, me);
    const useful = others.filter((p) => {
      const o = wants(p);
      const have = o && strength(view, p);
      return o && Object.entries(o.need).some(([s, k]) => have[s] < k && own[s]) && !(big && paints(big) && paints(o) && me < p);
    });
    if (useful.length) return { action: { t: 'help', who: useful[0] }, say: ['I help {0} with “{1}”.', nameOf(useful[0]), CARDS[view.table[useful[0]].card].name] };
  }
  // Ask for help, if that can bring a picture, or if somebody offers it. Then wait a moment.
  const friends = big && blocked(view, me, big) === SKILL ? freeFor(view, me).filter((p) => paints(big) || offers(view, p)) : [];
  if (friends.length) {
    const key = `${view.day}/${seat.card}/${view.decks[me]}`;
    if (memory.key !== key) {
      Object.assign(memory, { key, until: now + 15000 });
      const say = paints(big) ? ['Can somebody help me with “{0}”? It brings a picture.', name] : ['Can somebody help me with “{0}”?', name];
      return { action: { t: 'ask', option: options.indexOf(big), to: friends }, say };
    }
    if (memory.until > now && friends.some((p) => asksMe(view, me, p))) return { wait: memory.until - now };
  }
  const patience = free && waitForPeople(view, me, tools);
  if (patience) return patience;
  const rated = options.map((o, i) => [blocked(view, me, o) ? -99 : worth(view, o), i]).sort((a, b) => b[0] - a[0]);
  // Nothing again that somebody declined, if there is another way.
  const fine = (action) => !seat.no?.includes(planKey(action));
  const open = rated.filter(([v, i]) => v > -99 && fine({ t: 'do', option: i }));
  const [value, option] = open[0] ?? rated[0];
  if (danger && view.tools[me].charm && value < 0 && fine({ t: 'charm' })) return { action: { t: 'charm' }, say: ['My talisman keeps us safe.'] };
  if (!danger && (value === -99 || ((value < 0 || !open.length) && fine({ t: 'skip' })))) return { action: { t: 'skip' } };
  return {
    action: { t: 'do', option },
    say: open[1] && value - open[1][0] < 0.8 ? ['Both choices at “{0}” were almost equally good.', name] : null,
  };
}
