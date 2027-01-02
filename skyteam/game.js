import { countdown, withClock } from '../shared/clock.js';
import { holder } from '../shared/roles.js';
import { goal, html, icons, json, mountScreen, nameOf, plain, stat, steps } from '../shared/screen.js';
import { tip } from '../shared/tips.js';
import { AIRPORTS, MAX_COFFEE, ROUNDS, SKILLS, SLOTS, canPlace, isLater, flightPlan, has, newGame, toAct, windOf } from './rules.js';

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

const sign = (n) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
const leaning = (list) => rangeText(Math.min(...list), Math.max(...list));
const spaces = (n) => (n === 1 ? '1 space' : `${n} spaces`);
const inOrder = html`in order :arrow:`;

// All that the parts of the screen need to know.
function seatOf({ me, players, game }, local) {
  const { role, phase } = game;
  const special = game.trade || game.held || game.bonus;
  const mine = role && phase === 'dice' && !game.reroll && !special && game.turn === role;
  const extra = extraTurn(role, special, game);
  const picked = mine ? game.dice[role].find((d) => d.id === local.die && !d.used) : null;
  const change = picked ? local.change ?? 0 : 0;
  return {
    me, players, game, local, role, phase, special, mine, extra, picked, change,
    other: role === 'pilot' ? 'copilot' : 'pilot',
    idOf: (r) => Object.keys(game.roles).find((id) => game.roles[id] === r),
    extraValue: extra && (game.held?.value ?? game.bonus),
    value: picked ? picked.value + change : null,
    open: role ? game.dice[role].filter((d) => !d.used) : [],
    choosing: role && phase === 'talk' && game.round === 1 && game.skills.length > 0,
  };
}

// ---- The cockpit ----

// A field for a die. Later fields are pale until it is their turn.
function slotHtml({ game, role, extra, extraValue, picked, change, value }, id, note = '') {
  const s = SLOTS.find((x) => x.id === id);
  const placed = game.placed[id];
  const ok = extra ? canPlace(game, role, id, extraValue, extra) : picked && canPlace(game, role, id, value);
  const action = extra ? { t: 'extra', slot: id } : { t: 'place', die: picked?.id, change, slot: id };
  const open = game.switches[id];
  const label = s.values.length === 6 ? note : s.values.join('/');
  return html`<button class="slot ${isLater(game, s) ? 'later' : ''} ${s.role ?? 'any'} ${ok ? 'target' : ''} ${open ? 'open' : ''}" ${ok ? '' : 'disabled'}
      data-send="${json(action)}" data-set='{"die":null,"change":null}'
      aria-label="${id} ${placed ? placed.value : label}">${slotContent(placed, open, label)}</button>`;
}

// A part of the cockpit with its fields.
function boxHtml(seat, title, ids, { more = '', note, look = '', hint = '' } = {}) {
  const head = typeof title === 'string' ? titled(title) : title;
  return html`<section class="gauge ${look}"><h3>${head}${hint && smallHint(hint)}</h3><div class="slots">${ids.map((id) => slotHtml(seat, id, note))}</div>${more}</section>`;
}

// Both must place a die here in each round. The picture is between the two dice.
function dutyHtml(seat, title, name, middle) {
  const { game, phase } = seat;
  const open = phase === 'dice' && [leftSlot(name), rightSlot(name)].some((id) => !game.placed[id]);
  const done = phase === 'dice' && !open;
  return html`<section class="gauge duty">${slotHtml(seat, leftSlot(name))}<div class="middle"><h3>${titled(title)}<small class="${open ? 'must' : ''}">${done ? ':tick:' : 'mandatory each round'}</small></h3>${middle}</div>${slotHtml(seat, rightSlot(name))}</section>`;
}

// Is this the number of the speed now? The ends also stand for all that is beyond them.
function isSpeed(n, speed, top) {
  if (speed === null) return false;
  return n === Math.max(2, Math.min(top, speed));
}

function speedHtml({ game }) {
  const { low, high } = game.marks;
  const speeds = Array.from({ length: 11 + (game.wind === null ? 0 : 2) }, (_, i) => i + 2);
  return html`<div class="speed" role="img" aria-label="Speed ${game.speed ?? 'open'}, marks at ${low} and ${high}">${speeds.map((n) =>
    html`<i class="${speedClass(n, low, high)} ${isSpeed(n, game.speed, speeds.at(-1)) ? 'now' : ''}">${n}</i>`)}</div>
    <p class="speed-key"><span class="stay">stay</span><span class="one">1 space</span><span class="two">2 spaces</span></p>`;
}

