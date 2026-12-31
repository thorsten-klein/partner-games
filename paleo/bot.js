// Paleo: a computer player reads the open cards, helps where a picture can be won,
// and keeps enough food for the night.
import { CARDS, PEOPLE, TOOLS } from './cards.js';
import { blocked, helpersOf, people, strength } from './rules.js';

const SKILL = 'You need more skills.';
const TOOL_ORDER = ['bow', 'axe', 'spear', 'lamp', 'torch', 'needle', 'charm'];

function worth(view, o) {
  const g = { ...o.gain };
  const eaters = people(view) + (view.modules.includes('herd') ? 3 : 0) + (view.modules.includes('wolves') ? 1 : 0);
  const hungry = view.camp.food < eaters;
  const wood = view.camp.wood < (view.modules.includes('winter') ? 5 : 3) ? 1.8 : 0.8;
  const spent = o.cost ?? {};
  return (g.paint ?? 0) * 40 + (g.food ?? 0) * (hungry ? 2.6 : 0.5) + (g.wood ?? 0) * wood + (g.stone ?? 0) * (view.camp.stone < 3 ? 1.6 : 0.7)
    + (g.fur ?? 0) * 0.5 + (g.person ?? 0) * (hungry ? 0.5 : 3) + (g.idea ?? 0) * 1.5 + (g.dream ?? 0) * 3
    + (g.heal ?? 0) * 0.3 + (g.craft ?? 0) * (view.camp.wood + view.camp.stone > 1 ? 2 : 0) - (o.discard ?? 0) * 0.8
    - (spent.food ?? 0) * (hungry ? 2.6 : 0.8) - ((spent.wood ?? 0) + (spent.stone ?? 0)) * 0.8 - (o.lose?.wound ?? 0) * 5;
}
const paints = (option) => Boolean(option.gain?.paint);

export function think(view, me, { memory, nameOf, now }) {
  if (!view.players.includes(me)) return null;
  if (view.phase === 'pick') {
    if (view.table[me] || !view.backs.length) return null;
    const rate = { dream: 6, camp: 4, mountain: 4.5, forest: view.camp.food < people(view) ? 5 : 3.5, river: view.camp.food < people(view) ? 5 : 3, danger: 1 };
    // Many different cards at once help more.
    const taken = Object.values(view.table).map((s) => s.back);
    const value = (back) => rate[back] - taken.filter((t) => t === back).length * 0.7;
    const i = view.backs.map((b, k) => [value(b), k]).sort((a, b) => b[0] - a[0])[0][1];
    return { action: { t: 'pick', i } };
  }
  if (view.phase !== 'face') return null; // the night is for people
  const seat = view.table[me];
  if (!seat) return null;
  const group = view.groups[me];
  const left = (p) => PEOPLE[p.kind].hearts - p.wounds;
  if (seat.hurt) return { action: { t: 'hurt', person: group.map((p, i) => [left(p), i]).sort((a, b) => b[0] - a[0])[0][1] } };
  if (seat.heal) return { action: { t: 'heal', person: group.map((p, i) => [p.wounds ? left(p) : 99, i]).sort((a, b) => a[0] - b[0])[0][1] } };
  if (seat.craft) {
    const tool = TOOL_ORDER.find((x) => view.recipes.includes(x) && Object.entries(TOOLS[x].cost).every(([s, k]) => view.camp[s] >= k));
    return { action: tool ? { t: 'craft', tool } : { t: 'enough' } };
  }
  if (seat.done || seat.help) return null;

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
  // Wait a moment for help, if that can bring a picture.
  if (big && paints(big) && blocked(view, me, big) === SKILL && others.some((p) => !CARDS[view.table[p].card].danger)) {
    const key = `${view.day}/${seat.card}/${view.decks[me]}`;
    if (memory.key !== key) { Object.assign(memory, { key, until: now + 15000 }); return { wait: 15000, say: ['Can somebody help me with “{0}”? It brings a picture.', name] }; }
    if (memory.until > now) return { wait: memory.until - now };
  }
  const rated = options.map((o, i) => [blocked(view, me, o) ? -99 : worth(view, o), i]).sort((a, b) => b[0] - a[0]);
  const [value, option] = rated[0];
  if (danger && view.tools[me].charm && value < 0) return { action: { t: 'charm' }, say: ['My talisman keeps us safe.'] };
  if (value < 0 && !danger) return { action: { t: 'skip' } };
  return {
    action: { t: 'do', option },
    say: rated[1]?.[0] > -50 && value - rated[1][0] < 0.8 ? ['Both choices at “{0}” were almost equally good.', name] : null,
  };
}
