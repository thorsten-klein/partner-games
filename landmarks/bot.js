// Landmarks: the guide thinks how the others will read a clue. The others
// look for the space whose words fit best to the clue.
import { closeness, vocabulary } from '../shared/ideas.js';
import { asIs, isBot, leads } from '../shared/bot-team.js';
import { CELLS, checkClue, guessers, isOpenCell, missing, neighbors } from './rules.js';

const openCells = (words) => CELLS.filter((k) => isOpenCell(words, k));

// How well a clue fits to each open space.
function rate(words, clue) {
  const fit = Object.fromEntries(Object.entries(words).map(([key, word]) => [key, closeness(clue, word)]));
  const all = Object.values(fit).reduce((a, b) => a + b, 0);
  return openCells(words).map((key) => {
    const near = neighbors(key).filter((k) => words[k]);
    const sum = near.reduce((n, k) => n + fit[k], 0);
    // Words that fit but do not touch the space speak against it. So do neighbors that do not fit.
    return { key, near, value: sum - (all - sum) * 0.4 - near.filter((k) => !fit[k]).length * 0.12 };
  }).sort((a, b) => b.value - a.value);
}

// Steps from the explored spaces to a goal, without dangers.
function distances(view, goal) {
  const steps = { [goal]: 0 };
  const queue = [goal];
  for (const key of queue) {
    for (const next of neighbors(key)) {
      if (next in steps || view.words[next] || ['trap', 'curse', 'exit'].includes(view.map[next])) continue;
      steps[next] = steps[key] + 1;
      queue.push(next);
    }
  }
  return steps;
}

function typeBonus(type, tiles, cursed) {
  if (type === 'treasure') return 4;
  if (type === 'water' && tiles < 5) return 3;
  if (type === 'amulet' && cursed) return 4;
  return 0;
}

// What each open space is worth for the plan of the guide.
function plan(view) {
  const open = openCells(view.words);
  const left = (type) => Object.keys(view.map).filter((k) => view.map[k] === type && !view.words[k]);
  const way = (goal) => { const steps = distances(view, goal); return { goal, steps, far: Math.min(99, ...open.map((k) => (steps[k] ?? 98) + 1)) }; };
  const near = (type) => left(type).map(way).sort((a, b) => a.far - b.far)[0];
  const [exit, water, treasure, amulet] = ['exit', 'water', 'treasure', 'amulet'].map(near);
  const cursed = view.found.curse > view.found.amulet;
  const { tiles } = view;
  let goal = treasure;
  if (cursed && amulet) goal = amulet;
  else if (view.found.treasure && (!treasure || tiles < treasure.far + 3) && exit.far <= tiles) goal = exit;
  if (!goal || (goal.far >= tiles - 1 && goal !== exit && water && water.far <= tiles)) goal = water ?? goal ?? exit;
  const danger = { trap: -6, curse: view.found.curse ? -30 : -9, exit: goal === exit ? 10 : -40 };
  const worth = Object.fromEntries(open.map((k) => {
    const type = view.map[k];
    if (type in danger) return [k, danger[type]];
    const extra = typeBonus(type, tiles, cursed);
    return [k, extra + (k === goal.goal ? 6 : 4 - ((goal.steps[k] ?? 9) + 1 - goal.far) * 2)];
  }));
  return { worth };
}

function giveClue(view, random) {
  const { worth } = plan(view);
  const lang = view.lang === 'de' ? 'de' : 'en';
  const words = Object.values(view.words);
  let best = null;
  for (const clue of vocabulary(lang)) {
    if (words.every((w) => !closeness(clue, w)) || checkClue(view, clue)) continue;
    const cells = rate(view.words, clue);
    const top = cells[0].value;
    if (top <= 0) continue;
    const chance = cells.map((c) => Math.exp((c.value - top) * 6));
    const sum = chance.reduce((a, b) => a + b, 0);
    const value = cells.reduce((n, c, i) => n + (chance[i] / sum) * worth[c.key], 0) + random() * 0.05;
    if (!best || value > best.value) best = { clue, value };
  }
  return best?.clue ?? vocabulary(lang).find((w) => !checkClue(view, w));
}

function clueWords(same, clue, name, a, b) {
  if (same) return ['“{0}”: I had to decide between the space at {1} and the one at {2}. It was a 50:50 chance.', clue, asIs(name(a)), asIs(name(b))];
  if (a.value <= 0) return ['“{0}” fits to no word that I know. I am not sure at all.', clue];
  return ['“{0}” fits best to {1}.', clue, asIs(name(a))];
}

// Marks the best cell. With two equal ones, chance decides.
function markFirst(view, team, cells, random) {
  const [a, b] = cells;
  const same = b && a.value - b.value < 0.03;
  const pick = same && random() < 0.5 && team.filter(isBot).length === 1 ? b : a;
  const name = (cell) => cell.near.map((k) => view.words[k]).join(' + ');
  return { action: { t: 'mark', key: pick.key }, say: clueWords(same, asIs(view.clue ?? ''), name, a, b) };
}

// The cell that most of the others marked. People count first. Returns the cell and who marked it.
function otherChoice(view, me, team, cells) {
  const people = team.filter((id) => !isBot(id) && view.marks[id]);
  if (!people.length && team[0] === me) return null;
  const from = people.length ? people : team.filter((id) => id !== me && view.marks[id]);
  const rank = (key) => cells.find((c) => c.key === key)?.value ?? -9;
  const count = (key) => team.filter((id) => view.marks[id] === key).length;
  const [target] = [...new Set(from.map((id) => view.marks[id]))].sort((a, b) => count(b) - count(a) || rank(b) - rank(a) || (a < b ? -1 : 1));
  return target ? { target, friend: from.find((id) => view.marks[id] === target) } : null;
}

// Joins the others, after a moment to think.
function join(view, { target, friend }, { memory, nameOf, now }) {
  const key = `${Object.keys(view.words).length}/${target}`;
  if (memory.key !== key) Object.assign(memory, { key, at: now + 2500 });
  if (memory.at > now) return { wait: memory.at - now };
  return { action: { t: 'mark', key: target }, say: ['OK, I go with {0}.', nameOf(friend)] };
}

export function think(view, me, { memory, random, nameOf, now }) {
  if (me === view.guide) return view.phase === 'clue' ? { action: { t: 'clue', word: giveClue(view, random) } } : null;
  const team = guessers(view);
  if (view.phase !== 'place' || !team.includes(me)) return null;
  const mine = view.marks[me];
  const cells = rate(view.words, view.clue);
  if (!mine) return markFirst(view, team, cells, random);
  if (!missing(view, mine).length) {
    // The last word belongs to people, if somebody plays.
    const mayGo = view.decider ? view.decider === me : leads(me, team);
    return mayGo ? { action: { t: 'explore', key: mine } } : null;
  }
  const choice = otherChoice(view, me, team, cells);
  return choice && choice.target !== mine ? join(view, choice, { memory, nameOf, now }) : null;
}
