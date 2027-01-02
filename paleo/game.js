import { tr } from '../shared/lang.js';
import { dots, html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { el, modal } from '../shared/ui.js';
import { BACKS, CARDS, MODULES, PEOPLE, SETS, SKILLS, STUFF, TOOLS } from './cards.js';
import { GOAL, LEVELS, asked, asksMe, blocked, canPayBill, freeFor, helpersOf, missing, newGame, offers, people, planKey, removePlayer, setConfirm, skillsOf, strength, toVote, tonight, votesLeft } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [
  {
    name: 'packs', finished: (game) => game.modules, label: 'Card packs', many: true, preset: () => LEVELS[1].join(), choices: Object.entries(MODULES).map(([id, m]) => [id, m.name]),
    hint: 'Mix them as you like. Two packs are normal. More packs bring more pictures, but also more to pay each night. At most four packs want something in one night.',
  },
  { name: 'confirm', live: (game, value) => setConfirm(game, value === 'yes'), label: 'All accept or decline each action', choices: [['yes', 'On'], ['no', 'Off']] },
  { name: 'food', label: 'Food at the start', choices: [[5, '5'], [8, '8, easier'], [3, '3, harder']] },
];
export const create = ({ options: { packs, food, confirm }, players }) => newGame({ players, confirm: confirm !== 'no', packs: packs?.split(','), food: Number(food ?? 5) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (toVote(game, id).length ? 'Decides' : pickTag(game, id));
const pickTag = (game, id) => (game.phase === 'pick' && game.decks[id] > 0 && !game.table[id] ? 'Picks' : '');
export const decided = (game, id) => (toVote(game, id).length ? false : pickDecided(game, id));
const pickDecided = (game, id) => (game.phase === 'pick' && game.decks[id] > 0 ? Boolean(game.table[id]) : null);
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
    <li>Do you need more skills? Tap “Request help” below the line and choose who shall come. They accept or decline.</li>
    <li>“Discard 2” takes the next two cards from your own deck. A red danger :padanger: among them hurts.</li>
    <li>You cannot ignore a danger.</li>
  </ol>
  <p>Each action is a plan first. It happens when all others tap “Accept”. After “Decline” the player chooses again. A setting turns this off.</p>
  <p>Too many wounds, and a person dies. That brings a skull.</p>
  <p><b>At night</b>, when all decks are empty, each person eats 1 food. Each hungry person brings a skull. Then comes one task for each card pack: pay, or take a skull.</p>
  <p><b>Card packs:</b> each pack brings its own pictures, dangers and a task for the night. Mix them as you like.</p>
  <p>Some packs have a special rule: a raft, warriors, a beast, or people to save. You read it under “Level Tasks”. Tap a pack for more.</p>
  <p>Our cards are our own, not the ones of the real game.</p>`;

const list = (part, names) => Object.entries(part ?? {}).filter(([, n]) => n).map(([key, n]) => html`<span class="pa-chip">${n > 1 ? n : ''}${names[key][1]}</span>`);
const GAIN = { ...STUFF, paint: ['Picture', ':papaint:'], person: ['Person', ':paperson:'], dream: ['Dream', ':padream:'], idea: ['Idea', ':paidea:'], heal: ['Heal', ':paheal:'], craft: ['Make tools', ':patools:'],
  hit: ['Hit the beast', ':pabeast:'], saved: ['Saved people', ':pasaved:'], guard: ['Warrior', ':paguard:'] };
const TOOL_SIGNS = Object.fromEntries(Object.entries(TOOLS).map(([id, t]) => [id, [t.name, t.icon]]));
const MOODS = { friendly: ':pafriendly:', angry: ':paangry:' };
const hearts = ({ kind, wounds }) => ':paheart:'.repeat(PEOPLE[kind].hearts - wounds) + ':pawound:'.repeat(wounds);

export const story = (game) => game.news.length > 0 && { day: game.day, what: game.news.at(-1) };

function dayName(day) {
  return `Day ${day}`;
}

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
  if (phase === 'face' && s?.plan) return 'Has a plan';
  if (phase === 'face' && asked(game, id)) return 'Asks for help';
  if (phase === 'face' && offers(game, id)) return 'Offers help';
  if (s?.help) return `Helps ${nameOf(players, s.help)}`;
  return '';
}

// In a line that needs more skills: opens the window to ask the others.
function askButton(game, id, option, i, players) {
  if (!missing(game, id, option)) return null;
  const { ask } = game.table[id];
  const on = ask?.option === i;
  if (!on && !freeFor(game, id).length) return null;
  return [on && askedNote(game, id, players), freeFor(game, id).length > 0 && requestButton(i)];
}

function askedNote(game, id, players) {
  const answers = Object.entries(game.table[id].ask.to).map(([p, answer]) => answerChip(game, id, p, answer, players));
  return html`<p class="pa-asked">${answers}<button class="quiet mini" data-send="${json({ t: 'ask', option: null })}">Take it back</button></p>`;
}

function requestButton(i) {
  return html`<button class="pa-ask" data-ask="${i}">:pahelp: <span>Request help</span></button>`;
}

// What an asked player said so far.
function answerChip(game, id, p, answer, players) {
  if (game.table[p]?.help === id) return html`<span class="pa-chip">:tick: ${nameOf(players, p)}</span>`;
  const open = answer === 'open' && freeFor(game, id).includes(p);
  return html`<span class="pa-chip">${open ? ':question:' : ':cross:'} ${nameOf(players, p)}</span>`;
}

const callText = (players, id) => `${nameOf(players, id)} asks you for help`;

// What a friend asks me for: accept or decline.
function askNote(game, me, id, players) {
  if (!asksMe(game, id, me)) return null;
  const option = asked(game, id);
  return html`<div class="pa-call"><p><b class="good">${callText(players, id)}</b><br>${CARDS[game.table[id].card].name}: ${list(missing(game, id, option), SKILLS)}</p>
    <div class="cta"><button data-send="${json({ t: 'decline', who: id })}">Decline</button><button class="primary" data-send="${json({ t: 'help', who: id })}">Accept</button></div></div>`;
}

// The last line of a card, but not with a danger. A second tap takes it back.
// When nobody is left to help, it ends the card, like “Do nothing”.
function offerLine(game, me) {
  const someone = Object.keys(game.table).some((p) => p !== me && !game.table[p].done && !game.table[p].help);
  if (CARDS[game.table[me].card].danger || helpersOf(game, me).length) return null;
  const on = someone && offers(game, me);
  return html`<div class="pa-line"><button class="pa-option pa-offer ${on ? 'on' : ''}" aria-label="Offer help" title="Offer help" aria-pressed="${on}" data-send="${json(someone ? { t: 'offer', on: !on } : { t: 'skip' })}"><span>${freeChip()}</span><b>:arrow:</b><span class="pa-hands">:pahelp:${on ? ' :tick:' : ''}</span></button><button class="pa-info" data-about="help" aria-label="Info" title="Info">i</button></div>`;
}

// The window about the offer.
function showOffer() {
  const body = el('div', { className: 'pa-about' });
  body.innerHTML = html`<h3>You need</h3><p>Nothing. This is free.</p>
    <h3>What happens</h3><ul>${[
      plainLine(':pahelp:', 'The others see that you can come. They can request your help.'),
      plainLine('', 'Tap again to take it back. You can still do your own card.'),
      plainLine('', 'When you help, your people and your tools count for the other card. You do nothing with your own card.'),
      plainLine('', 'When nobody is left to help, your card simply ends.'),
    ]}</ul>`.text;
  void modal({ title: tr('Offer help'), body });
}

// ---- The window to request help ----

const offerBadge = () => html`<span class="pa-offers">:pahelp: <span>Offers help</span></span>`;

// Why a player cannot come.
function busyText(game, p, players) {
  const seat = game.table[p];
  if (!seat) return 'Sleeps';
  if (seat.done) return 'Done';
  if (seat.help) return `Helps ${nameOf(players, seat.help)}`;
  if (CARDS[seat.card].danger) return 'Faces a danger';
  return 'Gets help';
}

async function requestHelp({ game, me, players }, index, send) {
  const option = CARDS[game.table[me].card].options[index];
  const free = freeFor(game, me);
  const chosen = new Set(free.length === 1 ? free : free.filter((p) => offers(game, p)));
  const body = el('div', { className: 'pa-about' });
  const toolsOf = (p) => Object.entries(game.tools[p]).flatMap(([t, n]) => (Object.keys(TOOLS[t].adds).length ? [html`<span>${TOOLS[t].icon.repeat(n)}</span>`] : []));
  const row = (p) => {
    const can = free.includes(p);
    return html`<li><button class="pa-friend ${chosen.has(p) ? 'chosen' : ''}" aria-pressed="${chosen.has(p)}" data-friend="${p}" ${can ? '' : 'disabled'}><b>${nameOf(players, p)}${offers(game, p) && offerBadge()}</b>
      <span class="pa-have">${skillSums(skillsOf(game, p))}</span><small>${can ? toolsOf(p) : busyText(game, p, players)}</small></button></li>`;
  };
  const draw = () => {
    const sum = strength(game, me);
    for (const p of chosen) for (const [s, n] of Object.entries(skillsOf(game, p))) sum[s] += n;
    const enough = Object.entries(option.need).every(([s, n]) => sum[s] >= n);
    body.innerHTML = html`<h3>You need</h3><p class="pa-have">${Object.entries(option.need).map(([s, n]) => skillSpan(s, n))}</p>
      <h3>Who shall help?</h3><ul>${game.players.filter((p) => p !== me && game.table[p]?.help !== me).map(row)}</ul>
      <h3>All together</h3><p class="pa-have">${Object.entries(sum).map(([s, n]) => html`<span class="${(option.need[s] ?? 0) > n ? 'bad' : ''}">${SKILLS[s][1]} ${n}</span>`)}</p>
      <p class="center ${enough ? 'good' : 'bad'}">${enough ? 'This is enough.' : 'This is not enough yet. Tools can help, too.'}</p>`.text;
    const ok = [...body.closest('dialog')?.querySelectorAll('button') ?? []].at(-1);
    if (ok) ok.disabled = !chosen.size;
  };
  body.addEventListener('click', (e) => {
    const friend = e.target.closest('[data-friend]')?.dataset.friend;
    if (!friend) return;
    if (!chosen.delete(friend)) chosen.add(friend);
    draw();
  });
  const answer = modal({ title: tr('Request help'), body, actions: [{ label: tr('Cancel'), value: false }, { label: tr('Send request'), value: true, primary: true }] });
  draw();
  if (await answer) send({ t: 'ask', option: index, to: [...chosen] });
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
  return html`<small class="pa-no"><i>:cross:</i><span>${no}</span></small>`;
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

function bonusText(k, s) {
  return `+${k} ${SKILLS[s][1]}`;
}

const skillSums = (sum) => Object.entries(sum).map(([s, n]) => skillSpan(s, n));

// The sum of a player and the helpers, on the card.
function togetherLine(game, id, me, players) {
  const helpers = helpersOf(game, id);
  if (!helpers.length) return null;
  const names = [id, ...helpers].map((p) => (p === me ? tr('You') : nameOf(players, p))).join(', ');
  return html`<p class="pa-have"><span>Together (${names}):</span> ${skillSums(strength(game, id))}</p>`;
}

const helpedText = (players, id) => `helped ${nameOf(players, id)}`;

// A plan of a friend, with the buttons for everybody who still has to answer.
function voteBar(game, id, me, players) {
  const { plan } = game.table[id];
  if (!plan) return null;
  const other = { skip: 'Wants to do nothing', charm: 'Wants to use the talisman' }[plan.t];
  return html`<div class="pa-vote">${other && planTitle(other)}${toVote(game, me).includes(id) ? voteButtons(id, plan) : stillNote(game, id, players)}</div>`;
}

const planTitle = (text) => html`<p><b>${text}</b></p>`;
const stillNote = (game, id, players) => html`<p>${stillText(game, id, players)}</p>`;

function voteButtons(id, plan) {
  const vote = (yes) => json({ t: 'vote', who: id, key: planKey(plan), yes });
  return html`<div class="cta"><button data-send="${vote(false)}">Decline</button><button class="primary" data-send="${vote(true)}">Accept</button></div>`;
}
const stillText = (game, id, players) => `Waiting for: ${votesLeft(game, id).map((p) => nameOf(players, p)).join(', ')}`;

// My own plan, or why I have to choose again.
function planNote(game, me, players, send) {
  const { plan, declined } = game.table[me];
  if (plan) return html`${voteBar(game, me, me, players)}<div class="cta">${send({ t: 'unplan' }, 'Take it back', 'quiet')}</div>`;
  if (!declined) return null;
  return html`<p class="center bad"><b>${declined.by ? declinedText(players, declined.by) : 'This does not work any more. Choose again.'}</b></p>`;
}
const declinedText = (players, id) => `${nameOf(players, id)} declined. Choose again.`;
const wantsText = (players, ids) => `Accept or decline below: ${ids.map((id) => nameOf(players, id)).join(', ')}`;

const costsOf = (option) => html`${list(option.need, SKILLS)}${list(option.cost, STUFF)}${list(option.give, TOOL_SIGNS)}${option.mood ? moodChip(option) : ''}${option.discard ? discardChip(option) : ''}${!option.need && !option.cost && !option.discard && !option.give && !option.mood ? freeChip() : ''}`;
const gainsOf = (option) => html`${list(option.gain, GAIN)}${option.join ? joinChip(option) : ''}${option.turn ? turnChip(option) : ''}${woundChip(option)}${!option.gain && !option.lose && !option.turn ? safeChip() : ''}`;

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

// Does the card of a friend stay on the table? When all accept or decline, it stays to the end of the round.
function cardStays(game, id, me) {
  const seat = game.table[id];
  if (!seat || seat.hidden) return false;
  if (game.phase !== 'face') return false;
  if (!seat.done && game.table[me]?.help === id) return false; // I see it above
  return game.confirm || (!seat.done && !seat.help);
}

// What happened to a card that is done.
function pastNote(game, id, players) {
  const seat = game.table[id];
  if (seat.help) return html`<p class="pa-past">:pahelp: <span>${helpedText(players, seat.help)}</span></p>`;
  const news = game.news.find((n) => n.id === id);
  if (news?.charm) return html`<p class="pa-past">:pacharm: <span>The talisman keeps the danger away.</span></p>`;
  return news?.skip ? html`<p class="pa-past"><span>No action</span></p>` : null;
}

// ---- The window about one line of a card ----

const ABOUT = {
  paint: 'A picture for your cave. With five pictures you win.', person: 'A new person joins your group. Each person eats 1 food at night.', dream: 'A dream card goes on top of your own deck.',
  idea: 'Your tribe learns to make a new tool.', heal: 'Takes wounds away from your people.', craft: 'You can make tools. The camp pays for them.',
  hit: 'The beast gets weaker.', saved: 'People are safe now.', guard: 'A warrior protects your tribe.',
};
const inCamp = 'It goes to the camp. All can use it.';

function infoLine(n, [name, icon], text, short = false) {
  return html`<li class="${short ? 'short' : ''}"><b>${n}</b> ${icon} <b>${name}</b><small>${text}</small></li>`;
}
const infoLines = (part, names, text, have) => Object.entries(part ?? {}).filter(([, n]) => n).map(([key, n]) => infoLine(n, names[key], text(key), have && have(key) < n));
const plainLine = (icon, text) => html`<li>${icon} ${text}</li>`;

function needLines(game, id, option) {
  const have = strength(game, id);
  const seat = game.table[id];
  const tools = (t) => (game.tools[id][t] ?? 0) - (seat.used?.[t] ?? 0);
  return [...infoLines(option.need, SKILLS, (s) => `Your people, your tools and your helpers have ${have[s]} now.`, (s) => have[s]),
    ...infoLines(option.cost, STUFF, (s) => `The camp pays this. It has ${game.camp[s]}.`, (s) => game.camp[s]),
    ...infoLines(option.give, TOOL_SIGNS, (t) => `You give this tool away. You have ${tools(t)}.`, tools),
    ...(option.mood ? [plainLine(MOODS[option.mood], 'This only works when the jungle tribe is in this mood.')] : []),
    ...(option.discard ? [plainLine('', `Discard ${option.discard}: this many cards go away from the top of your own deck. Each danger among them brings a wound.`)] : [])];
}

function gainLines(option) {
  const wounds = option.lose?.wound;
  return [...infoLines(option.gain, GAIN, (key) => ABOUT[key] ?? inCamp),
    ...(option.join ? [plainLine('', `${tr(PEOPLE[option.join].name)} joins your group.`)] : []),
    ...(option.turn ? [plainLine(MOODS[option.turn], 'The jungle tribe changes its mood.')] : []),
    ...(wounds ? [infoLine(wounds, ['Wound', ':pawound:'], 'You choose who gets hurt. Too many wounds, and the person dies. That brings a skull.', true)] : [])];
}

const linesOr = (lines, empty) => (lines.length ? html`<ul>${lines}</ul>` : empty);
const NO_NEED = html`<p>Nothing. This is free.</p>`;
const NO_GAIN = html`<p>Nothing bad happens. You are safe.</p>`;
const notNow = (no) => html`<p class="bad">Not possible now: ${no}</p>`;

function showOption({ game }, id, i) {
  const card = CARDS[game.table[id].card];
  const option = card.options[i];
  const need = needLines(game, id, option);
  const gain = gainLines(option);
  const no = blocked(game, id, option);
  const body = el('div', { className: 'pa-about' });
  body.innerHTML = html`<h3>You need</h3>${linesOr(need, NO_NEED)}
    <h3>What happens</h3>${linesOr(gain, NO_GAIN)}
    <p class="hint">${card.out && !option.stay ? 'After this the card leaves the game.' : 'The card comes back on another day.'}</p>
    ${no && notNow(no)}`.text;
  void modal({ title: tr(card.name), body });
}

// ---- The window about one card pack ----

// The special rule of a pack: what it wants from you, or gives you at the start.
function packRules(game, { setup = {} }) {
  const { camp, recipes = [], ideas, guards, quest = {}, mood } = setup;
  return [...infoLines(camp, STUFF, () => 'You have this at the start.'),
    ...recipes.map((t) => infoLine('', TOOL_SIGNS[t], 'You can make this tool from the start.')),
    ...(ideas ? [infoLine(ideas, GAIN.idea, 'You know more tools from the start.')] : []),
    ...(guards ? [infoLine(guards, GAIN.guard, `Each warrior takes one wound for you. ${game.guards} are left.`)] : []),
    ...(quest.beast ? [infoLine(quest.beast, GAIN.hit, `You must do this to win. Still to do: ${game.quests.beast}`)] : []),
    ...(quest.rescue ? [infoLine(quest.rescue, GAIN.saved, `You must do this to win. Still to do: ${game.quests.rescue}`)] : []),
    ...(mood ? [plainLine(MOODS[game.mood], 'This is the mood of the jungle tribe now. Some lines need a friendly tribe.')] : [])];
}

const packLine = (o) => html`<div class="pa-did">${costsOf(o)} <b>:arrow:</b> ${gainsOf(o)}</div>`;
const packCard = (name, lines) => html`<li class="pa-pack-card">${thumb(name)}<div><b>${name}</b>${lines.map(packLine)}</div></li>`;
const dangerList = (cards) => html`<h3>Dangers</h3><ul>${cards.map((c) => packCard(c.name, c.options))}</ul>`;

function showPack({ game }, id) {
  const pack = MODULES[id];
  const cards = [...new Map(SETS[id].map((c) => [CARDS[c].name, CARDS[c]])).values()];
  const goals = cards.map((c) => [c.name, c.options.filter((o) => o.gain?.paint || o.gain?.hit || o.gain?.saved)]).filter(([, lines]) => lines.length);
  const dangers = cards.filter((c) => c.danger);
  const special = packRules(game, pack);
  const body = el('div', { className: 'pa-about' });
  body.innerHTML = html`<p>${pack.text}</p>
    <h3>:pamoon: <span>Each night</span></h3><p>${pack.night.text}</p><ul>${infoLines(pack.night.cost, STUFF, (s) => `The camp has ${game.camp[s]} now.`, (s) => game.camp[s])}</ul>
    <p class="hint">If you do not pay, you get a skull. Before that each person eats 1 food.</p>
    ${game.modules.length > tonight(game).length && html`<p class="hint">${tonight(game).includes(id) ? 'With many packs they take turns. This one wants something tonight.' : 'With many packs they take turns. This one wants nothing tonight.'}</p>`}
    ${special.length > 0 && html`<h3>Special rule</h3><ul>${special}</ul>`}
    ${goals.length > 0 && html`<h3>Here you reach your goal</h3><ul>${goals.map(([name, lines]) => packCard(name, lines))}</ul>`}
    ${dangers.length > 0 && dangerList(dangers)}`.text;
  void modal({ title: tr(pack.name), body });
}

function doButton(inside, i, active) {
  return html`<button class="pa-option" ${active ? '' : 'disabled'} data-send="${json({ t: 'do', option: i })}">${inside}</button>`;
}

const send = (action, label, look = '', off = false) => html`<button class="${look}" ${off ? 'disabled' : ''} data-send="${json(action)}">${label}</button>`;

// ---- Cards ----

// A line that does not work is no button. So the button to request help fits into it.
const closedLine = (inside, no, ask) => html`<div class="pa-option no">${inside}<div class="pa-why">${noNote(no)}${ask}</div></div>`;

function optionLine({ game, players }, id, option, i, active) {
  const no = blocked(game, id, option);
  const { done, help, plan } = game.table[id];
  const did = done && !help && game.news.find((n) => n.id === id)?.option === i;
  const wanted = plan?.t === 'do' && plan.option === i;
  const closed = done || plan || (help && !active);
  const past = did || wanted ? 'did' : 'gone';
  const inside = html`<span>${costsOf(option)}</span><b>:arrow:</b><span>${gainsOf(option)}${did && ' :tick:'}</span>`;
  const line = active && no ? closedLine(inside, no, askButton(game, id, option, i, players)) : doButton(inside, i, active);
  return html`<div class="pa-line ${closed ? past : ''}">${line}<button class="pa-info" data-info="${id}" data-option="${i}" aria-label="Info" title="Info">i</button></div>`;
}

// The own card, or the card of a friend.
function bigCard(ui, id, active) {
  const { me, players, game } = ui;
  const { card: number, done, help } = game.table[id];
  const card = CARDS[number];
  return html`<div class="pa-card ${card.back}"><div class="pa-banner"><img src="${raw(bannerArt(card))}" alt="" draggable="false"><header><b>${card.name}</b></header></div>
      ${card.options.map((o, i) => optionLine(ui, id, o, i, active))}
      ${active && offerLine(game, id)}
      ${done || help ? pastNote(game, id, players) : togetherLine(game, id, me, players)}</div>`;
}

// ---- People and tools ----

const skillIcons = (skills) => Object.entries(skills).map(([s, n]) => SKILLS[s][1].repeat(n)).join('');

// `tap`: what a tap on a person does: 'hurt', 'heal' or nothing.
function personHtml(p, i, tap) {
  const person = PEOPLE[p.kind];
  const picture = raw(avatarArt(String(p.kind).padStart(2, '0')));
  const inside = html`<img class="pa-avatar" src="${picture}" alt="" draggable="false"><small>${person.name}</small><em>${skillIcons(person.skills)}</em><i>${hearts(p)}</i>`;
  const can = tap === 'hurt' || (tap && p.wounds > 0);
  return can ? html`<button class="pa-person target" data-send="${json({ t: tap, person: i })}" aria-label="${person.name}">${inside}</button>` : html`<div class="pa-person">${inside}</div>`;
}

const groupHtml = (game, id, tap) => html`<div class="pa-group">${game.groups[id].map((p, i) => personHtml(p, i, tap))}</div>`;
const effectOf = ({ text, adds }) => text ?? Object.entries(adds).map(([s, k]) => bonusText(k, s)).join(' ');
const toolImage = (tool) => html`<img class="pa-tool-img" src="${raw(toolArt(tool))}" alt="" draggable="false">`;

// Can I use my tools now, for my card or for the card of a friend?
function canUseTools({ me, game, phase, seat }) {
  if (!seat || seat.hidden || phase !== 'face') return false;
  return !game.table[seat.help ?? me].done;
}

function toolHtml(ui, id, tool, n) {
  const { me, game, seat } = ui;
  const { name, adds } = TOOLS[tool];
  const label = html`${toolImage(tool)} ${name}${n > 1 ? amountText(n) : ''} <small>${effectOf(TOOLS[tool])}</small>`;
  const mine = id === me && canUseTools(ui);
  if (mine && tool === 'charm' && CARDS[seat.card].danger) return send({ t: 'charm' }, label, 'pa-tool');
  if (!mine || tool === 'charm' || !Object.keys(adds).length) return html`<span class="pa-tool">${label}</span>`;
  const used = game.table[id].used?.[tool] ?? 0;
  return html`<button class="pa-tool ${used ? 'chosen' : ''}" aria-pressed="${used > 0}" data-send="${json({ t: 'tool', tool, back: used >= n })}">${label}${used ? usedText(used) : ''}</button>`;
}

const toolsHtml = (ui, id) => html`<div class="pa-tools">${Object.entries(ui.game.tools[id]).filter(([, n]) => n > 0).map(([tool, n]) => toolHtml(ui, id, tool, n))}</div>`;

// ---- What to do now ----

const SLEEPS = html`<p class="center">Your group sleeps. :pasleep:</p>`;
const sleepButton = html`<button class="quiet mini" data-set='{"sleep":true}'>Go to sleep early</button>`;

function pickTask({ me, game, seat, local }) {
  if (seat) return html`<p class="center">You go to: <img class="pa-thumb" src="${raw(seatBack(seat))}" alt="" draggable="false"> <b>${BACKS[seat.back][0]}</b>. The others still pick.</p><div class="cta">${send({ t: 'undo' }, 'Pick again', 'quiet')}</div>`;
  if (!game.decks[me]) return SLEEPS;
  return html`<p class="center"><b>Where does your group go?</b></p><div class="pa-backs">${game.backs.map((b, i) => backButton(b, i))}</div>
        ${game.river > 0 && game.tools[me].raft && html`<div class="cta">${send({ t: 'river' }, raftLabel(game))}</div>`}
        <p class="center hint">${game.decks[me]} cards left today. ${local.sleep ? '' : sleepButton}</p>
        ${local.sleep && sleepNote(send)}`;
}

function recipeButton({ camp }, tool) {
  const { name, cost } = TOOLS[tool];
  const can = Object.entries(cost).every(([s, n]) => camp[s] >= n);
  return html`<button class="pa-tool" ${can ? '' : 'disabled'} data-send="${json({ t: 'craft', tool })}">${toolImage(tool)} ${name} <small>${effectOf(TOOLS[tool])}</small><span>${list(cost, STUFF)}</span></button>`;
}

const hurtTask = ({ game, seat }) => html`<p class="center"><b class="bad">:pawound: Who gets the wound? (${seat.hurt})</b> Tap a person.</p>${game.guards > 0 && guardButton(send, game)}`;
const healTask = ({ seat }) => html`<p class="center"><b>:paheal: Who gets well? (${seat.heal})</b> Tap a person.</p>`;
const craftTask = ({ game, seat }) => html`<p class="center"><b>:patools: Make up to ${seat.craft} tools</b></p><div class="pa-tools">${game.recipes.map((t) => recipeButton(game, t))}</div><div class="cta">${send({ t: 'enough' }, 'Enough', 'primary')}</div>`;

// I help a friend: I see that card.
function helpTask(ui) {
  const { me, game, players, seat: { help } } = ui;
  return html`<p class="center">You help <b>${nameOf(players, help)}</b>. You can add tools.</p>${bigCard(ui, help, false)}${voteBar(game, help, me, players)}<div class="cta">${send({ t: 'help', who: null }, 'Stop helping', 'quiet')}</div>`;
}

// I act with my own card.
function cardTask(ui) {
  const { me, game, players, seat } = ui;
  const { danger } = CARDS[seat.card];
  const helpers = helpersOf(game, me);
  const others = Object.keys(game.table).filter((id) => id !== me && !game.table[id].done && !game.table[id].help);
  const asks = others.map((id) => askNote(game, me, id, players));
  const note = planNote(game, me, players, send);
  if (seat.plan) return html`${asks}${bigCard(ui, me, false)}${note}`;
  return html`${note}${asks}${bigCard(ui, me, true)}${helpers.length > 0 && helpersNote(helpers, players)}
        ${!danger && helpButtons(helpers, others.filter((id) => !asksMe(game, id, me)), send, players)}`;
}

function faceTask(ui) {
  const { seat } = ui;
  if (!seat) return SLEEPS;
  if (seat.hurt) return hurtTask(ui);
  if (seat.heal) return healTask(ui);
  if (seat.craft) return craftTask(ui);
  if (seat.done) return html`<p class="center">Done. The others are still busy.</p>`;
  return seat.help ? helpTask(ui) : cardTask(ui);
}

function billHtml({ game, plays }, { module, paid }, i) {
  const { picture, night } = MODULES[module];
  return html`<div class="pa-bill"><p>${thumb(picture)} <b>${night.text}</b> ${list(night.cost, STUFF)}</p>${billPanel(paid, plays, send, i, game, module)}</div>`;
}

function nightTask(ui) {
  const { game } = ui;
  const open = game.bills.some((b) => b.paid === null);
  return html`<p class="center"><b>:pamoon: Night ${game.day}</b><br>${game.hungry ? hungryText(game) : fedText(game)}</p>
      ${game.bills.map((bill, i) => billHtml(ui, bill, i))}
      ${!open && morningButton(send)}`;
}

const TASKS = { pick: pickTask, face: faceTask, night: nightTask };

// What a tap on my people does now.
function tapOf({ phase, seat }) {
  if (phase !== 'face' || !seat) return null;
  if (seat.hurt) return 'hurt';
  return seat.heal ? 'heal' : null;
}

// ---- The parts of the screen ----

function friendHtml(ui, id) {
  const { me, game, players, phase } = ui;
  const state = playerState(game, id, game.table[id], phase, players);
  return html`<div class="seat"><header>${who(players, id)}<small>${state ? stateText(state) : ''}${game.decks[id]} cards</small></header>
      <p class="pa-have">${skillSums(skillsOf(game, id))}</p>${groupHtml(game, id)}${toolsHtml(ui, id)}
      ${cardStays(game, id, me) && [bigCard(ui, id, false), voteBar(game, id, me, players)]}</div>`;
}

function ownHtml(ui) {
  const { me, game, phase, seat } = ui;
  const task = TASKS[phase]?.(ui);
  return html`<div class="own side-bar">${task && taskSheet(phase, seat, task)}
      <div class="seat"><header>Your group</header><p class="pa-have">${skillSums(skillsOf(game, me))}</p>${groupHtml(game, me, tapOf(ui))}${toolsHtml(ui, me)}</div></div>`;
}

const QUESTS = { beast: ':pabeast: Hits to go', rescue: ':pasaved: People to save' };
const campItem = ([s, n]) => html`<span>${STUFF[s][1]} <b>${n}</b><small>${STUFF[s][0]}</small></span>`;
const packButton = (m) => html`<li><button data-pack="${m}">${thumb(MODULES[m].picture)}<p><b>${MODULES[m].name}</b><br>${MODULES[m].text}</p><i aria-hidden="true">i</i></button></li>`;

function statsHtml(game) {
  const { phase } = game;
  return html`<div class="stats">${stat('Day', game.day)}${dots('Win :papaint:', game.paint, GOAL, '#e07b2e')}${dots('Lose :paskull:', game.skulls, GOAL, '#e5484d')}
      ${Object.entries(game.quests ?? {}).map(([q, n]) => stat(QUESTS[q], n || ':tick:'))}${game.guards > 0 && stat(':paguard: Warriors', game.guards)}${game.mood && stat('Jungle tribe', MOODS[game.mood])}
      ${phase !== 'over' && steps(['Pick a card', 'Act', 'Night'], ['pick', 'face', 'night'].indexOf(phase))}</div>`;
}

const resultHtml = (game) => html`<div class="sheet center"><p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'The cave tells your story!' : 'The tribe is lost.'}</p><p>${game.paint} pictures, ${game.skulls} skulls, ${game.day} days.</p></div>`;

function render({ me, players, game }, local) {
  const { phase } = game;
  const over = phase === 'over';
  const plays = game.players.includes(me);
  const ui = { me, players, game, local, phase, plays, seat: plays ? game.table[me] : null };
  const open = plays ? toVote(game, me) : [];
  return html`<div class="felt wide-felt">
    ${statsHtml(game)}
    <div class="pa-camp">${Object.entries(game.camp).map(campItem)}<span>:patribe: <b>${people(game)}</b><small>People</small></span></div>
    ${!over && html`<p class="hint center">${tonightText(game)}</p>`}
    <h3 class="pa-tasks">Level Tasks</h3>
    <ul class="pa-stories">${game.modules.map(packButton)}</ul>
    ${over && resultHtml(game)}
    ${open.length > 0 && html`<p class="pa-wants">${wantsText(players, open)}</p>`}
    ${plays && ownHtml(ui)}
    ${game.players.filter((id) => id !== me).map((id) => friendHtml(ui, id))}
  </div>`;
}

export function mount(root, { send }) {
  const screen = mountScreen(root, { send, render, keyOf: (g) => `${g.day}${g.phase}${json(g.decks)}` });
  let view = null;
  const open = (e) => {
    const pack = e.target.closest('[data-pack]');
    if (pack) showPack(view, pack.dataset.pack);
    if (e.target.closest('[data-about]')) showOffer();
    const ask = e.target.closest('[data-ask]');
    if (ask) void requestHelp(view, Number(ask.dataset.ask), send);
    const button = e.target.closest('[data-info]');
    if (button && view.game.table[button.dataset.info]) showOption(view, button.dataset.info, Number(button.dataset.option));
  };
  root.addEventListener('click', open);
  return {
    ...screen,
    update(next) { view = next; screen.update(next); },
    unmount() { root.removeEventListener('click', open); screen.unmount(); },
  };
}
