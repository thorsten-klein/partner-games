import { dots, html, json, mountScreen, nameOf, stat, steps, who } from '../shared/screen.js';
import { BACKS, CARDS, MODULES, PEOPLE, SKILLS, STUFF, TOOLS } from './cards.js';
import { GOAL, LEVELS, act, blocked, canPayBill, helpersOf, newGame, people, removePlayer, strength, viewFor } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'level', label: 'Story', choices: Object.entries(LEVELS).map(([n, list]) => [n, `${n}: ${list.map((m) => MODULES[m].name).join(' + ')}`]) },
  { name: 'food', label: 'Food at the start', choices: [[5, '5'], [8, '8, easier'], [3, '3, harder']] },
];
export const create = ({ options: { level, food }, players }) => newGame({ players, level: Number(level ?? 1), food: Number(food ?? 5) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (game.phase === 'pick' && game.decks[id] > 0 && !game.table[id] ? 'Picks' : '');
export const decided = (game, id) => (game.phase === 'pick' && game.decks[id] > 0 ? Boolean(game.table[id]) : null);
export { leave as removePlayer };
function leave(game, id, players) {
  if (players.length < 2) return false;
  removePlayer(game, id);
  return true;
}
export const nextOptions = (game, options) => (game.won ? { ...options, level: String(Math.min(4, Number(options.level ?? 1) + 1)) } : options);
export const nextLabel = (game) => (game.won ? 'Next story' : 'Try again');

export { extras } from './extras.js';
export const risky = ['pick', 'sleep']; // moves that cannot be changed later

export const rules = `
  <p>You are a tribe in the Stone Age. Collect five pictures :hand: for your cave. With five skulls :skull: you lose. Talk about everything!</p>
  <p><b>By day</b> all play at the same time.</p>
  <ol>
    <li>You see the backs of your next three cards. Pick one. The backs tell where you go.</li>
    <li>All cards are turned over. Pick one line on your card and do it. Or help a friend with your people. Or go on without it.</li>
    <li>Some lines need skills :muscle: :eye: :hand:. Your people and your tools have them. Each tool works once.</li>
    <li>“Discard 2” takes the next two cards from your own deck. A red danger :hazard: among them hurts.</li>
    <li>You cannot ignore a danger.</li>
  </ol>
  <p>Too many wounds, and a person dies. That brings a skull.</p>
  <p><b>At night</b>, when all decks are empty, each person eats 1 food. Each hungry person brings a skull. Then come the two tasks of the story: pay, or take a skull.</p>
  <p>Our cards are our own, not the ones of the real game.</p>`;

const list = (part, names) => Object.entries(part ?? {}).filter(([, n]) => n).map(([key, n]) => html`<span class="pa-chip">${n > 1 ? n : ''}${names[key][1]}</span>`);
const GAIN = { ...STUFF, paint: ['Picture', ':hand:'], person: ['Person', ':person:'], dream: ['Dream', ':thought:'], idea: ['Idea', ':idea:'], heal: ['Heal', ':healed:'], craft: ['Make tools', ':tools:'] };
const hearts = ({ kind, wounds }) => ':love:'.repeat(PEOPLE[kind].hearts - wounds) + ':wound:'.repeat(wounds);

const newsLine = (n, players) => {
  const card = CARDS[n.card];
  const name = nameOf(players, n.id);
  if (n.charm) return html`${name}: :amulet: ${card.name}`;
  if (n.skip) return html`${name}: ${card.icon} ${card.name}, no action`;
  const o = card.options[n.option];
  const got = Object.entries(o.gain ?? {}).map(([k, c]) => `${c > 1 ? c : ''}${GAIN[k][1]}`).join(' ');
  const wounds = n.wounds + (o.lose?.wound ?? 0);
  const all = [got, ':wound:'.repeat(wounds), n.idea && TOOLS[n.idea].icon].filter(Boolean).join(' ');
  return html`${name}: ${card.icon} ${card.name}${all && html` :arrow: ${all}`}`;
};
export const story = (game) => game.news.length > 0 && { day: game.day, what: game.news.at(-1) };
export const tell = ({ day, what }, players) => html`<small>${`Day ${day}`}</small> ${newsLine(what, players)}`;

function render({ me, players, game }, local) {
  const { phase, table } = game;
  const plays = game.players.includes(me);
  const seat = plays ? table[me] : null;
  const send = (action, label, look = '', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;

  const optionLine = (id, option, i, active) => {
    const no = blocked(game, id, option);
    const costs = html`${list(option.need, SKILLS)}${list(option.cost, STUFF)}${option.discard ? html`<span class="pa-chip">Discard ${option.discard}</span>` : ''}${!option.need && !option.cost && !option.discard ? html`<span class="pa-chip">Free</span>` : ''}`;
    const gains = html`${list(option.gain, GAIN)}${option.lose?.wound ? html`<span class="pa-chip bad">:wound: Wound</span>` : ''}${!option.gain && !option.lose ? html`<span class="pa-chip">Safe</span>` : ''}`;
    return html`<button class="pa-option" ${active && !no ? '' : 'disabled'} data-send="${json({ t: 'do', option: i })}"><span>${costs}</span><b>:arrow:</b><span>${gains}</span>${active && no && html`<small>${no}</small>`}</button>`;
  };

  // The own card, or the card of a friend.
  const big = (id, active) => {
    const card = CARDS[table[id].card];
    const have = strength(game, id);
    return html`<div class="pa-card ${card.back}"><header><span>${card.icon}</span><b>${card.name}</b></header>
      ${card.options.map((o, i) => optionLine(id, o, i, active))}
      <p class="pa-have">Together: ${Object.entries(have).map(([s, n]) => html`<span>${SKILLS[s][1]} ${n}</span>`)}</p></div>`;
  };

  const group = (id, tap) => html`<div class="pa-group">${game.groups[id].map((p, i) => {
    const person = PEOPLE[p.kind];
    const inside = html`<span>${person.icon}</span><small>${person.name}</small><em>${Object.entries(person.skills).map(([s, n]) => SKILLS[s][1].repeat(n)).join('')}</em><i>${hearts(p)}</i>`;
    const can = tap && (tap === 'hurt' || p.wounds > 0);
    return can ? html`<button class="pa-person target" data-send="${json({ t: tap, person: i })}" aria-label="${person.name}">${inside}</button>` : html`<div class="pa-person">${inside}</div>`;
  })}</div>`;

  const target = seat && !seat.hidden ? seat.help ?? me : null;
  const canUse = target && phase === 'face' && !table[target].done;
  const tools = (id) => Object.entries(game.tools[id]).filter(([, n]) => n > 0).map(([tool, n]) => {
    const { name, icon, adds, text } = TOOLS[tool];
    const used = table[id]?.used?.[tool] ?? 0;
    const effect = text ?? Object.entries(adds).map(([s, k]) => `+${k} ${SKILLS[s][1]}`).join(' ');
    const label = html`${icon} ${name}${n > 1 ? ` ×${n}` : ''} <small>${effect}</small>`;
    if (id !== me || !canUse) return html`<span class="pa-tool">${label}</span>`;
    if (tool === 'charm') return CARDS[seat.card].danger ? send({ t: 'charm' }, label, 'pa-tool') : html`<span class="pa-tool">${label}</span>`;
    return html`<button class="pa-tool ${used ? 'chosen' : ''}" aria-pressed="${used > 0}" data-send="${json({ t: 'tool', tool, back: used >= n })}">${label}${used ? ` · ${used} used` : ''}</button>`;
  });

  // ---- What to do now ----

  let task = '';
  let tap = null;
  if (phase === 'pick' && plays) {
    if (seat) task = html`<p class="center">You go to: <b>${BACKS[seat.back][1]} ${BACKS[seat.back][0]}</b>. The others still pick.</p><div class="cta">${send({ t: 'undo' }, 'Pick again', 'quiet')}</div>`;
    else if (!game.decks[me]) task = html`<p class="center">Your group sleeps. :sleep:</p>`;
    else {
      task = html`<p class="center"><b>Where does your group go?</b></p><div class="pa-backs">${game.backs.map((b, i) => html`<button class="pa-back ${b}" data-send="${json({ t: 'pick', i })}"><span>${BACKS[b][1]}</span>${BACKS[b][0]}</button>`)}</div>
        <p class="center hint">${game.decks[me]} cards left today. ${local.sleep ? '' : html`<button class="quiet mini" data-set='{"sleep":true}'>Go to sleep early</button>`}</p>
        ${local.sleep && html`<p class="center">You throw away the rest of your deck for today. Nobody gets hurt.</p><div class="cta">${send({ t: 'sleep' }, 'Yes, sleep')}</div>`}`;
    }
  } else if (phase === 'face' && plays) {
    if (!seat) task = html`<p class="center">Your group sleeps. :sleep:</p>`;
    else if (seat.hurt) { tap = 'hurt'; task = html`<p class="center"><b class="bad">:wound: Who gets the wound? (${seat.hurt})</b> Tap a person.</p>`; }
    else if (seat.heal) { tap = 'heal'; task = html`<p class="center"><b>:healed: Who gets well? (${seat.heal})</b> Tap a person.</p>`; }
    else if (seat.craft) {
      const canMake = (cost) => Object.entries(cost).every(([s, n]) => game.camp[s] >= n);
      task = html`<p class="center"><b>:tools: Make up to ${seat.craft} tools</b></p><div class="pa-tools">${game.recipes.map((t) => {
        const { name, icon, cost, adds, text } = TOOLS[t];
        return html`<button class="pa-tool" ${canMake(cost) ? '' : 'disabled'} data-send="${json({ t: 'craft', tool: t })}">${icon} ${name} <small>${text ?? Object.entries(adds).map(([s, k]) => `+${k} ${SKILLS[s][1]}`).join(' ')}</small><span>${list(cost, STUFF)}</span></button>`;
      })}</div><div class="cta">${send({ t: 'enough' }, 'Enough', 'primary')}</div>`;
    } else if (seat.done) task = html`<p class="center">Done. The others are still busy.</p>`;
    else if (seat.help) task = html`<p class="center">You help <b>${nameOf(players, seat.help)}</b>. You can add tools.</p>${big(seat.help, false)}<div class="cta">${send({ t: 'help', who: null }, 'Stop helping', 'quiet')}</div>`;
    else {
      const { danger } = CARDS[seat.card];
      const helpers = helpersOf(game, me);
      const others = Object.keys(table).filter((id) => id !== me && !table[id].done && !table[id].help);
      task = html`${big(me, true)}${helpers.length > 0 && html`<p class="center news good">${helpers.map((id) => nameOf(players, id)).join(', ')} helps you.</p>`}
        ${!danger && html`<div class="cta">${!helpers.length && others.map((id) => send({ t: 'help', who: id }, `Help ${nameOf(players, id)}`))}${send({ t: 'skip' }, 'Do nothing', 'quiet')}</div>`}`;
    }
  } else if (phase === 'night') {
    const open = game.bills.some((b) => b.paid === null);
    task = html`<p class="center"><b>:moon: Night ${game.day}</b><br>${game.hungry ? `${game.fed} people eat. ${game.hungry} stay hungry: ${game.hungry} :skull:` : `All ${game.fed} people eat.`}</p>
      ${game.bills.map(({ module, paid }, i) => { const { icon, night } = MODULES[module]; return html`<div class="pa-bill"><p>${icon} <b>${night.text}</b> ${list(night.cost, STUFF)}</p>${paid === null ? plays && html`<div class="cta">${send({ t: 'bill', i, pay: false }, 'Take a :skull:')}${send({ t: 'bill', i, pay: true }, 'Pay', 'primary', !canPayBill(game, module))}</div>` : html`<p>${paid ? 'Paid :tick:' : 'A skull :skull:'}</p>`}</div>`; })}
      ${!open && plays && html`<div class="cta">${send({ t: 'morning' }, 'Next morning', 'primary')}</div>`}`;
  }

  const friend = (id) => {
    const s = table[id];
    const state = !game.decks[id] && !s ? 'Sleeps :sleep:' : phase === 'pick' ? (s ? 'Ready' : 'Picks …') : s?.done ? 'Done' : s?.help ? `Helps ${nameOf(players, s.help)}` : '';
    return html`<div class="seat"><header>${who(players, id)}<small>${state ? `${state} · ` : ''}${game.decks[id]} cards</small></header>
      ${phase === 'face' && s && !s.done && !s.help && seat?.help !== id && big(id, false)}${group(id)}<div class="pa-tools">${tools(id)}</div></div>`;
  };

  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Day', game.day)}${dots('Win :hand:', game.paint, GOAL, '#e07b2e')}${dots('Lose :skull:', game.skulls, GOAL, '#e5484d')}
      ${phase !== 'over' && steps(['Pick a card', 'Act', 'Night'], ['pick', 'face', 'night'].indexOf(phase))}</div>
    <div class="pa-camp">${Object.entries(game.camp).map(([s, n]) => html`<span>${STUFF[s][1]} <b>${n}</b><small>${STUFF[s][0]}</small></span>`)}<span>:person: <b>${people(game)}</b><small>People</small></span></div>
    ${phase !== 'over' && html`<p class="hint center">${`Tonight each person eats 1 food: ${people(game)} needed.`}</p>`}
    ${phase === 'over' && html`<div class="sheet center"><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'The cave tells your story!' : 'The tribe is lost.'}</p><p>${game.paint} pictures, ${game.skulls} skulls, ${game.day} days.</p></div>`}
    ${plays && html`<div class="own side-bar">${task && html`<div class="sheet ${phase === 'pick' && !seat ? 'my-turn' : ''}">${task}</div>`}
      <div class="seat"><header>Your group</header>${group(me, tap)}<div class="pa-tools">${tools(me)}</div></div></div>`}
    ${game.news.length > 0 && html`<p class="news center">${game.news.slice(-3).map((n) => html`<span>${newsLine(n, players)}</span><br>`)}</p>`}
    ${game.players.filter((id) => id !== me).map(friend)}
    <ul class="pa-stories">${game.modules.map((m) => html`<li><span>${MODULES[m].icon}</span><p><b>${MODULES[m].name}</b><br>${MODULES[m].text}</p></li>`)}</ul>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.day}${g.phase}${json(g.decks)}` });