const radioHtml = (seat) => html`<section class="gauge duty antennas">${slotHtml(seat, 'radio-p', ':radio:')}<div class="middle"><h3>${titled('Radio')}</h3><small>1 clears a plane on your space, 2 on the next</small></div>${slotHtml(seat, 'radio-c1', ':radio:')}${slotHtml(seat, 'radio-c2', ':radio:')}</section>`;

function brakesHtml(seat) {
  if (!has(seat.game, 'ice')) return boxHtml(seat, 'Brakes', ['brake-1', 'brake-2', 'brake-3'], { look: 'of-pilot', hint: inOrder });
  const slots = [1, 2, 3, 4].map((n) => slotHtml(seat, iceSlot(n)));
  return boxHtml(seat, 'Ice brakes', ['ice-p1', 'ice-p2', 'ice-p3', 'ice-p4'], { more: html`<div class="slots">${slots}</div>`, hint: inOrder });
}

function windHtml({ game }) {
  const changes = windOf({ wind: (game.wind + 1) % 20 }) !== windOf({ wind: (game.wind + 19) % 20 });
  return html`<section class="gauge"><h3>${titled('Wind')}</h3><b class="wind">${sign(windOf(game))}</b>${changes && leanNote(sign, game)}</section>`;
}

const traineeHtml = (seat) => html`<section class="gauge"><h3>${titled('Trainee')}</h3><div class="slots">${slotHtml(seat, 'trainee-p', '≠')}${seat.game.tokens.map((n) => tokenTag(n))}${slotHtml(seat, 'trainee-c', '≠')}</div></section>`;
const leakHtml = ({ game }) => html`<section class="gauge"><h3>${titled('Leak', fuelText(game))}</h3><small>Leak: play equal engine dice.</small></section>`;

function skillsHtml({ game, choosing }) {
  if (!game.skills.length) return html``;
  return html`<section class="gauge skills"><h3>${choosing ? pickTitle(game) : 'Skills'}</h3>
    ${(choosing ? SKILLS : game.skills).map((id) => skillButton(game, id, choosing))}</section>`;
}

// A long name is cut off, but "(You)" always stays.
function crewName({ players, idOf }, role) {
  const own = players.find((p) => p.id === idOf(role))?.plain;
  return html`<small>${plain(own ?? nameOf(players, idOf(role)))}</small>${own && youTag()}`;
}

const diceLeft = ({ game }, role) => game.dice[role].filter((d) => !d.used).map(() => html`<i></i>`);

function cockpitHtml(seat) {
  const { game, choosing } = seat;
  return html`<div class="cockpit">
      <header class="seats"><b class="pilot">${'Pilot'}${crewName(seat, 'pilot')}<em>${diceLeft(seat, 'pilot')}</em></b><b class="copilot">${'Copilot'}${crewName(seat, 'copilot')}<em>${diceLeft(seat, 'copilot')}</em></b></header>
      ${dutyHtml(seat, 'Axis', 'axis', tiltPicture(game))}
      ${dutyHtml(seat, 'Engines', 'engine', speedHtml(seat))}
      ${radioHtml(seat)}
      ${boxHtml(seat, 'Gear', ['gear-1', 'gear-2', 'gear-3'], { look: 'of-pilot', hint: 'any order' })}
      ${boxHtml(seat, 'Flaps', ['flap-1', 'flap-2', 'flap-3', 'flap-4'], { look: 'of-copilot', hint: inOrder })}
      ${brakesHtml(seat)}
      ${boxHtml(seat, 'Coffee', ['coffee-1', 'coffee-2', 'coffee-3'], { note: ':coffee:', hint: 'for both' })}
      ${has(game, 'fuel') && boxHtml(seat, titled('Fuel', fuelText(game)), ['fuel-1'])}
      ${has(game, 'leak') && leakHtml(seat)}
      ${game.wind !== null && windHtml(seat)}
      ${has(game, 'trainee') && traineeHtml(seat)}
      ${!choosing && skillsHtml(seat)}
    </div>`;
}

// ---- The flight ----

