import { countdown, withClock } from '../shared/clock.js';
import { goal, html, icons, json, mountScreen, nameOf, plain, stat, steps } from '../shared/screen.js';
import { tip } from '../shared/tips.js';
import { AIRPORTS, MAX_COFFEE, ROUNDS, SKILLS, SLOTS, act, canPlace, flightPlan, has, newGame, toAct, viewFor, windOf } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'pilot', label: 'Who is the pilot?', choices: 'players' },
  { name: 'airport', label: 'Airport', choices: AIRPORTS.map((a, i) => [i + 1, `${i + 1}, ${a.name}`]) },
  { name: 'rerolls', label: 'Extra rolls', choices: [[1, '1, relaxed'], [0, 'None'], [2, '2']] },
];
export const create = ({ options: { pilot, airport, rerolls }, players }) =>
  newGame({ pilot, copilot: players.find((id) => id !== pilot), airport: Number(airport), rerolls: Number(rerolls ?? 0) });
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
export const tell = ({ news, round }) => html`<small>${`Round ${round}`}</small> ${NEWS[news]}`;
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = (value, role) => html`<span class="die ${role}">${value
  ? Array.from({ length: 9 }, (_, i) => html`<i class="${PIPS[value].includes(i + 1) ? 'on' : ''}"></i>`) : '?'}</span>`;

