import { countdown, withClock } from '../shared/clock.js';
import { holder } from '../shared/roles.js';
import { goal, html, icons, json, mountScreen, nameOf, plain, stat, steps } from '../shared/screen.js';
import { tip } from '../shared/tips.js';
import { AIRPORTS, MAX_COFFEE, ROUNDS, SKILLS, SLOTS, canPlace, flightPlan, has, newGame, toAct, windOf } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [
  { name: 'airport', finished: (game) => [game.airport], label: 'Airport', choices: AIRPORTS.map((a, i) => [i + 1, `${i + 1}, ${a.name}`]) },
  { name: 'rerolls', label: 'Extra rolls', choices: [[1, '1, relaxed'], [0, 'None'], [2, '2']] },
];
export const roles = () => [
  { id: 'pilot', name: 'Pilot', text: 'Blue dice. Also opens the landing gear and sets the brakes.', picture: './skyteam/art/role-pilot.webp', max: 1, min: 1 },
  { id: 'copilot', name: 'Copilot', text: 'Orange dice. Also opens the flaps.', picture: './skyteam/art/role-copilot.webp', max: 1, min: 1 },
];
export const create = ({ options: { roles: picks, airport, rerolls } }) =>
  newGame({ pilot: holder(picks, 'pilot'), copilot: holder(picks, 'copilot'), airport: Number(airport), rerolls: Number(rerolls ?? 0) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => Boolean(game.roles[id]);
export const tag = (game, id) => ({ pilot: 'Pilot', copilot: 'Copilot' })[game.roles[id]] ?? '';
export const decided = (game, id) => (game.phase === 'talk' && Boolean(game.roles[id]) ? game.ready.includes(game.roles[id]) : null);
export const nextOptions = (game, before) =>
  ({ ...before, airport: Math.min(AIRPORTS.length, game.airport + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.airport < AIRPORTS.length ? 'Next airport' : 'Fly again');

export { extras } from './extras.js';
export const risky = ['place', 'extra']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'dice' && Boolean(game.roles[id]) && toAct(game) === game.roles[id];

export const rules = `
  <p>You land a plane together. There are 7 rounds. Talk before each roll. Then be silent.</p>
  <ol>
    <li>Both roll four dice in secret. You take turns and place one die each time.</li>
    <li><b>Each round</b> both must place one die on the axis and one on the engines.</li>
    <li><b>Axis:</b> the difference tilts the plane to the higher die. At 3 you crash. It stays tilted for the next round.</li>
    <li><b>Engines:</b> the sum is your speed. Gray: you stay. Blue: you fly 1 space. Orange: 2 spaces.</li>
    <li><b>Radio:</b> removes one plane. A 1 means your space, a 2 the next one, and so on. Never fly out of a space that still has a plane.</li>
    <li><b>Gear</b> (pilot) and <b>flaps</b> (copilot) must all be open to land. Each one moves a speed mark.</li>
    <li><b>Brakes</b> (pilot): 2, 4, 6, in this order.</li>
    <li><b>Coffee:</b> any die gives a cup. A cup changes a die by 1.</li>
  </ol>
  <p>Be at the airport when round 7 starts, and not too far. <b>To land in round 7:</b> no planes left, gear and flaps open, axis level, and speed not higher than your brakes.</p>
  <h3>On some airports</h3>
  <ul>
    <li><b>New planes:</b> a round starts on a space with a die sign? Then new planes come in, 2 to 5 spaces ahead, one for each sign.</li>
    <li><b>Turns:</b> on some spaces the axis must lean as shown when you fly on.</li>
    <li><b>Fuel:</b> one die each round. You lose as much fuel as it shows. No die there costs 6. Below 0 you crash.</li>
    <li><b>Leak:</b> after the engines you lose the difference of both dice and 1 more.</li>
    <li><b>Wind:</b> after the axis dice, the wind turns as far as the plane leans. Its number is added to your speed, also in round 7.</li>
    <li><b>Ice brakes:</b> both must place the same number in one round: first 2, then 3, 4 and 5. You need all of them to land.</li>
    <li><b>Trainee:</b> place a die that is different from the token next to you. Then take this token and place it like a die. All tokens must be gone at the end.</li>
    <li><b>Clock:</b> you have 60 seconds for your dice. Dice that are left do not count.</li>
    <li><b>Skills:</b> before the flight you can pick them together.</li>
  </ul>
  <p>The airports are our own.</p>`;

// Name and effect of the skills.
const SKILL = {
  first: ['First look', 'Who starts the round can roll one die again before the first die is placed.'],
  level: ['Steady hands', 'Two equal dice on the axis bring a coffee.'],
  flip: ['Turn over', 'Once in the game, each of you can turn a die to its other side.'],
  power: ['Full power', 'Two equal dice on the engines bring a new roll, if there is one left.'],
  extra: ['Extra die', 'A die on the gear and one on the flaps in the same round? Then the copilot places an extra die on any field.'],
  swap: ['Helping hand', 'Once each round, you can swap one die with each other.'],
};
// Help for each part of the cockpit.
const TIPS = {
  Height: 'You go down 1000 ft each round. The plan is the right height for your distance.',
  Distance: 'Spaces to the airport. The plan is the right distance for this round.',
  Axis: 'Both place one die here each round. The plane leans to the higher die. At 3 you crash.',
  Engines: 'Both place one die here each round. The sum is your speed: gray stays, blue flies 1 space, orange flies 2.',
  Radio: 'A die removes one plane. 1 is your own space, 2 is the next one, and so on.',
  Gear: 'The pilot opens all 3, in any order. Each one moves the mark between gray and blue up by 1. You need all to land.',
  Flaps: 'The copilot opens all 4 in order, from left to right. Each one moves the mark between blue and orange up by 1. You need all to land.',
  Brakes: 'The pilot sets them in order: 2, then 4, then 6. To land, your speed must not be higher than your brakes.',
  'Ice brakes': 'Both place the same number in one round, in order: 2, 3, 4, 5. You need all to land.',
  Coffee: 'Any die brings a cup. A cup changes a die by 1. You can have 3 cups.',
  Fuel: 'Place one die here each round. You lose as much fuel as it shows. No die costs 6.',
  Leak: 'After the engines you lose the difference of both dice and 1 more.',
  Wind: 'The wind turns as far as the plane leans. Its number is added to your speed.',
  Trainee: 'Place a die that is different from the token next to you. Then place this token like a die.',
};
const titled = (name, text = name) => tip(text, TIPS[name]);
const ACTIVE = ['first', 'flip', 'swap'];

const REASONS = {
  spin: 'The plane tilted too far.', collision: 'You hit another plane.', overshoot: 'You flew past the airport.',
  missing: 'A die was missing on the axis or the engines.', traffic: 'There were still planes in the way.',
  switches: 'Gear or flaps were not open.', tilted: 'The plane was not level.', fast: 'You were too fast for your brakes.',
  fuel: 'You ran out of fuel.', turn: 'You missed a turn.', trainee: 'The trainee still has tokens.', ice: 'The ice brakes were not ready.',
  short: 'You are too low, and the airport is still far.',
};
const NEWS = {
  'moved-0': 'The plane stays.', 'moved-1': 'You fly 1 space.', 'moved-2': 'You fly 2 spaces.',
  'radio-hit': 'Radio: one plane is gone.', 'radio-miss': 'Radio: no plane there.',
};
export const story = (game) => game.news.length > 0 && { news: game.news[0], round: game.round, n: Object.keys(game.placed).length };

function roundName(round) {
  return `Round ${round}`;
}

export const tell = ({ news, round }) => html`<small>${roundName(round)}</small> ${NEWS[news]}`;
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

function pipDot(value, i) {
  return html`<i class="${PIPS[value].includes(i + 1) ? 'on' : ''}"></i>`;
}

const die = (value, role) => html`<span class="die ${role}">${value
  ? Array.from({ length: 9 }, (_, i) => pipDot(value, i)) : '?'}</span>`;

function extraTurn(role, special, game) {
  if (role && special && !game.trade && toAct(game) === role) {
    if (game.held) return 'token';
    return 'bonus';
  }
  return null;
}

function slotContent(placed, open, label) {
  if (placed) return die(placed.value, placed.role);
  if (open) return ':tick:';
  return label;
}

function speedClass(n, low, high) {
  if (n <= low) return 'stay';
  if (n <= high) return 'one';
  return 'two';
}

// The plane from behind, in front of the horizon. Its wing tips point to the numbers: left is the pilot, right the copilot.
const TILT = 15; // degrees for each step
function tiltMark(n, side, axis) {
  const angle = n * TILT * side;
  const now = axis * side === -n || (n === 0 && axis === 0);
  const x = 120 + side * 101;
  return html`<g transform="rotate(${angle} 120 70)" class="${n === 3 ? 'crash' : ''} ${now ? 'now' : ''}"><circle cx="${x}" cy="70" r="9"/><text x="${x}" y="74.5" transform="rotate(${-angle} ${x} 70)">${n}</text></g>`;
}
function tiltPicture(game) {
  const axis = Math.max(-3, Math.min(3, game.axis));
  return html`<div class="tilt" role="img" aria-label="Axis ${game.axis}"><svg viewBox="0 0 240 150" aria-hidden="true">
      <defs><clipPath id="st-window"><rect width="240" height="150" rx="16"/></clipPath></defs>
      <g clip-path="url(#st-window)"><image href="./skyteam/art/horizon.webp" x="0" y="-50" width="240" height="240" preserveAspectRatio="none"/></g>
      ${[-1, 1].map((side) => [0, 1, 2, 3].map((n) => tiltMark(n, side, axis)))}
      <image class="st-plane" href="./skyteam/art/plane.webp" x="28" y="45" width="184" height="49" style="rotate:${-axis * TILT}deg"/></svg>
    <small class="${Math.abs(game.axis) >= 2 ? 'bad' : ''}">${axisText(game)}</small></div>`;
}

function axisText(game) {
  if (game.axis === 0) return 'level';
  return `${Math.abs(game.axis)} to ${game.axis > 0 ? 'pilot' : 'copilot'}`;
}

function brakeGoal(game, count, brake) {
  if (has(game, 'ice')) return goal(count('ice') === 8, `Ice brakes ${count('ice') / 2}/4`);
  return goal(brake > 0, brake ? `Landing speed up to ${brake}` : 'No brakes yet');
}

function canUseSkill(id, game, role, other) {
  if (id === 'first') return !game.used.includes(id) && !Object.keys(game.placed).length;
  if (id === 'flip') return !game.spent.includes(`flip-${role}`);
  return !game.used.includes(id) && game.dice[other].some((d) => !d.used);
}

function rangeText(a, b) {
  if (a < 0 && b > 0) return 'level or 1';
  if (b > 0) {
    if (a === b) return `← ${b}`;
    return `← ${a}–${b}`;
  }
  if (a === b) return `${-a} →`;
  return `${-b}–${-a} →`;
}

function turnText(mine, picked, players, idOf, game) {
  if (mine) {
    if (picked) return 'Tap a bright field.';
    return 'Your turn. Pick a die.';
  }
  return `${nameOf(players, idOf(game.turn))} places a die. Silence, please.`;
}

function spaceClass(i, game, n) {
  if (i < game.position) return 'past';
  if (n) return 'busy';
  return 'free';
}

function radioNumber(i, game) {
  if (i < game.position) return null;
  if (i - game.position < 6) return html`:radio:${i - game.position + 1}`;
  return html`–`;
}

function planesHtml(n, i, game) {
  if (n > 2) return html`${n}:plane:`;
  if (n) return html`${':plane:'.repeat(n)}`;
  if (i < game.position) return null;
  return html`:tick:`;
}

function leanText(sign, game) {
  return `Lean 1 changes it to ${sign(windOf({ wind: (game.wind + 1) % 20 }))} or ${sign(windOf({ wind: (game.wind + 19) % 20 }))}.`;
}

function rollText(chosen) {
  return `Roll ${chosen.length} again`;
}

function smallHint(hint) {
  return html`<small>${hint}</small>`;
}

function leftSlot(name) {
  return `${name}-p`;
}

function rightSlot(name) {
  return `${name}-c`;
}

function tokensGoal(game) {
  return `Tokens left: ${game.tokens.length}`;
}

function pickTitle(game) {
  return `Skills: pick ${game.skills.length}`;
}

function skillButton(game, id, choosing) {
  return html`<button class="skill ${game.skills.includes(id) ? 'chosen' : ''}" ${choosing && !game.skills.includes(id) ? '' : 'disabled'}
      data-send="${json({ t: 'choose', id })}"><b>${SKILL[id][0]}</b><small>${SKILL[id][1]}</small></button>`;
}

function lostReason(game) {
  return html`<p class="center">${REASONS[game.reason]}</p>`;
}

function waitText(players, idOf, other) {
  return `Wait for ${nameOf(players, idOf(other))}…`;
}

function giveDie(d, role) {
  return html`<button class="die-button" data-send="${json({ t: 'trade', die: d.id })}" aria-label="Die ${d.value}">${die(d.value, role)}</button>`;
}

function rollKey(d) {
  return `r${d.id}`;
}

function rollSheet(chosen) {
  return html`<div class="cta"><button class="primary" data-send="${json({ t: 'pick', dice: chosen.map((d) => d.id) })}">${chosen.length ? rollText(chosen) : 'Keep all'}</button></div>`;
}

function skillChoice(id, picked) {
  return html`<button class="mini" data-send="${json({ t: 'skill', id, die: picked.id })}">${SKILL[id][0]}</button>`;
}

function youTag() {
  return html`<i class="you">${'(You)'}</i>`;
}

function turnSign(leaning, game, i) {
  return html`<small class="turn-sign">${leaning(game.turns[i])}</small>`;
}

function newPlanes(game, i) {
  return html`<small aria-label="New planes: ${game.traffic[i]}">+${':dice:'.repeat(game.traffic[i])}</small>`;
}

function iceSlot(n) {
  return `ice-c${n}`;
}

function fuelText(game) {
  return `Fuel: ${game.fuel}`;
}

function leanNote(sign, game) {
  return html`<small>${leanText(sign, game)}</small>`;
}

function tokenTag(n) {
  return html`<b class="trainee-token">${n}</b>`;
}

function render({ me, players, game }, local) {
  const { role, phase } = game;
  const other = role === 'pilot' ? 'copilot' : 'pilot';
  const idOf = (r) => Object.keys(game.roles).find((id) => game.roles[id] === r);
  const special = game.trade || game.held || game.bonus;
  const mine = role && phase === 'dice' && !game.reroll && !special && game.turn === role;
  const extra = extraTurn(role, special, game);
  const extraValue = extra && (game.held?.value ?? game.bonus);
  const picked = mine ? game.dice[role].find((d) => d.id === local.die && !d.used) : null;
  const change = picked ? local.change ?? 0 : 0;
  const value = picked ? picked.value + change : null;
  const last = game.planes.length - 1;

  const slot = (id, note) => {
    const s = SLOTS.find((x) => x.id === id);
    const placed = game.placed[id];
    const ok = extra ? canPlace(game, role, id, extraValue, extra) : picked && canPlace(game, role, id, value);
    const action = extra ? { t: 'extra', slot: id } : { t: 'place', die: picked?.id, change, slot: id };
    const open = game.switches[id];
    const label = s.values.length === 6 ? note ?? '' : s.values.join('/');
    // Flaps and brakes go in order. So the later ones are pale until it is their turn.
    const n = Number(id.at(-1));
    const later = ['flaps', 'brakes', 'ice'].includes(s.group) && n > 1 && !game.switches[`${id.slice(0, -1)}${n - 1}`];
    return html`<button class="slot ${later ? 'later' : ''} ${s.role ?? 'any'} ${ok ? 'target' : ''} ${open ? 'open' : ''}" ${ok ? '' : 'disabled'}
      data-send="${json(action)}" data-set='{"die":null,"change":null}'
      aria-label="${id} ${placed ? placed.value : label}">${slotContent(placed, open, label)}</button>`;
  };
  const box = (title, ids, extra = '', note = undefined, look = '', hint = '') => html`<section class="gauge ${look}"><h3>${typeof title === 'string' ? titled(title) : title}${hint && smallHint(hint)}</h3><div class="slots">${ids.map((id) => slot(id, note))}</div>${extra}</section>`;
  // Both must place a die here in each round. The picture is between the two dice.
  const duty = (title, name, middle) => {
    const open = phase === 'dice' && [`${name}-p`, `${name}-c`].filter((id) => !game.placed[id]).length;
    return html`<section class="gauge duty">${slot(leftSlot(name))}<div class="middle"><h3>${titled(title)}<small class="${open ? 'must' : ''}">${phase === 'dice' && !open ? ':tick:' : 'mandatory each round'}</small></h3>${middle}</div>${slot(rightSlot(name))}</section>`;
  };
  const { low, high, brake } = game.marks;
  const wind = windOf(game);
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
  const speeds = Array.from({ length: 11 + (game.wind === null ? 0 : 2) }, (_, i) => i + 2);
  const speed = html`<div class="speed" role="img" aria-label="Speed ${game.speed ?? 'open'}, marks at ${low} and ${high}">${speeds.map((n) =>
    html`<i class="${speedClass(n, low, high)} ${n === game.speed || (n === speeds.at(-1) && game.speed > n) || (n === 2 && game.speed !== null && game.speed < 2) ? 'now' : ''}">${n}</i>`)}</div>
    <p class="speed-key"><span class="stay">stay</span><span class="one">1 space</span><span class="two">2 spaces</span></p>`;
  const axis = tiltPicture(game);

  // The way from the side. Each space is one column, like in the row below.
  const at = (space, round) => [((space + 0.5) / game.planes.length) * 100, 20 + ((round - 1) / (ROUNDS - 1)) * 56];
  const [x, y] = at(game.position, Math.min(ROUNDS, game.speed === null ? game.round : game.round + 1));
  const sky = html`<div class="sky" role="img" aria-label="Your plane: space ${game.position + 1} of ${game.planes.length}, round ${game.round} of ${ROUNDS}">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: ROUNDS }, (_, i) => html`<line x1="0" x2="100" y1="${at(0, i + 1)[1]}" y2="${at(0, i + 1)[1]}"/>`)}
      <rect class="here" x="${(game.position / game.planes.length) * 100}" y="0" width="${100 / game.planes.length}" height="100"/>
      ${game.planes.slice(1).map((_, i) => html`<line class="space" y1="0" y2="100" x1="${((i + 1) / game.planes.length) * 100}" x2="${((i + 1) / game.planes.length) * 100}"/>`)}
      <path class="plan" d="M${at(0, 1).join(' ')} L${at(last, ROUNDS).join(' ')}"/><path d="M${x} ${y} L${at(last, ROUNDS).join(' ')}"/></svg>
    <b class="me" style="left:${(game.position / game.planes.length) * 100}%;width:${100 / game.planes.length}%;top:${y}%;translate:0 -${y}%"><img src="./skyteam/art/plane-side.webp" alt="" draggable="false"><small>You</small></b></div>`;
  const plan = flightPlan(game);
  const spaces = (n) => (n === 1 ? '1 space' : `${n} spaces`);
  const height = html`<dl class="flight-plan ${plan.state}" aria-label="Height and distance">
    <div><dt>${titled('Height')}</dt><dd><b>${`${plan.height} ft`}</b><small>${`plan: ${plan.planHeight} ft`}</small></dd></div>
    <div><dt>${titled('Distance')}</dt><dd><b>${spaces(plan.distance)}</b><small>${`plan: ${plan.planDistance}`}</small></dd></div>
    <p>${{ good: 'On plan', late: 'Too far away: fly faster', early: 'Too close: fly slower' }[plan.state]}</p></dl>`;
  const busy = game.planes.reduce((a, b) => a + b, 0);
  const count = (group) => SLOTS.filter((s) => s.group === group && game.switches[s.id]).length;
  const way = last - game.position;
  const goals = html`<ul class="goals" aria-label="To land you need">
    ${goal(!way, way ? `Airport: ${way} more` : 'At the airport')}${goal(!busy, busy ? `Planes: ${busy}` : 'The way is free')}
    ${goal(count('gear') === 3, `Gear ${count('gear')}/3`)}${goal(count('flaps') === 4, `Flaps ${count('flaps')}/4`)}
    ${goal(game.axis === 0, 'Axis level')}${brakeGoal(game, count, brake)}
    ${has(game, 'trainee') && goal(!game.tokens.length, tokensGoal(game))}</ul>`;

  const canUse = (id) => game.skills.includes(id) && (canUseSkill(id, game, role, other));
  const choosing = role && phase === 'talk' && game.round === 1 && game.skills.length > 0;
  const skills = game.skills.length > 0 && html`<section class="gauge skills"><h3>${choosing ? pickTitle(game) : 'Skills'}</h3>
    ${(choosing ? SKILLS : game.skills).map((id) => skillButton(game, id, choosing))}</section>`;
  const leaning = (list) => {
    const [a, b] = [Math.min(...list), Math.max(...list)];
    return rangeText(a, b);
  };

  let bar;
  if (!role) bar = html`<p class="center">You are watching.</p>`;
  else if (phase === 'over') {
    bar = html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'Safe landing! Clap, clap.' : 'Crash!'}</p>${!game.won && lostReason(game)}`;
  } else if (phase === 'talk') {
    const ready = game.ready.includes(role);
    bar = html`<p class="center">Round ${game.round}. Talk about your plan now. After the roll you must be silent.</p>
      <div class="cta"><button class="primary" data-send='{"t":"ready"}' ${ready ? 'disabled' : ''}>${ready ? waitText(players, idOf, other) : 'Roll the dice'}</button></div>`;
  } else if (extra) {
    bar = html`<p class="center">${extra === 'token' ? 'The trainee helps. Place this token.' : 'Extra die! Place it on any field.'}</p>
      <div class="row center">${die(extraValue, extra === 'token' ? role : 'any')}<button class="quiet mini" data-send='{"t":"extra","slot":null}'>Put it away</button></div>`;
  } else if (game.trade && game.trade.role !== role) {
    bar = html`<p class="center">${nameOf(players, idOf(other))} wants to swap a die. Which one do you give?</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => giveDie(d, role))}</div>`;
  } else if (special) {
    bar = html`<p class="center">Wait for the other pilot.</p>`;
  } else if (game.reroll) {
    const chosen = game.dice[role].filter((d) => !d.used && local[`r${d.id}`]);
    bar = html`<p class="center">${game.reroll.mine ? 'Wait for the other pilot.' : 'New roll: tap the dice you want to roll again.'}</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => html`<button class="die-button ${local[rollKey(d)] ? 'chosen' : ''}"
        data-set="${json({ [rollKey(d)]: true })}" ${game.reroll.mine ? 'disabled' : ''} aria-label="Die ${d.value}">${die(d.value, role)}</button>`)}</div>
      ${!game.reroll.mine && rollSheet(chosen)}`;
  } else {
    bar = html`<p class="center">${turnText(mine, picked, players, idOf, game)}</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => html`<button class="die-button ${picked?.id === d.id ? 'chosen' : ''}" ${mine ? '' : 'disabled'}
        data-set="${json({ die: d.id })}" aria-label="Die ${d.value}">${die(picked?.id === d.id ? value : d.value, role)}</button>`)}
      ${picked && game.coffee > 0 && html`<span class="coffee-change">
        <button data-put="${json({ change: change - 1 })}" ${value <= 1 || Math.abs(change - 1) > game.coffee ? 'disabled' : ''} aria-label="One less, with coffee">−1</button>:coffee:
        <button data-put="${json({ change: change + 1 })}" ${value >= 6 || Math.abs(change + 1) > game.coffee ? 'disabled' : ''} aria-label="One more, with coffee">+1</button></span>`}
      ${game.rerolls > 0 && !picked && html`<button class="mini" data-send='{"t":"reroll"}'>New roll (${game.rerolls})</button>`}
      ${picked && ACTIVE.filter(canUse).map((id) => skillChoice(id, picked))}</div>`;
  }
  const final = game.round === ROUNDS;
  // A long name is cut off, but "(You)" always stays.
  const seatName = (role) => {
    const own = players.find((p) => p.id === idOf(role))?.plain;
    return html`<small>${plain(own ?? nameOf(players, idOf(role)))}</small>${own && youTag()}`;
  };
  const left = (r) => Array.from({ length: game.dice[r].filter((d) => !d.used).length }, () => html`<i></i>`);
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', `${game.round} of ${ROUNDS}`)}${icons('Coffee', ':coffee:', game.coffee, MAX_COFFEE, `${game.coffee}/${MAX_COFFEE}`)}${countdown(game.left)}
      ${phase !== 'over' && steps(['Talk', 'Place dice in silence'], phase === 'talk' ? 0 : 1)}</div>
    <section class="flight">${sky}${height}
    <ol class="route" aria-label="Way to ${AIRPORTS[game.airport - 1].name}">${game.planes.map((n, i) => html`<li class="${i === game.position ? 'here' : ''} ${spaceClass(i, game, n)}">
      <small class="radio-number">${radioNumber(i, game)}</small>
      <b aria-label="Planes: ${n}">${planesHtml(n, i, game)}</b>
      ${game.turns[i] && turnSign(leaning, game, i)}${game.traffic[i] > 0 && newPlanes(game, i)}</li>`)}</ol>
    ${goals}</section>
    ${game.news.length > 0 && html`<p class="news center">${NEWS[game.news[0]]}</p>`}
    ${game.arrivals.length > 0 && phase === 'talk' && html`<p class="news center">New planes: ${game.arrivals.length}</p>`}
    ${final && phase !== 'over' && html`<p class="news center">Final round: speed must be ${brake} or less. No planes, all green, level.</p>`}
    ${choosing && skills}
    <div class="cockpit">
      <header class="seats"><b class="pilot">${'Pilot'}${seatName('pilot')}<em>${left('pilot')}</em></b><b class="copilot">${'Copilot'}${seatName('copilot')}<em>${left('copilot')}</em></b></header>
      ${duty('Axis', 'axis', axis)}
      ${duty('Engines', 'engine', speed)}
      <section class="gauge duty antennas">${slot('radio-p', ':radio:')}<div class="middle"><h3>${titled('Radio')}</h3><small>1 clears a plane on your space, 2 on the next</small></div>${slot('radio-c1', ':radio:')}${slot('radio-c2', ':radio:')}</section>
      ${box('Gear', ['gear-1', 'gear-2', 'gear-3'], '', '', 'of-pilot', 'any order')}
      ${box('Flaps', ['flap-1', 'flap-2', 'flap-3', 'flap-4'], '', '', 'of-copilot', html`in order :arrow:`)}
      ${has(game, 'ice') ? box('Ice brakes', [1, 2, 3, 4].map((n) => `ice-p${n}`), html`<div class="slots">${[1, 2, 3, 4].map((n) => slot(iceSlot(n)))}</div>`, '', '', html`in order :arrow:`)
    : box('Brakes', ['brake-1', 'brake-2', 'brake-3'], '', '', 'of-pilot', html`in order :arrow:`)}
      ${box('Coffee', ['coffee-1', 'coffee-2', 'coffee-3'], '', ':coffee:', '', 'for both')}
      ${has(game, 'fuel') && box(titled('Fuel', `Fuel: ${game.fuel}`), ['fuel-1'])}
      ${has(game, 'leak') && html`<section class="gauge"><h3>${titled('Leak', fuelText(game))}</h3><small>Leak: play equal engine dice.</small></section>`}
      ${game.wind !== null && html`<section class="gauge"><h3>${titled('Wind')}</h3><b class="wind">${sign(wind)}</b>${windOf({ wind: (game.wind + 1) % 20 }) !== windOf({ wind: (game.wind + 19) % 20 }) && leanNote(sign, game)}</section>`}
      ${has(game, 'trainee') && html`<section class="gauge"><h3>${titled('Trainee')}</h3><div class="slots">${slot('trainee-p', '≠')}${game.tokens.map((n) => tokenTag(n))}${slot('trainee-c', '≠')}</div></section>`}
      ${!choosing && skills}
    </div>
    <div class="sheet dock own ${mine ? 'my-turn' : ''}">${bar}</div></div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send,
  render,
  keyOf: (g) => `${g.round}${g.phase}${Object.keys(g.placed).length}${Boolean(g.reroll)}${json([g.trade, g.held, g.bonus])}`,
}));