// The way from the side. Each space is one column, like in the row below.
function skyHtml({ game }) {
  const count = game.planes.length;
  const at = (space, round) => [((space + 0.5) / count) * 100, 20 + ((round - 1) / (ROUNDS - 1)) * 56];
  const [x, y] = at(game.position, Math.min(ROUNDS, game.speed === null ? game.round : game.round + 1));
  const end = at(count - 1, ROUNDS).join(' ');
  const left = (game.position / count) * 100;
  const heights = Array.from({ length: ROUNDS }, (_, i) => at(0, i + 1)[1]);
  const borders = game.planes.slice(1).map((_, i) => ((i + 1) / count) * 100);
  return html`<div class="sky" role="img" aria-label="Your plane: space ${game.position + 1} of ${count}, round ${game.round} of ${ROUNDS}">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${heights.map((h) => heightLine(h))}
      <rect class="here" x="${left}" y="0" width="${100 / count}" height="100"/>
      ${borders.map((b) => borderLine(b))}
      <path class="plan" d="M${at(0, 1).join(' ')} L${end}"/><path d="M${x} ${y} L${end}"/></svg>
    <b class="me" style="left:${left}%;width:${100 / count}%;top:${y}%;translate:0 -${y}%"><img src="./skyteam/art/plane-side.webp" alt="" draggable="false"><small>You</small></b></div>`;
}
const heightLine = (h) => html`<line x1="0" x2="100" y1="${h}" y2="${h}"/>`;
const borderLine = (b) => html`<line class="space" y1="0" y2="100" x1="${b}" x2="${b}"/>`;

const PLAN_TEXT = { good: 'On plan', late: 'Too far away: fly faster', early: 'Too close: fly slower' };
const feet = (n) => `${n} ft`;
const planned = (text) => `plan: ${text}`;

function heightHtml({ game }) {
  const plan = flightPlan(game);
  return html`<dl class="flight-plan ${plan.state}" aria-label="Height and distance">
    <div><dt>${titled('Height')}</dt><dd><b>${feet(plan.height)}</b><small>${planned(feet(plan.planHeight))}</small></dd></div>
    <div><dt>${titled('Distance')}</dt><dd><b>${spaces(plan.distance)}</b><small>${planned(plan.planDistance)}</small></dd></div>
    <p>${PLAN_TEXT[plan.state]}</p></dl>`;
}

// What is still missing for the landing.
function goalsHtml({ game }) {
  const busy = game.planes.reduce((a, b) => a + b, 0);
  const count = (group) => SLOTS.filter((s) => s.group === group && game.switches[s.id]).length;
  const way = game.planes.length - 1 - game.position;
  return html`<ul class="goals" aria-label="To land you need">
    ${goal(!way, way ? `Airport: ${way} more` : 'At the airport')}${goal(!busy, busy ? `Planes: ${busy}` : 'The way is free')}
    ${goal(count('gear') === 3, `Gear ${count('gear')}/3`)}${goal(count('flaps') === 4, `Flaps ${count('flaps')}/4`)}
    ${goal(game.axis === 0, 'Axis level')}${brakeGoal(game, count, game.marks.brake)}
    ${has(game, 'trainee') && goal(!game.tokens.length, tokensGoal(game))}</ul>`;
}

const spaceHtml = (game, n, i) => html`<li class="${i === game.position ? 'here' : ''} ${spaceClass(i, game, n)}">
      <small class="radio-number">${radioNumber(i, game)}</small>
      <b aria-label="Planes: ${n}">${planesHtml(n, i, game)}</b>
      ${game.turns[i] && turnSign(leaning, game, i)}${game.traffic[i] > 0 && newPlanes(game, i)}</li>`;

// ---- The own part at the bottom ----

