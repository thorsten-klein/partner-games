import { countdown, withClock } from '../shared/clock.js';
import { dots, html, json, mountScreen, nameOf, stat } from '../shared/screen.js';
import { AIRPORTS, MAX_COFFEE, ROUNDS, SKILLS, SLOTS, act, canPlace, has, newGame, toAct, viewFor, windOf } from './rules.js';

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

export const rules = `
  <p>You land a plane together. There are 7 rounds. Talk before each roll. Then be silent.</p>
  <ol>
    <li>Both roll four dice in secret. You take turns and place one die each time.</li>
    <li><b>Each round</b> both must place one die on the axis and one on the engines.</li>
    <li><b>Axis:</b> the difference tilts the plane to the higher die. At 3 you crash. It stays tilted for the next round.</li>
    <li><b>Engines:</b> the sum is your speed. Up to the blue mark you stay. Up to the orange mark you fly 1 space. Above it 2 spaces.</li>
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
    return html`<button class="slot ${s.role ?? 'any'} ${ok ? 'target' : ''} ${open ? 'open' : ''}" ${ok ? '' : 'disabled'}
      data-send="${json(action)}" data-set='{"die":null,"change":null}'
      aria-label="${id} ${placed ? placed.value : label}">${placed ? die(placed.value, placed.role) : open ? ':tick:' : label}</button>`;
  };
  const box = (title, ids, extra = '', note) => html`<section class="gauge"><h3>${title}</h3><div class="slots">${ids.map((id) => slot(id, note))}</div>${extra}</section>`;
  const { low, high, brake } = game.marks;
  const wind = windOf(game);
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
  const speeds = Array.from({ length: 11 + (game.wind === null ? 0 : 2) }, (_, i) => i + 2);
  const speed = html`<div class="speed" role="img" aria-label="Speed ${game.speed ?? 'open'}, marks at ${low} and ${high}">${speeds.map((n) =>
    html`<i class="${n <= low ? 'stay' : n <= high ? 'one' : 'two'} ${n === game.speed || (n === speeds.at(-1) && game.speed > n) || (n === 2 && game.speed !== null && game.speed < 2) ? 'now' : ''}">${n}</i>`)}</div>`;
  const axis = html`<div class="tilt" role="img" aria-label="Axis ${game.axis}"><i style="rotate:${-game.axis * 14}deg"></i>
    <small>${game.axis === 0 ? 'level' : `${Math.abs(game.axis)} to ${game.axis > 0 ? 'pilot' : 'copilot'}`}</small></div>`;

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
  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Round', `${game.round} of ${ROUNDS}`)}${dots('Coffee', game.coffee, MAX_COFFEE, '#a5673a')}
      ${stat(`${game.dice[other].filter((d) => !d.used).length} dice`, nameOf(players, idOf(other)))}${countdown(game.left)}</div>
    <ol class="route" aria-label="Way to ${AIRPORTS[game.airport - 1].name}">${game.planes.map((n, i) => html`<li class="${i === game.position ? 'here' : ''} ${i < game.position ? 'past' : ''}">
      <span>${i === game.position ? ':plane:' : i === last ? ':landing:' : ''}</span><b>${n ? ':plane:'.repeat(n) : '·'}</b>
      ${game.turns[i] && html`<small class="turn-sign">${leaning(game.turns[i])}</small>`}${game.traffic[i] > 0 && html`<small aria-label="New planes: ${game.traffic[i]}">${':dice:'.repeat(game.traffic[i])}</small>`}</li>`)}</ol>
    ${game.news.length > 0 && html`<p class="news center">${NEWS[game.news[0]]}</p>`}
    ${game.arrivals.length > 0 && phase === 'talk' && html`<p class="news center">New planes: ${game.arrivals.length}</p>`}
    ${final && phase !== 'over' && html`<p class="news center">Final round: speed must be ${brake} or less. No planes, all green, level.</p>`}
    ${choosing && skills}
    <div class="cockpit">
      ${box('Axis', ['axis-p', 'axis-c'], axis)}
      ${box('Engines', ['engine-p', 'engine-c'], speed)}
      ${box('Radio', ['radio-p', 'radio-c1', 'radio-c2'], '', ':radio:')}
      ${box('Gear', ['gear-1', 'gear-2', 'gear-3'])}
      ${box('Flaps', ['flap-1', 'flap-2', 'flap-3', 'flap-4'])}
      ${has(game, 'ice') ? box('Ice brakes', [1, 2, 3, 4].map((n) => `ice-p${n}`), html`<div class="slots">${[1, 2, 3, 4].map((n) => slot(`ice-c${n}`))}</div>`)
    : box('Brakes', ['brake-1', 'brake-2', 'brake-3'])}
      ${box('Coffee', ['coffee-1', 'coffee-2', 'coffee-3'], '', ':coffee:')}
      ${has(game, 'fuel') && box(`Fuel: ${game.fuel}`, ['fuel-1'])}
      ${has(game, 'leak') && html`<section class="gauge"><h3>${`Fuel: ${game.fuel}`}</h3><small>Leak: play equal engine dice.</small></section>`}
      ${game.wind !== null && html`<section class="gauge"><h3>Wind</h3><b class="wind">${sign(wind)}</b>${windOf({ wind: (game.wind + 1) % 20 }) !== windOf({ wind: (game.wind + 19) % 20 }) && html`<small>${`Lean 1 changes it to ${sign(windOf({ wind: (game.wind + 1) % 20 }))} or ${sign(windOf({ wind: (game.wind + 19) % 20 }))}.`}</small>`}</section>`}
      ${has(game, 'trainee') && html`<section class="gauge"><h3>Trainee</h3><div class="slots">${slot('trainee-p', '≠')}${game.tokens.map((n) => html`<b class="trainee-token">${n}</b>`)}${slot('trainee-c', '≠')}</div></section>`}
      ${!choosing && skills}
    </div>
    <div class="sheet dock own ${mine ? 'my-turn' : ''}">${bar}</div></div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send,
  render,
  keyOf: (g) => `${g.round}${g.phase}${Object.keys(g.placed).length}${Boolean(g.reroll)}${json([g.trade, g.held, g.bonus])}`,
}));
