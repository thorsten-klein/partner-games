import { countdown, withClock } from '../shared/clock.js';
import { icons, html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { FIRST_LIMITS, MISSIONS, OWN_TURN } from './missions.js';
import { canPoint, canSolo, mayDetect, mayUseGear, newGame, onlyReds, passCost, usable, whyNot } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [
  { name: 'mission', finished: (game) => [game.mission], label: 'Mission', choices: MISSIONS.map((_, i) => [i + 1, `${i + 1}`]) },
  { name: 'pace', label: 'Lives', choices: [['relaxed', 'Relaxed'], ['normal', 'Normal']] },
];
export const create = ({ options: { mission, pace }, players }) => {
  // One mission needs three players. Two take the next one.
  const n = Number(mission);
  return newGame({ players, mission: players.length < (MISSIONS[n - 1].min ?? 2) ? n + 1 : n, relaxed: pace === 'relaxed' });
};
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (game.phase === 'play' && game.turn === id ? 'Turn' : '');
export const decided = (game, id) => (game.phase === 'info' && game.players.includes(id) ? !game.todo[id] : null);
export const nextOptions = (game, before) =>
  ({ ...before, mission: Math.min(MISSIONS.length, game.mission + (game.won ? 1 : 0)) });
export const nextLabel = (game) => (game.won && game.mission < MISSIONS.length ? 'Next mission' : 'Try again');

export { extras } from './extras.js';
export const risky = ['cut', 'solo', 'trip', 'reds', 'snip']; // moves that cannot be changed later

export const rules = `
  <p>Cut all wires of the bomb, but never a red one. You see only your own wires. All stands are sorted from low to high.</p>
  <ol>
    <li>At the start each player shows the value of one own blue wire.</li>
    <li>On your turn, pick a value that you have. Then point at a wire of another player that should have the same value.</li>
    <li>Right? Both wires are cut. Wrong? The team loses a life, and the real value is shown.</li>
    <li>You have <b>all</b> wires that are left of a value? Then cut them alone.</li>
  </ol>
  <p><b>Blue</b> wires: 1 to 12, four of each. <b>Yellow</b> wires all count as “yellow”. The list at the top shows where yellow and red wires may sit: 4.1 is just after the 4s.</p>
  <p><b>Red</b> wires: point at one and the bomb explodes. If you have only red wires left, show them.</p>
  <p><b>Double detector:</b> once per mission you can point at two wires of one stand. One of them must be right.</p>
  <p><b>Equipment:</b> each card has a number. When two wires of this number are cut, the card is ready. Everybody can use it, but only once. Tap a card to read what it does.</p>
  <p>There are 42 missions. Many have a special rule. You see it in the game.</p>`;

// Name and effect of the equipment.
export const TOOLS = {
  1: ['Label ≠', 'Mark two of your wires that are side by side and have different values.'],
  2: ['Swap', 'Swap one closed wire with another player.'],
  3: ['Triple detector', 'Point at three wires of one stand. One of them must be right.'],
  4: ['Note', 'Show the value of one of your blue wires.'],
  5: ['Super detector', 'Point at a whole stand. One wire must be right.'],
  6: ['Clock back', 'The team gets one life back.'],
  7: ['Batteries', 'One or two players can use their double detector again.'],
  8: ['Radar', 'Say a number. Each stand answers if it has this number.'],
  9: ['Stabilizer', 'For this turn: a wrong wire costs no life, and red does not explode.'],
  10: ['Double question', 'Say two values that you have and point at one wire. One of them must be right.'],
  11: ['Coffee break', 'Skip your turn and pick who is next.'],
  12: ['Label =', 'Mark two of your blue wires that are side by side and equal.'],
  13: ['Secret drawer', 'Get two more pieces of equipment.'],
};
const LIMIT_TEXT = {
  A: 'Cut only even numbers.', B: 'Cut only odd numbers.', C: 'Cut only 1 to 6.', D: 'Cut only 7 to 12.', E: 'Cut only 4 to 9.',
  F: 'Do not cut 4 to 9.', G: 'No equipment and no double detector.', H: 'You cannot point at wires with a token. A miss shows no value.',
  I: 'You cannot point at the last closed wire of a stand.', J: 'You cannot point at the first closed wire of a stand.',
  K: 'You cannot cut alone.', L: 'A miss costs two lives.',
};
const NOTES = {
  order: { 2: 'Cut two wires of the first number before you cut the next number in the row.', 4: 'Cut all wires of the first number before you cut the next number in the row.' },
  snip: 'There is no order of play. The fastest one takes the turn, but not twice in a row.',
  deadly: 'The number on the card is as bad as red.',
  tape: 'Equipment needs two pairs: its own number and the number on the tape.',
  three: 'Each red wire went to another player. Find all three and cut them at once. You cannot show red wires alone.',
  rookie: 'The captain is new here. If the captain points at a wrong wire, the bomb explodes.',
  boxes: 'The equipment is hidden. When all wires of the number on the card are cut, you get one piece.',
  liar: 'The captain lies. The tokens of the captain show what a wire is not.',
  bat: 'Each turn a number comes up, and each stand says if it has it. The active player picks who must cut it.',
  last: 'The last wire of each stand is not sorted. Equipment does not work on it.',
  missing: 'At the start you show values that you do not have. After two yellow wires, each player gives a token to the next one.',
  four: 'The four wires of the number on the card must be cut at once. Then you get equipment. Each round one piece is lost.',
  whisper: 'Nobody may say a number out loud. Whoever does it costs the team a life.',
  cards: 'You can only cut numbers that are face up. Then the card is turned down. If all are down, they come back.',
  tokens: 'There are no double detectors. After two yellow wires, each player takes one of the new tokens.',
  careless: 'The captain forgot all tools and cannot use any. If the captain points at a wrong wire, the bomb explodes.',
  guess: 'Before each turn, the player before you hides a number card. If you cut this number, the team loses a life.',
  limits: 'Each player picks a limit and must follow it. If you cannot follow it any more, it is gone.',
  prank: 'All must follow the limit. Before each turn, the captain may take a new one.',
  secret: 'One player is the weak link and must follow a secret limit. Find out who it is and which limit it is. If the weak link cannot cut, you lose two lives.',
  locked: 'The last wire of each stand is not sorted. You can cut it only after all yellow wires. Equipment does not work on it.',
  arrow: 'Cut the numbers in the row in the order of the arrow. After two wires of the first number, the arrow can move to the other end.',
  joker: 'All must follow the limit. It changes when all four wires of a number are cut.',
  flip: 'The captain cannot see the last own wire, but the others can. Only the captain may cut it. A mistake there is the end.',
  noble: 'The four wires of the number on the card must be cut at once. Then you get new tokens. Each round one of them is lost.',
  trip: 'Yellow wires are cut one by one. Point at one with the special button. Each one brings a life.',
};
const TOKEN_NOTES = { parity: 'Tokens only show even or odd.', count: 'Tokens show how many wires of this value the stand has, not the value.' };
const REASONS = {
  red: 'Somebody touched a red wire.', lives: 'You have no lives left.', time: 'The time is over.', stuck: 'A player cannot cut any wire now.',
  rookie: 'The captain made a mistake.', three: 'Not all three wires were red.', four: 'Not all four wires were right.',
  flip: 'The turned wire was cut in the wrong way.', alone: 'Nobody is left to find the last yellow wire.',
};

const text = (value) => (value === 'yellow' ? 'yellow' : value);

function tokenText(info) {
  if (info === 'yellow') return 'Y';
  if (info === 'even') return '2·4';
  if (info === 'odd') return '1·3';
  return String(info).replace('x', '×').replace('!', '≠');
}

const token = (info) => tokenText(info);
const spoken = (info) => ({ yellow: 'yellow', even: 'even', odd: 'odd' })[info] ?? token(info);

export const notes = (game) => (game.phase === 'over' ? null : 'text');
export const story = (game) => game.news && { ...game.news, left: game.lives };
export const tell = (entry, players, me) => newsLine(entry, players, me);

function guessNoteText(n) {
  return `The hidden card was ${n.guess}. That costs a life.`;
}

function guessNote(n) {
  return html` ${guessNoteText(n)}`;
}

function newsLine(n, players, me) {
  if (!n) return html``;
  const by = n.by === me ? 'You' : nameOf(players, n.by);
  const to = n.to === me ? 'you' : nameOf(players, n.to);
  const line = {
    hit: () => `${by} cut ${text(n.value)} with ${to}.`,
    miss: () => (n.real === undefined ? `${by} said ${text(n.value)} to ${to}. Wrong.` : `${by} said ${text(n.value)} to ${to}. Wrong, the token is ${spoken(n.real)}.`),
    red: () => `${by} touched a red wire of ${to}.`,
    solo: () => `${by} cut ${n.count} × ${text(n.value)} alone.`,
    reds: () => `${by} showed the last red wires.`,
    radar: () => `Radar: who has ${n.value}?`,
    gear: () => (n.to ? `${by} used “${TOOLS[n.gear][0]}” with ${to}.` : `${by} used “${TOOLS[n.gear][0]}”.`),
    swap: () => `${by} and ${to} swapped a wire.`,
    three: () => `${by} cut all three red wires.`,
    four: () => `${by} cut all four ${n.value}.`,
    noble: () => `${by} cut all four ${n.value}.`,
    trip: () => (n.real ? `${by} looked for yellow at ${to}. Wrong, it is ${n.real}.` : `${by} found a yellow wire of ${to}.`),
    said: () => 'Somebody said a number. That costs a life.',
    skip: () => `${by} cannot cut and passes.`,
    accuse: () => `${by} thinks it is ${to}. Wrong.`,
    found: () => `${by} found the weak link: ${to}.`,
    weak: () => `${by} was the weak link and could not cut. That costs two lives.`,
  }[n.type]();
  const bad = ['miss', 'red', 'said', 'accuse', 'weak'].includes(n.type) || (n.type === 'trip' && n.real) || n.guess;
  return html`<p class="news center ${bad ? 'bad' : 'good'}">${line}${n.guess && guessNote(n)}</p>`;
}

function kindOfWire(known) {
  if (known === undefined) return 'closed';
  if (known === 'yellow' || known === 'red') return known;
  return 'blue';
}

function shownValue(known, w) {
  if (known === undefined) return '';
  if (known === 'yellow') return w.size ?? 'Y';
  if (known === 'red') return w.size ?? 'R';
  return known;
}

function wireLabel(w, isMine) {
  if (w.cut) return `cut ${text(w.value)}`;
  if (isMine && w.value) return `your ${text(w.value)}`;
  if (w.info) return `known ${spoken(w.info)}`;
  return 'closed wire';
}

function tapeNote(g) {
  return html`<i>+${g.tape}</i>`;
}

function gearHtml(g, local, gearArt) {
  if (g.hidden) return html`<span class="gear hidden-gear" aria-label="Hidden equipment">?</span>`;
  return html`<button class="gear ${g.open && !g.used ? 'open' : ''} ${g.used ? 'used' : ''} ${local.read === g.id ? 'picked' : ''}" data-set="${json({ read: g.id })}">
      <img class="gear-thumb" src="${raw(gearArt(g.id))}" alt="" draggable="false"><b>${g.id === 13 ? 'Y' : g.id}${g.tape && tapeNote(g)}</b>${TOOLS[g.id][0]}</button>`;
}

function gearHint(reading, game) {
  if (reading.used) return 'This is used up.';
  if (reading.id === 6 && game.lives >= game.maxLives) return 'You have all lives.';
  if (reading.open) {
    if (OWN_TURN.includes(reading.id)) return 'Use it on your own turn.';
    return 'You can use it at any time.';
  }
  if (reading.id === 13) return 'Ready after two yellow wires.';
  if (reading.tape) return `Ready after two wires of ${reading.id} and two of ${reading.tape}.`;
  return `Ready after two wires of ${reading.id}.`;
}

const ONE_TO_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const ALL_VALUES = [...ONE_TO_12, 'yellow'];
const number = (n, action) => html`<button class="number bb-choice " data-send="${json(action)}" aria-label="${text(n)}">${n === 'yellow' ? 'Y' : n}</button>`;
const button = (action, label, main = 'primary') => html`<button class="${main} bb-choice" data-send="${json(action)}">${label}</button>`;
const sheet = (title, body = '') => html`<div class="sheet center"><p><b>${title}</b></p>${body}</div>`;
const card = (n, extra = '') => html`<b class="number-card ${extra}">${n}</b>`;

function tokenPanel({ me, name, rule, game }) {
  const [next] = game.queue;
  const after = game.players[(game.players.indexOf(me) + 1) % game.players.length];
  if (next !== me) return html`<p class="center">${name(next)} picks a token.</p>`;
  if (rule === 'tokens') return sheet('Take one token. Everybody sees if you have this value.', html`<div class="row center">${game.offer.map((n) => number(n, { t: 'token', value: n }))}</div>`);
  return sheet(`Which value do you ask ${name(after)} for?`, html`<div class="row center">${ALL_VALUES.map((n) => number(n, { t: 'token', value: n }))}</div>`);
}

function cutStep(value, chosen) {
  if (value === undefined) return 0;
  if (chosen.length) return 2;
  return 1;
}

function cutHint(value, many, chosen) {
  if (value === undefined) return 'Your turn. Tap one of your wires.';
  if (many) return 'Too many wires. Tap one again to clear it.';
  if (chosen.length === 2) return 'Double detector: one of the two must fit.';
  return `Where is another ${text(value)}? Tap a wire.`;
}

function cutPanel({ me, game, rule, value, chosen, mode }) {
  if (rule !== 'three' && onlyReds(game, me)) return html`<p>Only red wires are left.</p><div class="cta"><button class="primary" data-send="${json({ t: 'reds' })}">Show them</button></div>`;
  const alone = value !== undefined && mode === null && canSolo(game, me, value);
  const ready = value !== undefined && chosen.length > 0;
  const many = chosen.length > 2 || (chosen.length === 2 && !mayDetect(game, me));
  return html`${steps(['Your wire', 'The same wire of a friend', 'Cut'], cutStep(value, chosen))}<p>${cutHint(value, many, chosen)}</p>
        <div class="cta">
          ${alone && !chosen.length && html`<button class="primary" data-send="${json({ t: 'solo', value })}">Cut all ${text(value)} alone</button>`}
          ${ready && html`<button class="primary" ${many ? 'disabled' : ''} data-send="${json({ t: 'cut', value, wires: chosen })}">Cut ${text(value)}</button>`}
        </div>`;
}

function seatKey(game, id) {
  return `p${game.players.indexOf(id)}`;
}

function deckText(game) {
  return `${game.deck} tokens are left.`;
}

function boxesText(game) {
  return `${game.boxes} pieces are left.`;
}

function noneText(stand) {
  return `Has no ${stand.none.map((v) => (v === 'yellow' ? 'Y' : v)).join(', ')}`;
}

function wireNote(w) {
  return html`data-note="w${w.id}"`;
}

function infoTag(w) {
  return html`<b class="info ${w.info === 'yellow' ? 'y' : ''}">${token(w.info)}</b>`;
}

function markTag(mark) {
  return html`<b class="between">${mark.same ? '=' : '≠'}</b>`;
}

function answerTag(answer) {
  return html`<b class="answer-tag ${answer ? 'yes' : ''}">${answer ? 'Yes' : 'No'}</b>`;
}

function noneTag(stand) {
  return html`<small class="none">${noneText(stand)}</small>`;
}

function gearKey(reading) {
  return `g${reading.id}`;
}

function missionCard(i, card, n) {
  return html`${i > 0 && '›'}${card(n, i ? 'later' : '')}`;
}

function leftArrow() {
  return html`<b class="arrow">→</b>`;
}

function rightArrow() {
  return html`<b class="arrow">←</b>`;
}

function boxesNote(game) {
  return html`<small>${boxesText(game)}</small>`;
}

function deckNote(game) {
  return html`<small>${deckText(game)}</small>`;
}

function weakText(name, game) {
  return `The weak link was ${name(game.shown.weak)}.`;
}

function valueButton(n, value) {
  return html`<button class="number ${n === value ? 'chosen' : ''}" data-set="${json({ value: n })}">${n === 'yellow' ? 'Y' : n}</button>`;
}

function playerButton(id, name) {
  return html`<button data-set="${json({ who: id })}">${name(id)}</button>`;
}

function seatButton(who_, id, game, name) {
  return html`<button class="${who_.includes(id) ? 'chosen' : ''}" data-set="${json({ [seatKey(game, id)]: 1 })}">${name(id)}</button>`;
}

function cutAllText(game) {
  return `Cut all four ${game.cards[0]}`;
}

function lostReason(game) {
  return html`<p class="center">${REASONS[game.reason]}</p>`;
}

function leftText(game) {
  return `With ${game.cards[0]}`;
}

function rightText(game) {
  return `With ${game.cards.at(-1)}`;
}

function picksText(name, game) {
  return `${name(game.active)} picks who must cut.`;
}

function sizeNote(count) {
  return ` (${count} of them)`;
}

function cutDot(i, cut, n) {
  return html`<i class="${i < (cut[n] ?? 0) ? 'on' : ''}"></i>`;
}

// All that the parts of the screen need to know.
function seatOf({ me, players, game }, local) {
  const plan = MISSIONS[game.mission - 1];
  const { rule } = plan;
  const { phase, turn, stands } = game;
  const playing = game.players.includes(me);
  const waiting = game.guess && !game.guess.card;
  const mode = local.mode ?? null;
  const chosen = Object.keys(local).filter((k) => /^w\d/.test(k) && local[k]).map((k) => Number(k.slice(1)));
  // A new tool, or none: the marks on the wires go away.
  const start = (next) => json({ ...Object.fromEntries(chosen.map((id) => [`w${id}`, null])), give: null, whole: null, stand: null, mode: next, read: null });
  return {
    me, players, game, local, plan, rule, phase, turn, stands, playing, waiting, mode, chosen, start,
    value: local.value,
    value2: local.value2,
    name: (id) => nameOf(players, id),
    mine: phase === 'play' && turn === me && !waiting && !(rule === 'arrow' && !game.arrow),
    own: stands.filter((s) => s.owner === me).flatMap((s) => s.wires).filter((w) => !w.cut),
    tool: mode?.[0] === 'g' ? Number(mode.slice(1)) : null,
    others: game.players.filter((id) => id !== me),
    liar: rule === 'liar' && me === game.captain,
    toDo: playing && phase === 'info' && game.todo[me] > 0,
    cancel: html`<button class="quiet" data-put="${start(null)}">Cancel</button>`,
  };
}

const set = (more) => html`data-set="${json(more)}"`;
const go = (action) => html`data-send="${json(action)}"`;
const markWire = (w) => set({ [`w${w.id}`]: 1 });

// Two wires that a label can join.
function fits(a, b, tool) {
  const free = (w) => w && !w.cut && !w.x;
  if (!free(a) || !free(b)) return false;
  return tool === 12 ? a.kind === 'blue' && a.value === b.value : a.value !== b.value;
}

function canLabel({ chosen, tool }, w, { wires }) {
  const at = wires.indexOf(w);
  const beside = [wires[at - 1], wires[at + 1]];
  if (!chosen.length || chosen.includes(w.id)) return beside.some((x) => fits(w, x, tool));
  return chosen.length === 1 && beside.some((x) => x?.id === chosen[0] && fits(w, x, tool));
}

// Point at a wire. The marks on other stands go away.
function point({ chosen }, w, stand) {
  const away = chosen.filter((id) => !stand.wires.some((x) => x.id === id)).map((id) => [`w${id}`, null]);
  return { ...Object.fromEntries(away), [`w${w.id}`]: 1 };
}

const labelTap = (w, seat, stand) => (stand.owner === seat.me && canLabel(seat, w, stand) ? markWire(w) : null);

// A tap on a wire while a tool is chosen that works at any time.
const TOOL_TAPS = {
  three: markWire,
  four: markWire,
  g1: labelTap,
  g12: labelTap,
  g2: (w, { me }, { owner }) => (owner === me && !w.x ? set({ give: w.id }) : null),
  g4: (w, { me }, { owner }) => (owner === me && w.kind === 'blue' && !w.info && !w.x ? go({ t: 'gear', id: 4, wire: w.id }) : null),
};
// The same for the special moves on the own turn.
const TURN_TAPS = {
  trip: (w, { me }, { owner }) => (owner === me ? null : go({ t: 'trip', wire: w.id })),
  flip: (w, { me, value }, { owner }) => (owner !== me && value !== undefined ? go({ t: 'cut', value, wires: [w.id], flip: true }) : null),
};

function tapOwn(w, { game, me, tool, value }) {
  if (!usable(game, me).some((x) => x.id === w.id) || whyNot(game, me, w.value)) return null;
  if (tool === 10 && value !== undefined && w.value !== value) return set({ value2: w.value });
  return set({ value: w.value });
}

function tapPlay(w, seat, stand) {
  const { me, game, mine, mode, tool, stands } = seat;
  if (Object.hasOwn(TOOL_TAPS, mode)) return TOOL_TAPS[mode](w, seat, stand);
  if (!mine) return null;
  if (Object.hasOwn(TURN_TAPS, mode)) return TURN_TAPS[mode](w, seat, stand);
  if (tool !== null && ![3, 5, 10].includes(tool)) return null;
  if (stand.owner === me) return tapOwn(w, seat);
  if (!canPoint(game, me, stand, w)) return null;
  return set(tool === 5 ? { stand: stands.indexOf(stand), whole: w.id } : point(seat, w, stand));
}

function tapInfo(w, { me, rule, toDo, liar }, { owner }) {
  const wrong = w.kind === 'red' || w.info || w.x || (w.kind !== 'blue' && !liar);
  if (owner !== me || !toDo || rule === 'missing' || wrong) return null;
  return liar ? set({ show: w.id }) : go({ t: 'info', wire: w.id });
}

const TAPS = {
  info: tapInfo,
  swap: (w, { me, game }, { owner }) => (owner === me && game.swap.to === me && !w.x ? go({ t: 'swap', wire: w.id }) : null),
  play: tapPlay,
};

// What does a tap on this wire do?
const tapOn = (w, seat, stand) => (w.cut || !seat.playing ? null : TAPS[seat.phase]?.(w, seat, stand));

// Is this an own wire with the picked value?
const hasPicked = (w, isMine, { value, value2, mode }) => isMine && !w.cut && w.value !== undefined && mode !== 'three' && [value, value2].includes(w.value);

function isMarked(w, isMine, stand, { chosen, local, tool, stands }) {
  if (chosen.includes(w.id) || local.give === w.id || local.show === w.id) return true;
  return tool === 5 && !isMine && !w.cut && !w.x && local.stand === stands.indexOf(stand);
}

function wireHtml(w, stand, seat) {
  const isMine = stand.owner === seat.me;
  const known = w.value ?? w.known;
  const classes = [
    [true, 'wire'],
    [true, w.kind ?? kindOfWire(known)],
    [w.cut, 'cut'],
    [w.x, 'unsorted'],
    [w.known !== undefined, 'peek'],
    [hasPicked(w, isMine, seat), 'picked'],
    [isMarked(w, isMine, stand, seat), 'picked'],
    [seat.game.news?.wires?.includes(w.id), 'fresh'],
  ].filter(([on]) => on).map(([, name]) => name);
  const after = stand.wires[stand.wires.indexOf(w) + 1]?.id;
  const mark = stand.labels.find((l) => l.ids.includes(w.id) && l.ids.includes(after));
  return html`<button class="${classes.join(' ')}" ${!w.cut && !isMine && wireNote(w)} ${tapOn(w, seat, stand) ?? 'disabled'} aria-label="${wireLabel(w, isMine)}"><span>${shownValue(known, w)}</span>${
    w.info && !w.cut && infoTag(w)}${mark && markTag(mark)}</button>`;
}

function standHtml(stand, seat) {
  const { game, stands } = seat;
  const answer = game.news?.type === 'radar' ? game.news.answers[stands.indexOf(stand)] : undefined;
  return html`<div class="stand">${stand.wires.map((w) => wireHtml(w, stand, seat))}${(answer === true || answer === false) && answerTag(answer)}
      ${stand.none.length > 0 && noneTag(stand)}</div>`;
}

function limitText({ me, game, rule }, id) {
  return id === me && rule === 'secret' && game.weak !== me ? 'You are not the weak link.' : LIMIT_TEXT[game.limit[id]];
}

const CAPTAIN_RULES = new Set(['rookie', 'careless', 'liar', 'flip', 'prank']); // here the captain is special

// The stands of one player.
function seatHtml(id, seat) {
  const { me, players, game, rule, phase, turn, stands } = seat;
  return html`<div class="seat ${turn === id && phase === 'play' ? 'turn' : ''}">
    <header>${id === me ? 'Your wires' : who(players, id)}${id === game.captain && CAPTAIN_RULES.has(rule) && html`<small class="job">Captain</small>`}
      ${game.limit[id] && html`<small class="job">${limitText(seat, id)}</small>`}
      <small>${game.detector.includes(id) && phase === 'play' ? 'Detector ready' : ''}</small></header>
    ${phase !== 'over' && html`<p class="low-high" aria-hidden="true"><span>low</span><i></i><span>high</span></p>`}
    ${stands.filter((s) => s.owner === id).map((s) => standHtml(s, seat))}</div>`;
}

const gearArt = (id) => `./bombbusters/art/gear-${String(id).padStart(2, '0')}.webp`;
const DIRECT = new Set([6, 9, 13]); // equipment that needs no choice

function canUseGear({ me, game, playing, phase, mine }, g) {
  if (!g.open || g.used || !playing || phase !== 'play' || !mayUseGear(game, me, g.id)) return false;
  return (mine || !OWN_TURN.includes(g.id)) && !(g.id === 6 && game.lives >= game.maxLives);
}

const useButton = ({ start }, g) => (DIRECT.has(g.id) ? button({ t: 'gear', id: g.id }, 'Use it') : html`<button class="primary" data-put="${start(gearKey(g))}">Use it</button>`);

// The equipment that the player reads, or nothing.
function readBox(seat) {
  const { game, local, mode } = seat;
  const reading = game.gear.find((g) => g.id && g.id === local.read && !g.hidden);
  return reading && mode === null && html`<div class="sheet center"><img class="gear-big" src="${raw(gearArt(reading.id))}" alt="" draggable="false"><p><b>${TOOLS[reading.id][0]}</b></p><p>${TOOLS[reading.id][1]}</p>
    <p class="hint">${gearHint(reading, game)}</p>
    <div class="cta">${canUseGear(seat, reading) && useButton(seat, reading)}
      <button class="quiet" data-set="${json({ read: reading.id })}">Close</button></div></div>`;
}

const cardRow = ({ game }, more = '') => html`<div class="row center">${game.cards.map((n) => card(n))}${more}</div>`;
const limitRow = ({ game }) => html`<p class="news center">${LIMIT_TEXT[game.limits[0]] ?? 'No limit any more.'}</p>`;

function secretRow({ me, name, game, playing }) {
  if (game.shown) return html`<p class="news center">${weakText(name, game)}</p>`;
  return playing && html`<p class="news center">${game.weak === me ? 'You are the weak link. Follow your limit and tell nobody.' : 'Somebody else is the weak link.'}</p>`;
}

// The cards of the mission.
const STRIPS = {
  order: ({ game }) => html`<div class="row center">${game.cards.map((n, i) => missionCard(i, card, n))}</div>`,
  arrow: ({ game }) => html`<div class="row center">${game.arrow === 'left' && leftArrow()}${game.cards.map((n) => card(n))}${game.arrow === 'right' && rightArrow()}</div>`,
  deadly: ({ game }) => html`<div class="row center">${card(game.cards[0], 'danger')}</div>`,
  boxes: (seat) => cardRow(seat),
  bat: (seat) => cardRow(seat),
  cards: (seat) => cardRow(seat),
  four: (seat) => cardRow(seat, !seat.game.done && boxesNote(seat.game)),
  noble: (seat) => cardRow(seat, !seat.game.done && deckNote(seat.game)),
  prank: limitRow,
  joker: limitRow,
  secret: secretRow,
  guess: ({ me, game, playing }) => playing && html`<p class="hint center">Your number cards: ${game.held[me].map((n) => card(n))}</p>`,
};
const NEEDS_CARDS = new Set(['order', 'arrow', 'boxes', 'bat', 'cards', 'four', 'noble']);

function strip(seat) {
  const { rule, game, phase } = seat;
  if (phase === 'over' || (NEEDS_CARDS.has(rule) && !game.cards.length)) return false;
  return STRIPS[rule]?.(seat);
}

const people = ({ me, name }, list, action) => html`<div class="cta">${list.map((id) => button(action(id), id === me ? 'Me' : name(id)))}</div>`;
const friends = ({ others, stands }) => others.filter((id) => stands.some((s) => s.owner === id && s.wires.some((w) => !w.cut)));

const labelBody = ({ tool, chosen }) => chosen.length === 2 && button({ t: 'gear', id: tool, wires: chosen }, 'Put the label');

// The buttons for a chosen equipment.
const TOOL_BODY = {
  1: labelBody,
  12: labelBody,
  2: (seat) => seat.local.give && people(seat, friends(seat), (to) => ({ t: 'gear', id: 2, wire: seat.local.give, to })),
  3: ({ value, chosen }) => value !== undefined && chosen.length > 0 && chosen.length < 4 && button({ t: 'cut', value, wires: chosen, gear: 3 }, `Cut ${text(value)}`),
  5: ({ value, local }) => value !== undefined && local.whole && button({ t: 'cut', value, wires: [local.whole], gear: 5 }, `Cut ${text(value)}`),
  7({ game, local, name }) {
    const used = game.players.filter((id) => !game.detector.includes(id));
    const picked = used.filter((id) => local[seatKey(game, id)]);
    return html`${used.map((id) => seatButton(picked, id, game, name))}${picked.length > 0 && picked.length < 3 && button({ t: 'gear', id: 7, who: picked }, 'Use it')}`;
  },
  8: () => ONE_TO_12.map((n) => number(n, { t: 'gear', id: 8, value: n })),
  10: ({ value, value2, chosen }) => value2 !== undefined && chosen.length === 1 && button({ t: 'cut', value, value2, wires: chosen, ray: true }, 'Cut'),
  11: (seat) => people(seat, friends(seat), (to) => ({ t: 'gear', id: 11, to })),
};

function toolPanel(seat) {
  const [title, effect] = TOOLS[seat.tool];
  return sheet(title, html`<p class="hint">${effect}</p><div class="cta">${TOOL_BODY[seat.tool]?.(seat)}${seat.cancel}</div>`);
}

const jobPanel = ({ mode, chosen, cancel }, title, count) => sheet(title,
  html`<div class="cta">${chosen.length === count && button({ t: mode, wires: chosen }, 'Cut them all')}${cancel}</div>`);

function accuseButtons({ local, others, name }) {
  if (!local.who) return others.map((id) => playerButton(id, name));
  return FIRST_LIMITS.map((c) => button({ t: 'accuse', who: local.who, card: c }, LIMIT_TEXT[c], ''));
}

// A special move is chosen.
const SPECIAL = {
  three: (seat) => jobPanel(seat, 'Tap all three red wires.', 3),
  four: (seat) => jobPanel(seat, `Tap all four ${seat.game.cards[0]}. Your own count, too.`, 4),
  trip: ({ cancel }) => sheet('Tap a wire that you think is yellow.', html`<div class="cta">${cancel}</div>`),
  flip({ me, game, value, cancel }) {
    const same = usable(game, me).filter((w) => w.value === value).length;
    const total = value === 'yellow' ? game.markers.yellow.count : 4;
    const alone = value !== undefined && same + 1 === total - (game.cut[value] ?? 0);
    return sheet(value === undefined ? 'Which value does your turned wire have?' : 'Tap a wire with the same value.',
      html`<div class="row center">${ALL_VALUES.map((n) => valueButton(n, value))}</div>
          <div class="cta">${alone && button({ t: 'solo', value, flip: true }, 'Cut alone')}${cancel}</div>`);
  },
  accuse: (seat) => sheet(seat.local.who ? 'Which limit?' : 'Who is the weak link?', html`<div class="cta">${accuseButtons(seat)}${seat.cancel}</div>`),
};

// More buttons: when to show them, and how they look.
const EXTRAS = [
  [({ mine, rule, game }) => mine && rule === 'three' && !game.done, ({ start }) => html`<button data-put="${start('three')}">Cut the red wires</button>`],
  [({ mine, rule, game }) => mine && ['four', 'noble'].includes(rule) && !game.done, ({ start, game }) => html`<button data-put="${start('four')}">${cutAllText(game)}</button>`],
  [({ mine, rule }) => mine && rule === 'trip', ({ start }) => html`<button data-put="${start('trip')}">Point at a yellow wire</button>`],
  [({ mine, rule, own, me, game }) => mine && rule === 'flip' && me === game.captain && own.some((w) => w.flip), ({ start }) => html`<button data-put="${start('flip')}">Cut the turned wire</button>`],
  [({ mine, rule, game }) => mine && rule === 'secret' && !game.done && !game.changed, ({ start }) => html`<button data-put="${start('accuse')}">Name the weak link</button>`],
  [({ phase, rule, me, game }) => phase === 'play' && rule === 'prank' && me === game.captain && !game.changed && !game.stable && game.limits.length > 0, () => html`<button data-send='{"t":"change"}'>Take a new limit</button>`],
  [({ phase, rule, playing }) => phase === 'play' && rule === 'whisper' && playing, () => html`<button class="quiet" data-send='{"t":"said"}'>Somebody said a number</button>`],
  [({ mine, me, game }) => mine && passCost(game, me) !== null, () => html`<button class="bb-choice" data-send='{"t":"skip"}'>Pass</button>`],
];

function extraButtons(seat) {
  const list = EXTRAS.filter(([when]) => when(seat)).map(([, draw]) => draw(seat));
  return list.length > 0 && html`<div class="cta">${list}</div>`;
}

const wonText = (won) => (won ? 'The bomb is safe. Well done!' : 'Boom! The bomb went off.');
const overPanel = ({ game }) => html`<p class="result center ${game.won ? 'good' : 'bad'}">${wonText(game.won)}</p>${!game.won && lostReason(game)}`;

function limitsPanel({ me, game, name }) {
  const next = game.players.find((id) => !game.limit[id]);
  if (next !== me) return html`<p class="center">${name(next)} picks a limit.</p>`;
  return sheet('Pick your limit for this mission.', html`<div class="cta">${game.limits.map((c) => button({ t: 'limit', card: c }, LIMIT_TEXT[c], ''))}</div>`);
}

function missingPanel({ me, stands, own }) {
  const none = new Set(stands.filter((s) => s.owner === me).flatMap((s) => s.none));
  const free = ALL_VALUES.filter((n) => !none.has(n) && !own.some((w) => w.value === n));
  return sheet('Show a value that you do not have.', html`<div class="row center">${free.map((n) => number(n, { t: 'none', value: n }))}</div>`);
}

function liarPanel({ own, local }) {
  const real = own.find((w) => w.id === local.show)?.value;
  const wrong = ONE_TO_12.filter((n) => n !== real);
  return sheet(local.show ? 'Say a wrong number for this wire.' : 'You lie in this mission. Tap one of your wires.',
    local.show && html`<div class="row center">${wrong.map((n) => number(n, { t: 'info', wire: local.show, value: n }))}</div>`);
}

function infoPanel(seat) {
  if (!seat.toDo) return sheet('Waiting for the others to show a wire.');
  if (seat.rule === 'missing') return missingPanel(seat);
  return seat.liar ? liarPanel(seat) : sheet('Tap one of your blue wires to show its value.');
}

function guessPanel({ me, game, name, turn }) {
  if (game.guess.by !== me) return html`<p class="center">${name(game.guess.by)} hides a number card.</p>`;
  return sheet(`Which number will ${name(turn)} cut? Hide a card.`, html`<div class="row center">${game.held[me].map((n) => number(n, { t: 'guess', card: n }))}</div>`);
}

// Nobody has the turn: who cuts next?
const NO_TURN = {
  bat(seat) {
    const { me, game, stands, name } = seat;
    if (game.active !== me) return html`<p class="center">${picksText(name, game)}</p>`;
    const yes = [...new Set(stands.filter((s, i) => game.news?.answers?.[i]).map((s) => s.owner))];
    return sheet(`Who must cut ${game.cards[0]}?`, people(seat, yes, (id) => ({ t: 'cutter', who: id })));
  },
  snip({ me, game, own }) {
    if (game.last === me) return html`<p class="center">Now it is the turn of somebody else.</p>`;
    return sheet('Who is next?', own.length > 0 && html`<div class="cta">${button({ t: 'snip' }, 'Me!')}</div>`);
  },
};

function playPanel(seat) {
  const { rule, turn, mode, mine, name } = seat;
  if (seat.waiting) return guessPanel(seat);
  if (!turn && NO_TURN[rule]) return NO_TURN[rule](seat);
  if (mode !== null) return (SPECIAL[mode] ?? toolPanel)(seat);
  if (!mine) return html`<p class="center">${name(turn)} is thinking. Do not say what you have.</p>`;
  return html`<div class="sheet center">
      ${cutPanel(seat)}</div>`;
}

const PANELS = {
  limits: limitsPanel,
  info: infoPanel,
  tokens: tokenPanel,
  swap: ({ me, game, name }) => (game.swap.to === me ? sheet(`${name(game.swap.from)} swaps a wire with you. Tap the wire you give.`) : html`<p class="center">${name(game.swap.to)} picks a wire to swap.</p>`),
  play: playPanel,
};

const mustTurnArrow = ({ me, game, rule, phase, toDo }) => rule === 'arrow' && !game.arrow && !toDo && ['info', 'play'].includes(phase) && (game.chooser ?? game.captain) === me;

// What the player can do now.
function actionPanel(seat) {
  const { game, phase, playing } = seat;
  if (phase === 'over') return overPanel(seat);
  if (!playing) return html`<p class="center">You are watching.</p>`;
  if (mustTurnArrow(seat)) return sheet('On which end do you want to start?', html`<div class="cta">${button({ t: 'arrow', side: 'left' }, leftText(game))}${button({ t: 'arrow', side: 'right' }, rightText(game))}</div>`);
  return PANELS[phase](seat);
}

function markerStat(game, kind) {
  const { sizes, count } = game.markers[kind];
  return sizes.length > 0 && html`<span class="stat marker ${kind}">${kind === 'red' ? 'Red' : 'Yellow'} <b>${sizes.join(', ')}</b>${sizes.length > count ? sizeNote(count) : ''}</span>`;
}

function tallyItem(n, cut) {
  const dots = Array.from({ length: 4 }, (_, i) => cutDot(i, cut, n));
  return html`
      <span class="${cut[n] === 4 ? 'all' : ''}" aria-label="${n}: ${cut[n] ?? 0} of 4 cut"><b>${n}</b><span class="wires">${dots}</span></span>`;
}

const tallyHtml = ({ blue, cut }) => html`<div class="tally" aria-label="Cut wires">${ONE_TO_12.slice(0, blue).map((n) => tallyItem(n, cut))}</div>`;

const noteFor = ({ rule, plan }) => (rule === 'order' ? NOTES.order[plan.need] : NOTES[rule] ?? TOKEN_NOTES[plan.token]);

function render(view, local) {
  const seat = seatOf(view, local);
  const { me, players, game, phase, playing, others } = seat;
  const over = phase === 'over';
  const action = actionPanel(seat);
  const note = noteFor(seat);
  return html`<div class="felt">
    <div class="stats">${stat('Mission', game.mission)}${icons('Lives', ':love:', game.lives, game.maxLives)}${markerStat(game, 'yellow')}${markerStat(game, 'red')}${countdown(game.left)}
      ${!over && steps(['Show one wire', 'Cut equal wires in pairs'], phase === 'play' ? 1 : 0)}</div>
    ${note && html`<p class="hint center">${note}</p>`}
    ${strip(seat)}
    ${tallyHtml(game)}
    ${phase === 'info' && html`<p class="hint center">Each number has 4 wires. Blue ones are cut.</p>`}
    ${game.gear.length > 0 && html`<div class="gear-row" aria-label="Equipment">${game.gear.map((g) => gearHtml(g, local, gearArt))}</div>`}
    ${newsLine(game.news, players, me)}
    ${over && action}
    ${others.map((id) => seatHtml(id, seat))}
    <div class="own side-bar">${!over && html`${readBox(seat) || action}${extraButtons(seat)}`}${playing && seatHtml(me, seat)}</div>
  </div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send, render,
  keyOf: (g) => json([g.phase, g.turn, g.news, g.todo, g.guess?.card, g.limits.length, g.queue.length, g.gear.filter((x) => x.used).length, g.arrow]),
}));