const overBar = ({ game }) => html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'Safe landing! Clap, clap.' : 'Crash!'}</p>${!game.won && lostReason(game)}`;

function talkBar({ game, role, players, idOf, other }) {
  const ready = game.ready.includes(role);
  return html`<p class="center">Round ${game.round}. Talk about your plan now. After the roll you must be silent.</p>
      <div class="cta"><button class="primary" data-send='{"t":"ready"}' ${ready ? 'disabled' : ''}>${ready ? waitText(players, idOf, other) : 'Roll the dice'}</button></div>`;
}

const extraBar = ({ extra, extraValue, role }) => html`<p class="center">${extra === 'token' ? 'The trainee helps. Place this token.' : 'Extra die! Place it on any field.'}</p>
      <div class="row center">${die(extraValue, extra === 'token' ? role : 'any')}<button class="quiet mini" data-send='{"t":"extra","slot":null}'>Put it away</button></div>`;

const tradeBar = ({ players, idOf, other, open, role }) => html`<p class="center">${nameOf(players, idOf(other))} wants to swap a die. Which one do you give?</p>
      <div class="row center">${open.map((d) => giveDie(d, role))}</div>`;

// A new roll: both pick dice.
function rollBar({ game, role, open, local }) {
  const waits = game.reroll.mine;
  const button = (d) => html`<button class="die-button ${local[rollKey(d)] ? 'chosen' : ''}"
        data-set="${json({ [rollKey(d)]: true })}" ${waits ? 'disabled' : ''} aria-label="Die ${d.value}">${die(d.value, role)}</button>`;
  return html`<p class="center">${waits ? 'Wait for the other pilot.' : 'New roll: tap the dice you want to roll again.'}</p>
      <div class="row center">${open.map(button)}</div>
      ${!waits && rollSheet(open.filter((d) => local[rollKey(d)]))}`;
}

// Coffee makes the picked die higher or lower.
function coffeeHtml({ game, change, value }) {
  const off = (next, atEnd) => (atEnd || Math.abs(next) > game.coffee ? 'disabled' : '');
  return html`<span class="coffee-change">
        <button data-put="${json({ change: change - 1 })}" ${off(change - 1, value <= 1)} aria-label="One less, with coffee">−1</button>:coffee:
        <button data-put="${json({ change: change + 1 })}" ${off(change + 1, value >= 6)} aria-label="One more, with coffee">+1</button></span>`;
}

function placeBar(seat) {
  const { game, role, mine, picked, value, players, idOf, other, open } = seat;
  const canUse = (id) => game.skills.includes(id) && canUseSkill(id, game, role, other);
  const button = (d) => html`<button class="die-button ${picked?.id === d.id ? 'chosen' : ''}" ${mine ? '' : 'disabled'}
        data-set="${json({ die: d.id })}" aria-label="Die ${d.value}">${die(picked?.id === d.id ? value : d.value, role)}</button>`;
  return html`<p class="center">${turnText(mine, picked, players, idOf, game)}</p>
      <div class="row center">${open.map(button)}
      ${picked && game.coffee > 0 && coffeeHtml(seat)}
      ${game.rerolls > 0 && !picked && html`<button class="mini" data-send='{"t":"reroll"}'>New roll (${game.rerolls})</button>`}
      ${picked && ACTIVE.filter(canUse).map((id) => skillChoice(id, picked))}</div>`;
}

function barHtml(seat) {
  const { game, role, phase, extra, special } = seat;
  if (!role) return html`<p class="center">You are watching.</p>`;
  if (phase === 'over') return overBar(seat);
  if (phase === 'talk') return talkBar(seat);
  if (extra) return extraBar(seat);
  if (game.trade && game.trade.role !== role) return tradeBar(seat);
  if (special) return html`<p class="center">Wait for the other pilot.</p>`;
  return game.reroll ? rollBar(seat) : placeBar(seat);
}

function render(view, local) {
  const seat = seatOf(view, local);
  const { game, phase, mine, choosing } = seat;
  const over = phase === 'over';
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', roundOf(game))}${icons('Coffee', ':coffee:', game.coffee, MAX_COFFEE, coffeeOf(game))}${countdown(game.left)}
      ${!over && steps(['Talk', 'Place dice in silence'], phase === 'talk' ? 0 : 1)}</div>
    <section class="flight">${skyHtml(seat)}${heightHtml(seat)}
    <ol class="route" aria-label="Way to ${AIRPORTS[game.airport - 1].name}">${game.planes.map((n, i) => spaceHtml(game, n, i))}</ol>
    ${goalsHtml(seat)}</section>
    ${game.news.length > 0 && html`<p class="news center">${NEWS[game.news[0]]}</p>`}
    ${game.arrivals.length > 0 && phase === 'talk' && html`<p class="news center">New planes: ${game.arrivals.length}</p>`}
    ${game.round === ROUNDS && !over && html`<p class="news center">Final round: speed must be ${game.marks.brake} or less. No planes, all green, level.</p>`}
    ${choosing && skillsHtml(seat)}
    ${cockpitHtml(seat)}
    <div class="sheet dock own ${mine ? 'my-turn' : ''}">${barHtml(seat)}</div></div>`;
}

const roundOf = ({ round }) => `${round} of ${ROUNDS}`;
const coffeeOf = ({ coffee }) => `${coffee}/${MAX_COFFEE}`;

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send,
  render,
  keyOf: (g) => `${g.round}${g.phase}${Object.keys(g.placed).length}${Boolean(g.reroll)}${json([g.trade, g.held, g.bonus])}`,
}));