function render({ me, players, game }, local) {
  const { role, phase } = game;
  const other = role === 'pilot' ? 'copilot' : 'pilot';
  const idOf = (r) => Object.keys(game.roles).find((id) => game.roles[id] === r);
  const special = game.trade || game.held || game.bonus;
  const mine = role && phase === 'dice' && !game.reroll && !special && game.turn === role;
  const extra = role && special && !game.trade && toAct(game) === role ? (game.held ? 'token' : 'bonus') : null;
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
      aria-label="${id} ${placed ? placed.value : label}">${placed ? die(placed.value, placed.role) : open ? ':tick:' : label}</button>`;
  };
  const box = (title, ids, extra = '', note, look = '', hint = '') => html`<section class="gauge ${look}"><h3>${typeof title === 'string' ? titled(title) : title}${hint && html`<small>${hint}</small>`}</h3><div class="slots">${ids.map((id) => slot(id, note))}</div>${extra}</section>`;
  // Both must place a die here in each round. The picture is between the two dice.
  const duty = (title, name, middle) => {
    const open = phase === 'dice' && [`${name}-p`, `${name}-c`].filter((id) => !game.placed[id]).length;
    return html`<section class="gauge duty">${slot(`${name}-p`)}<div class="middle"><h3>${titled(title)}<small class="${open ? 'must' : ''}">${phase === 'dice' && !open ? ':tick:' : 'mandatory each round'}</small></h3>${middle}</div>${slot(`${name}-c`)}</section>`;
  };
  const { low, high, brake } = game.marks;
  const wind = windOf(game);
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
  const speeds = Array.from({ length: 11 + (game.wind === null ? 0 : 2) }, (_, i) => i + 2);
  const speed = html`<div class="speed" role="img" aria-label="Speed ${game.speed ?? 'open'}, marks at ${low} and ${high}">${speeds.map((n) =>
    html`<i class="${n <= low ? 'stay' : n <= high ? 'one' : 'two'} ${n === game.speed || (n === speeds.at(-1) && game.speed > n) || (n === 2 && game.speed !== null && game.speed < 2) ? 'now' : ''}">${n}</i>`)}</div>
    <p class="speed-key"><span class="stay">stay</span><span class="one">1 space</span><span class="two">2 spaces</span></p>`;
  // The plane from behind inside an authentic artificial horizon gyro dial.
  const axis = html`<div class="tilt" role="img" aria-label="Axis ${game.axis}"><svg viewBox="0 0 120 48" aria-hidden="true">
      <defs><clipPath id="st-gyro"><circle cx="60" cy="26" r="20"/></clipPath></defs>
      <circle cx="60" cy="26" r="21.5" fill="#182630"/>
      <g clip-path="url(#st-gyro)" transform="rotate(${-game.axis * 24} 60 26)">
        <rect x="34" y="2" width="52" height="24" fill="#3da5f5"/>
        <rect x="34" y="26" width="52" height="24" fill="#9c6234"/>
        <line x1="34" y1="26" x2="86" y2="26" stroke="#fff" stroke-width="1.6"/>
        <line x1="52" y1="19" x2="68" y2="19" stroke="#ffffffaa" stroke-width="1"/>
        <line x1="52" y1="33" x2="68" y2="33" stroke="#ffffff88" stroke-width="1"/>
      </g>
      <circle cx="60" cy="26" r="20.5" fill="none" stroke="#8fa6b5" stroke-width="1.8"/>
      ${[-3, -2, -1, 0, 1, 2, 3].map((n) => html`<line x1="60" y1="1" x2="60" y2="${n ? 5.5 : 7.5}" class="${Math.abs(n) === 3 ? 'crash' : ''}" transform="rotate(${n * 24} 60 26)"/>`)}
      <g transform="rotate(${-game.axis * 24} 60 26)" class="st-wings">
        <path d="M12 26.5 L49 24.5 L71 24.5 L108 26.5 L71 28.5 L49 28.5Z" fill="#ffd24d" stroke="#0d2b33" stroke-width="1.4"/>
        <circle cx="60" cy="26" r="5" fill="#fff" stroke="#0d2b33" stroke-width="1.8"/>
        <path d="M58.3 21 L60 9 L61.7 21Z" fill="#ffd24d" stroke="#0d2b33" stroke-width="1.2"/>
      </g></svg>
    <small class="${Math.abs(game.axis) === 2 ? 'bad' : ''}">${game.axis === 0 ? 'level' : `${Math.abs(game.axis)} to ${game.axis > 0 ? 'pilot' : 'copilot'}`}</small></div>`;

  // The way from the side: clouds, distant mountains, control tower, and perspective runway.
  const at = (space, round) => [((space + 0.5) / game.planes.length) * 100, 20 + ((round - 1) / (ROUNDS - 1)) * 56];
  const [x, y] = at(game.position, Math.min(ROUNDS, game.speed === null ? game.round : game.round + 1));
  const sky = html`<div class="sky" role="img" aria-label="Your plane: space ${game.position + 1} of ${game.planes.length}, round ${game.round} of ${ROUNDS}">
    <svg class="sky-scenery" viewBox="0 0 320 80" preserveAspectRatio="none" aria-hidden="true">
      <g fill="#ffffff88"><ellipse cx="46" cy="18" rx="22" ry="6"/><ellipse cx="60" cy="16" rx="14" ry="7"/><ellipse cx="176" cy="24" rx="26" ry="6"/><ellipse cx="192" cy="21" rx="16" ry="7"/><ellipse cx="272" cy="15" rx="18" ry="5"/></g>
      <path d="M0 62 L38 48 L72 58 L118 43 L162 59 L210 49 L254 60 L320 53 L320 63 L0 63Z" fill="#5e94b8" opacity=".45"/>
      <rect x="292" y="45" width="4" height="18" fill="#2c4352"/><polygon points="289,45 299,45 297,40 291,40" fill="#3a596e"/><rect x="291" y="41" width="6" height="3" fill="#9ef2ff"/>
    </svg>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: ROUNDS }, (_, i) => html`<line x1="0" x2="100" y1="${at(0, i + 1)[1]}" y2="${at(0, i + 1)[1]}"/>`)}
      <path class="plan" d="M${at(0, 1).join(' ')} L${at(last, ROUNDS).join(' ')}"/><path d="M${x} ${y} L${at(last, ROUNDS).join(' ')}"/></svg>
    <i class="runway" style="left:${at(last, 1)[0]}%"></i>
    <b class="me" style="left:${x}%;top:${y}%;translate:-50% -${y}%">:plane:<small>You</small></b></div>`;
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
    ${goal(game.axis === 0, 'Axis level')}${has(game, 'ice') ? goal(count('ice') === 8, `Ice brakes ${count('ice') / 2}/4`) : goal(brake > 0, brake ? `Landing speed up to ${brake}` : 'No brakes yet')}
    ${has(game, 'trainee') && goal(!game.tokens.length, `Tokens left: ${game.tokens.length}`)}</ul>`;

  const canUse = (id) => game.skills.includes(id) && (id === 'first' ? !game.used.includes(id) && !Object.keys(game.placed).length
    : id === 'flip' ? !game.spent.includes(`flip-${role}`) : !game.used.includes(id) && game.dice[other].some((d) => !d.used));
  const choosing = role && phase === 'talk' && game.round === 1 && game.skills.length > 0;
  const skills = game.skills.length > 0 && html`<section class="gauge skills"><h3>${choosing ? `Skills: pick ${game.skills.length}` : 'Skills'}</h3>
    ${(choosing ? SKILLS : game.skills).map((id) => html`<button class="skill ${game.skills.includes(id) ? 'chosen' : ''}" ${choosing && !game.skills.includes(id) ? '' : 'disabled'}
      data-send="${json({ t: 'choose', id })}"><b>${SKILL[id][0]}</b><small>${SKILL[id][1]}</small></button>`)}</section>`;
  const leaning = (list) => {
    const [a, b] = [Math.min(...list), Math.max(...list)];
    return a < 0 && b > 0 ? 'level or 1' : b > 0 ? (a === b ? `← ${b}` : `← ${a}–${b}`) : a === b ? `${-a} →` : `${-b}–${-a} →`;
  };

  let bar;
  if (!role) bar = html`<p class="center">You are watching.</p>`;
  else if (phase === 'over') {
    bar = html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'Safe landing! Clap, clap.' : 'Crash!'}</p>${!game.won && html`<p class="center">${REASONS[game.reason]}</p>`}`;
  } else if (phase === 'talk') {
    const ready = game.ready.includes(role);
    bar = html`<p class="center">Round ${game.round}. Talk about your plan now. After the roll you must be silent.</p>
      <div class="cta"><button class="primary" data-send='{"t":"ready"}' ${ready ? 'disabled' : ''}>${ready ? `Wait for ${nameOf(players, idOf(other))}…` : 'Roll the dice'}</button></div>`;
  } else if (extra) {
    bar = html`<p class="center">${extra === 'token' ? 'The trainee helps. Place this token.' : 'Extra die! Place it on any field.'}</p>
      <div class="row center">${die(extraValue, extra === 'token' ? role : 'any')}<button class="quiet mini" data-send='{"t":"extra","slot":null}'>Put it away</button></div>`;
  } else if (game.trade && game.trade.role !== role) {
    bar = html`<p class="center">${nameOf(players, idOf(other))} wants to swap a die. Which one do you give?</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => html`<button class="die-button" data-send="${json({ t: 'trade', die: d.id })}" aria-label="Die ${d.value}">${die(d.value, role)}</button>`)}</div>`;
  } else if (special) {
    bar = html`<p class="center">Wait for the other pilot.</p>`;
  } else if (game.reroll) {
    const chosen = game.dice[role].filter((d) => !d.used && local[`r${d.id}`]);
    bar = html`<p class="center">${game.reroll.mine ? 'Wait for the other pilot.' : 'New roll: tap the dice you want to roll again.'}</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => html`<button class="die-button ${local[`r${d.id}`] ? 'chosen' : ''}"
        data-set="${json({ [`r${d.id}`]: true })}" ${game.reroll.mine ? 'disabled' : ''} aria-label="Die ${d.value}">${die(d.value, role)}</button>`)}</div>
      ${!game.reroll.mine && html`<div class="cta"><button class="primary" data-send="${json({ t: 'pick', dice: chosen.map((d) => d.id) })}">${chosen.length ? `Roll ${chosen.length} again` : 'Keep all'}</button></div>`}`;
  } else {
    bar = html`<p class="center">${mine ? (picked ? 'Tap a bright field.' : 'Your turn. Pick a die.') : `${nameOf(players, idOf(game.turn))} places a die. Silence, please.`}</p>
      <div class="row center">${game.dice[role].filter((d) => !d.used).map((d) => html`<button class="die-button ${picked?.id === d.id ? 'chosen' : ''}" ${mine ? '' : 'disabled'}
        data-set="${json({ die: d.id })}" aria-label="Die ${d.value}">${die(picked?.id === d.id ? value : d.value, role)}</button>`)}
      ${picked && game.coffee > 0 && html`<span class="coffee-change">
        <button data-put="${json({ change: change - 1 })}" ${value <= 1 || Math.abs(change - 1) > game.coffee ? 'disabled' : ''} aria-label="One less, with coffee">−1</button>:coffee:
        <button data-put="${json({ change: change + 1 })}" ${value >= 6 || Math.abs(change + 1) > game.coffee ? 'disabled' : ''} aria-label="One more, with coffee">+1</button></span>`}
      ${game.rerolls > 0 && !picked && html`<button class="mini" data-send='{"t":"reroll"}'>New roll (${game.rerolls})</button>`}
      ${picked && ACTIVE.filter(canUse).map((id) => html`<button class="mini" data-send="${json({ t: 'skill', id, die: picked.id })}">${SKILL[id][0]}</button>`)}</div>`;
  }
  const final = game.round === ROUNDS;
  // A long name is cut off, but "(You)" always stays.
  const seatName = (role) => {
    const own = players.find((p) => p.id === idOf(role))?.plain;
    return html`<small>${plain(own ?? nameOf(players, idOf(role)))}</small>${own && html`<i class="you">${'(You)'}</i>`}`;
  };
  const left = (r) => Array.from({ length: game.dice[r].filter((d) => !d.used).length }, () => html`<i></i>`);
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', `${game.round} of ${ROUNDS}`)}${icons('Coffee', ':coffee:', game.coffee, MAX_COFFEE)}${countdown(game.left)}
      ${phase !== 'over' && steps(['Talk', 'Place dice in silence'], phase === 'talk' ? 0 : 1)}</div>
    <section class="flight">${sky}${height}
    <ol class="route" aria-label="Way to ${AIRPORTS[game.airport - 1].name}">${game.planes.map((n, i) => html`<li class="${i === game.position ? 'here' : ''} ${i < game.position ? 'past' : n ? 'busy' : 'free'}">
      <small class="radio-number">${i < game.position ? '' : i - game.position < 6 ? html`:radio:${i - game.position + 1}` : '–'}</small>
      <b aria-label="Planes: ${n}">${n > 2 ? html`${n}:plane:` : n ? ':plane:'.repeat(n) : i < game.position ? '' : ':tick:'}</b>
      ${game.turns[i] && html`<small class="turn-sign">${leaning(game.turns[i])}</small>`}${game.traffic[i] > 0 && html`<small aria-label="New planes: ${game.traffic[i]}">+${':dice:'.repeat(game.traffic[i])}</small>`}</li>`)}</ol>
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
      ${has(game, 'ice') ? box('Ice brakes', [1, 2, 3, 4].map((n) => `ice-p${n}`), html`<div class="slots">${[1, 2, 3, 4].map((n) => slot(`ice-c${n}`))}</div>`, '', '', html`in order :arrow:`)
    : box('Brakes', ['brake-1', 'brake-2', 'brake-3'], '', '', 'of-pilot', html`in order :arrow:`)}
      ${box('Coffee', ['coffee-1', 'coffee-2', 'coffee-3'], '', ':coffee:', '', 'for both')}
      ${has(game, 'fuel') && box(titled('Fuel', `Fuel: ${game.fuel}`), ['fuel-1'])}
      ${has(game, 'leak') && html`<section class="gauge"><h3>${titled('Leak', `Fuel: ${game.fuel}`)}</h3><small>Leak: play equal engine dice.</small></section>`}
      ${game.wind !== null && html`<section class="gauge"><h3>${titled('Wind')}</h3><b class="wind">${sign(wind)}</b>${windOf({ wind: (game.wind + 1) % 20 }) !== windOf({ wind: (game.wind + 19) % 20 }) && html`<small>${`Lean 1 changes it to ${sign(windOf({ wind: (game.wind + 1) % 20 }))} or ${sign(windOf({ wind: (game.wind + 19) % 20 }))}.`}</small>`}</section>`}
      ${has(game, 'trainee') && html`<section class="gauge"><h3>${titled('Trainee')}</h3><div class="slots">${slot('trainee-p', '≠')}${game.tokens.map((n) => html`<b class="trainee-token">${n}</b>`)}${slot('trainee-c', '≠')}</div></section>`}
      ${!choosing && skills}
    </div>
    <div class="sheet dock own ${mine ? 'my-turn' : ''}">${bar}</div></div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send,
  render,
  keyOf: (g) => `${g.round}${g.phase}${Object.keys(g.placed).length}${Boolean(g.reroll)}${json([g.trade, g.held, g.bonus])}`,
}));
