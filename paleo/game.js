import { dots, html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { BACKS, CARDS, MODULES, PEOPLE, SKILLS, STUFF, TOOLS } from './cards.js';
import { GOAL, LEVELS, blocked, canPayBill, helpersOf, newGame, people, removePlayer, strength } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [
  {
    name: 'packs', finished: (game) => game.modules, label: 'Card packs', many: true, preset: () => LEVELS[1].join(), choices: Object.entries(MODULES).map(([id, m]) => [id, m.name]),
    hint: 'Mix them as you like. Two packs are normal. More packs bring more pictures, but also more to pay each night. At most four packs want something in one night.',
  },
  { name: 'food', label: 'Food at the start', choices: [[5, '5'], [8, '8, easier'], [3, '3, harder']] },
];
export const create = ({ options: { packs, food }, players }) => newGame({ players, packs: packs?.split(','), food: Number(food ?? 5) });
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
// After a win comes the next pair, if the packs were one of the four pairs. Own mixes stay.
const nextPair = (game) => {
  const now = Object.keys(LEVELS).find((n) => LEVELS[n].length === game.modules.length && LEVELS[n].every((m) => game.modules.includes(m)));
  return game.won ? LEVELS[Number(now) + 1] : undefined;
};
export const nextOptions = (game, options) => ({ ...options, packs: (nextPair(game) ?? game.modules).join() });

function nextLabelText(game) {
  if (nextPair(game)) return 'Next story';
  if (game.won) return 'Play again';
  return 'Try again';
}

export const nextLabel = (game) => nextLabelText(game);

export { extras } from './extras.js';
export const risky = ['pick', 'sleep']; // moves that cannot be changed later

export const rules = `
  <p>You are a tribe in the Stone Age. Collect five pictures :papaint: for your cave. With five skulls :paskull: you lose. Talk about everything!</p>
  <p><b>By day</b> all play at the same time.</p>
  <ol>
    <li>You see the backs of your next three cards. Pick one. The backs tell where you go.</li>
    <li>All cards are turned over. Pick one line on your card and do it. Or help a friend with your people. Or go on without it.</li>
    <li>Some lines need skills :pamight: :pasense: :pacraft:. Your people and your tools have them. Each tool works once.</li>
    <li>“Discard 2” takes the next two cards from your own deck. A red danger :padanger: among them hurts.</li>
    <li>You cannot ignore a danger.</li>
  </ol>
  <p>Too many wounds, and a person dies. That brings a skull.</p>
  <p><b>At night</b>, when all decks are empty, each person eats 1 food. Each hungry person brings a skull. Then comes one task for each card pack: pay, or take a skull.</p>
  <p><b>Card packs:</b> each pack brings its own pictures, dangers and a task for the night. Mix them as you like.</p>
  <p>Some packs have a special rule: a raft, warriors, a beast, or people to save. You read it at the bottom of the table.</p>
  <p>Our cards are our own, not the ones of the real game.</p>`;

const list = (part, names) => Object.entries(part ?? {}).filter(([, n]) => n).map(([key, n]) => html`<span class="pa-chip">${n > 1 ? n : ''}${names[key][1]}</span>`);
const GAIN = { ...STUFF, paint: ['Picture', ':papaint:'], person: ['Person', ':paperson:'], dream: ['Dream', ':padream:'], idea: ['Idea', ':paidea:'], heal: ['Heal', ':paheal:'], craft: ['Make tools', ':patools:'],
  hit: ['Hit the beast', ':pabeast:'], saved: ['Saved people', ':pasaved:'], guard: ['Warrior', ':paguard:'] };
const TOOL_SIGNS = Object.fromEntries(Object.entries(TOOLS).map(([id, t]) => [id, [t.name, t.icon]]));
const MOODS = { friendly: ':pafriendly:', angry: ':paangry:' };
const hearts = ({ kind, wounds }) => ':paheart:'.repeat(PEOPLE[kind].hearts - wounds) + ':pawound:'.repeat(wounds);

function arrowNote(all) {
  return html` :arrow: ${all}`;
}

const newsLine = (n, players) => {
  const card = CARDS[n.card];
  const name = nameOf(players, n.id);
  if (n.charm) return html`${name}: :pacharm: ${card.name}`;
  if (n.skip) return html`${name}: ${thumb(card.name)} ${card.name}, no action`;
  const o = card.options[n.option];
  const got = Object.entries(o.gain ?? {}).map(([k, c]) => `${c > 1 ? c : ''}${GAIN[k][1]}`).join(' ');
  const wounds = n.wounds + (o.lose?.wound ?? 0);
  const all = [got, ':pawound:'.repeat(wounds), n.idea && TOOLS[n.idea].icon].filter(Boolean).join(' ');
  return html`${name}: ${thumb(card.name)} ${card.name}${all && arrowNote(all)}`;
};
export const story = (game) => game.news.length > 0 && { day: game.day, what: game.news.at(-1) };

function dayName(day) {
  return `Day ${day}`;
}

export const tell = ({ day, what }, players) => html`<small>${dayName(day)}</small> ${newsLine(what, players)}`;

const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function cardArt(name) {
  return `./paleo/art/card-${slugOf(name)}.webp`;
}

// A small picture of a card, for a line of text.
const thumb = (name) => html`<img class="pa-thumb" src="${raw(cardArt(name))}" alt="" draggable="false">`;

function woundsText(option) {
  return `${option.lose.wound} wounds`;
}

function woundChip(option) {
  if (option.lose?.wound) return html`<span class="pa-chip bad">:pawound: ${option.lose.wound > 1 ? woundsText(option) : 'Wound'}</span>`;
  return null;
}

function billPanel(paid, plays, send, i, game, module) {
  if (paid === null) return plays && html`<div class="cta">${send({ t: 'bill', i, pay: false }, 'Take a :paskull:')}${send({ t: 'bill', i, pay: true }, 'Pay', 'primary', !canPayBill(game, module))}</div>`;
  return html`<p>${paid ? 'Paid :tick:' : 'A skull :paskull:'}</p>`;
}

function playerState(game, id, s, phase, players) {
  if (!game.decks[id] && !s) return 'Sleeps :pasleep:';
  if (phase === 'pick') {
    if (s) return 'Ready';
    return 'Picks …';
  }
  if (s?.done) return 'Done';
  if (s?.help) return `Helps ${nameOf(players, s.help)}`;
  return '';
}

function helpText(players, id) {
  return `Help ${nameOf(players, id)}`;
}

function guardLabel(game) {
  return html`:paguard: A warrior takes it (${game.guards} left)`;
}

function backArt(b) {
  return `./paleo/art/back-${b}.webp`;
}

function joinArt(option) {
  return `./paleo/art/person-${option.join}.webp`;
}

function moodChip(option) {
  return html`<span class="pa-chip">${MOODS[option.mood]}</span>`;
}

function discardChip(option) {
  return html`<span class="pa-chip">Discard ${option.discard}</span>`;
}

function freeChip() {
  return html`<span class="pa-chip">Free</span>`;
}

function joinChip(option) {
  return html`<span class="pa-chip"><img class="pa-tool-img" src="${raw(joinArt(option))}" alt="" draggable="false"></span>`;
}

function turnChip(option) {
  return html`<span class="pa-chip">${MOODS[option.turn]}</span>`;
}

function safeChip() {
  return html`<span class="pa-chip">Safe</span>`;
}

function noNote(no) {
  return html`<small>${no}</small>`;
}

function bannerArt(card) {
  return `./paleo/art/card-${slugOf(card.name)}.webp`;
}

function skillSpan(s, n) {
  return html`<span>${SKILLS[s][1]} ${n}</span>`;
}

function avatarArt(num) {
  return `./paleo/art/person-${num}.webp`;
}

function toolArt(tool) {
  return `./paleo/art/tool-${tool}.webp`;
}

function amountText(n) {
  return ` ×${n}`;
}

function usedText(used) {
  return ` · ${used} used`;
}

function seatBack(seat) {
  return `./paleo/art/back-${seat.back}.webp`;
}

function backButton(b, i) {
  return html`<button class="pa-back ${b}" data-send="${json({ t: 'pick', i })}"><img src="${raw(backArt(b))}" alt="" draggable="false"><b>${BACKS[b][0]}</b></button>`;
}

function raftLabel(game) {
  return html`:paraft: Take the raft (${game.river} cards)`;
}

function sleepNote(send) {
  return html`<p class="center">You throw away the rest of your deck for today. Nobody gets hurt.</p><div class="cta">${send({ t: 'sleep' }, 'Yes, sleep')}</div>`;
}

function guardButton(send, game) {
  return html`<div class="cta">${send({ t: 'guard' }, guardLabel(game))}</div>`;
}

function toolPicture(t) {
  return `./paleo/art/tool-${t}.webp`;
}

function bonusText(k, s) {
  return `+${k} ${SKILLS[s][1]}`;
}

function helpersNote(helpers, players) {
  return html`<p class="center news good">${helpers.map((id) => nameOf(players, id)).join(', ')} helps you.</p>`;
}

function helpButtons(helpers, others, send, players) {
  return html`<div class="cta">${!helpers.length && others.map((id) => send({ t: 'help', who: id }, helpText(players, id)))}${send({ t: 'skip' }, 'Do nothing', 'quiet')}</div>`;
}

function hungryText(game) {
  return `${game.fed} people eat. ${game.hungry} stay hungry: ${game.hungry} :paskull:`;
}

function fedText(game) {
  return `All ${game.fed} people eat.`;
}

function morningButton(send) {
  return html`<div class="cta">${send({ t: 'morning' }, 'Next morning', 'primary')}</div>`;
}

function stateText(state) {
  return `${state} · `;
}

function tonightText(game) {
  return `Tonight each person eats 1 food: ${people(game)} needed.`;
}

function taskSheet(phase, seat, task) {
  return html`<div class="sheet ${phase === 'pick' && !seat ? 'my-turn' : ''}">${task}</div>`;
}

function newsSpan(n, players) {
  return html`<span>${newsLine(n, players)}</span><br>`;
}

function render({ me, players, game }, local) {
  const { phase, table } = game;
  const plays = game.players.includes(me);
  const seat = plays ? table[me] : null;
  const send = (action, label, look = '', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;

  const optionLine = (id, option, i, active) => {
    const no = blocked(game, id, option);
    const costs = html`${list(option.need, SKILLS)}${list(option.cost, STUFF)}${list(option.give, TOOL_SIGNS)}${option.mood ? moodChip(option) : ''}${option.discard ? discardChip(option) : ''}${!option.need && !option.cost && !option.discard && !option.give && !option.mood ? freeChip() : ''}`;
    const gains = html`${list(option.gain, GAIN)}${option.join ? joinChip(option) : ''}${option.turn ? turnChip(option) : ''}${woundChip(option)}${!option.gain && !option.lose && !option.turn ? safeChip() : ''}`;
    return html`<button class="pa-option" ${active && !no ? '' : 'disabled'} data-send="${json({ t: 'do', option: i })}"><span>${costs}</span><b>:arrow:</b><span>${gains}</span>${active && no && noNote(no)}</button>`;
  };

  // The own card, or the card of a friend.
  const big = (id, active) => {
    const card = CARDS[table[id].card];
    const have = strength(game, id);
    return html`<div class="pa-card ${card.back}"><div class="pa-banner"><img src="${raw(bannerArt(card))}" alt="" draggable="false"><header><b>${card.name}</b></header></div>
      ${card.options.map((o, i) => optionLine(id, o, i, active))}
      <p class="pa-have">Together: ${Object.entries(have).map(([s, n]) => skillSpan(s, n))}</p></div>`;
  };

  const group = (id, tap) => html`<div class="pa-group">${game.groups[id].map((p, i) => {
    const person = PEOPLE[p.kind];
    const num = String(p.kind).padStart(2, '0');
    const inside = html`<img class="pa-avatar" src="${raw(avatarArt(num))}" alt="" draggable="false"><small>${person.name}</small><em>${Object.entries(person.skills).map(([s, n]) => SKILLS[s][1].repeat(n)).join('')}</em><i>${hearts(p)}</i>`;
    const can = tap && (tap === 'hurt' || p.wounds > 0);
    return can ? html`<button class="pa-person target" data-send="${json({ t: tap, person: i })}" aria-label="${person.name}">${inside}</button>` : html`<div class="pa-person">${inside}</div>`;
  })}</div>`;

  const target = seat && !seat.hidden ? seat.help ?? me : null;
  const canUse = target && phase === 'face' && !table[target].done;
  const tools = (id) => Object.entries(game.tools[id]).filter(([, n]) => n > 0).map(([tool, n]) => {
    const { name, adds, text } = TOOLS[tool];
    const used = table[id]?.used?.[tool] ?? 0;
    const effect = text ?? Object.entries(adds).map(([s, k]) => `+${k} ${SKILLS[s][1]}`).join(' ');
    const label = html`<img class="pa-tool-img" src="${raw(toolArt(tool))}" alt="" draggable="false"> ${name}${n > 1 ? amountText(n) : ''} <small>${effect}</small>`;
    if (id !== me || !canUse) return html`<span class="pa-tool">${label}</span>`;
    if (!Object.keys(adds).length && tool !== 'charm') return html`<span class="pa-tool">${label}</span>`;
    if (tool === 'charm') return CARDS[seat.card].danger ? send({ t: 'charm' }, label, 'pa-tool') : html`<span class="pa-tool">${label}</span>`;
    return html`<button class="pa-tool ${used ? 'chosen' : ''}" aria-pressed="${used > 0}" data-send="${json({ t: 'tool', tool, back: used >= n })}">${label}${used ? usedText(used) : ''}</button>`;
  });

  // ---- What to do now ----

  let task = '';
  let tap = null;
  if (phase === 'pick' && plays) {
    if (seat) task = html`<p class="center">You go to: <img class="pa-thumb" src="${raw(seatBack(seat))}" alt="" draggable="false"> <b>${BACKS[seat.back][0]}</b>. The others still pick.</p><div class="cta">${send({ t: 'undo' }, 'Pick again', 'quiet')}</div>`;
    else if (!game.decks[me]) task = html`<p class="center">Your group sleeps. :pasleep:</p>`;
    else {
      task = html`<p class="center"><b>Where does your group go?</b></p><div class="pa-backs">${game.backs.map((b, i) => backButton(b, i))}</div>
        ${game.river > 0 && game.tools[me].raft && html`<div class="cta">${send({ t: 'river' }, raftLabel(game))}</div>`}
        <p class="center hint">${game.decks[me]} cards left today. ${local.sleep ? '' : html`<button class="quiet mini" data-set='{"sleep":true}'>Go to sleep early</button>`}</p>
        ${local.sleep && sleepNote(send)}`;
    }
  } else if (phase === 'face' && plays) {
    if (!seat) task = html`<p class="center">Your group sleeps. :pasleep:</p>`;
    else if (seat.hurt) { tap = 'hurt'; task = html`<p class="center"><b class="bad">:pawound: Who gets the wound? (${seat.hurt})</b> Tap a person.</p>${game.guards > 0 && guardButton(send, game)}`; }
    else if (seat.heal) { tap = 'heal'; task = html`<p class="center"><b>:paheal: Who gets well? (${seat.heal})</b> Tap a person.</p>`; }
    else if (seat.craft) {
      const canMake = (cost) => Object.entries(cost).every(([s, n]) => game.camp[s] >= n);
      task = html`<p class="center"><b>:patools: Make up to ${seat.craft} tools</b></p><div class="pa-tools">${game.recipes.map((t) => {
        const { name, cost, adds, text } = TOOLS[t];
        return html`<button class="pa-tool" ${canMake(cost) ? '' : 'disabled'} data-send="${json({ t: 'craft', tool: t })}"><img class="pa-tool-img" src="${raw(toolPicture(t))}" alt="" draggable="false"> ${name} <small>${text ?? Object.entries(adds).map(([s, k]) => bonusText(k, s)).join(' ')}</small><span>${list(cost, STUFF)}</span></button>`;
      })}</div><div class="cta">${send({ t: 'enough' }, 'Enough', 'primary')}</div>`;
    } else if (seat.done) task = html`<p class="center">Done. The others are still busy.</p>`;
    else if (seat.help) task = html`<p class="center">You help <b>${nameOf(players, seat.help)}</b>. You can add tools.</p>${big(seat.help, false)}<div class="cta">${send({ t: 'help', who: null }, 'Stop helping', 'quiet')}</div>`;
    else {
      const { danger } = CARDS[seat.card];
      const helpers = helpersOf(game, me);
      const others = Object.keys(table).filter((id) => id !== me && !table[id].done && !table[id].help);
      task = html`${big(me, true)}${helpers.length > 0 && helpersNote(helpers, players)}
        ${!danger && helpButtons(helpers, others, send, players)}`;
    }
  } else if (phase === 'night') {
    const open = game.bills.some((b) => b.paid === null);
    task = html`<p class="center"><b>:pamoon: Night ${game.day}</b><br>${game.hungry ? hungryText(game) : fedText(game)}</p>
      ${game.bills.map(({ module, paid }, i) => { const { picture, night } = MODULES[module]; return html`<div class="pa-bill"><p>${thumb(picture)} <b>${night.text}</b> ${list(night.cost, STUFF)}</p>${billPanel(paid, plays, send, i, game, module)}</div>`; })}
      ${!open && plays && morningButton(send)}`;
  }

  const friend = (id) => {
    const s = table[id];
    const state = playerState(game, id, s, phase, players);
    return html`<div class="seat"><header>${who(players, id)}<small>${state ? stateText(state) : ''}${game.decks[id]} cards</small></header>
      ${phase === 'face' && s && !s.done && !s.help && seat?.help !== id && big(id, false)}${group(id)}<div class="pa-tools">${tools(id)}</div></div>`;
  };

  return html`<div class="felt wide-felt">
    <div class="stats">${stat('Day', game.day)}${dots('Win :papaint:', game.paint, GOAL, '#e07b2e')}${dots('Lose :paskull:', game.skulls, GOAL, '#e5484d')}
      ${Object.entries(game.quests ?? {}).map(([q, n]) => stat(q === 'beast' ? ':pabeast: Hits to go' : ':pasaved: People to save', n || ':tick:'))}${game.guards > 0 && stat(':paguard: Warriors', game.guards)}${game.mood && stat('Jungle tribe', MOODS[game.mood])}
      ${phase !== 'over' && steps(['Pick a card', 'Act', 'Night'], ['pick', 'face', 'night'].indexOf(phase))}</div>
    <div class="pa-camp">${Object.entries(game.camp).map(([s, n]) => html`<span>${STUFF[s][1]} <b>${n}</b><small>${STUFF[s][0]}</small></span>`)}<span>:patribe: <b>${people(game)}</b><small>People</small></span></div>
    ${phase !== 'over' && html`<p class="hint center">${tonightText(game)}</p>`}
    ${phase === 'over' && html`<div class="sheet center"><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'The cave tells your story!' : 'The tribe is lost.'}</p><p>${game.paint} pictures, ${game.skulls} skulls, ${game.day} days.</p></div>`}
    ${plays && html`<div class="own side-bar">${task && taskSheet(phase, seat, task)}
      <div class="seat"><header>Your group</header>${group(me, tap)}<div class="pa-tools">${tools(me)}</div></div></div>`}
    ${game.news.length > 0 && html`<p class="news center">${game.news.slice(-3).map((n) => newsSpan(n, players))}</p>`}
    ${game.players.filter((id) => id !== me).map(friend)}
    <ul class="pa-stories">${game.modules.map((m) => html`<li>${thumb(MODULES[m].picture)}<p><b>${MODULES[m].name}</b><br>${MODULES[m].text}</p></li>`)}</ul>
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.day}${g.phase}${json(g.decks)}` });
