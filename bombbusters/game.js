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

function tokenPanel({ next, me, name, rule, sheet, game, number, after, all12 }) {
  if (next !== me) return html`<p class="center">${name(next)} picks a token.</p>`;
  if (rule === 'tokens') return sheet('Take one token. Everybody sees if you have this value.', html`<div class="row center">${game.offer.map((n) => number(n, { t: 'token', value: n }))}</div>`);
  return sheet(`Which value do you ask ${name(after)} for?`, html`<div class="row center">${[...all12, 'yellow'].map((n) => number(n, { t: 'token', value: n }))}</div>`);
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

function cutPanel(reds, rule, value, chosen, many, alone, ready) {
  if (reds && rule !== 'three') return html`<p>Only red wires are left.</p><div class="cta"><button class="primary" data-send="${json({ t: 'reds' })}">Show them</button></div>`;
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

function render({ me, players, game }, local) {
  const { phase, turn, stands, cut } = game;
  const plan = MISSIONS[game.mission - 1];
  const { rule } = plan;
  const name = (id) => nameOf(players, id);
  const playing = game.players.includes(me);
  const waiting = game.guess && !game.guess.card;
  const mine = phase === 'play' && turn === me && !waiting && !(rule === 'arrow' && !game.arrow);
  const own = stands.filter((s) => s.owner === me).flatMap((s) => s.wires).filter((w) => !w.cut);
  const mode = local.mode ?? null;
  const tool = mode?.[0] === 'g' ? Number(mode.slice(1)) : null;
  const chosen = Object.keys(local).filter((k) => /^w\d/.test(k) && local[k]).map((k) => Number(k.slice(1)));
  const { value, value2 } = local;
  // A new tool, or none: the marks on the wires go away.
  const start = (next) => json({ ...Object.fromEntries(chosen.map((id) => [`w${id}`, null])), give: null, whole: null, stand: null, mode: next, read: null });
  const alone = value !== undefined && mode === null && canSolo(game, me, value);
  const reds = playing && phase !== 'over' && onlyReds(game, me);
  const others = game.players.filter((id) => id !== me);
  const number = (n, action, extra = '') => html`<button class="number bb-choice ${extra}" data-send="${json(action)}" aria-label="${text(n)}">${n === 'yellow' ? 'Y' : n}</button>`;
  const button = (action, label, main = 'primary') => html`<button class="${main} bb-choice" data-send="${json(action)}">${label}</button>`;
  const cancel = html`<button class="quiet" data-put="${start(null)}">Cancel</button>`;
  const all12 = Array.from({ length: 12 }, (_, i) => i + 1);
  const liar = rule === 'liar' && me === game.captain;
  const toDo = playing && phase === 'info' && game.todo[me] > 0;

  // Two wires that a label can join.
  const fits = (a, b) => a && b && !a.cut && !b.cut && !a.x && !b.x && (tool === 12 ? a.kind === 'blue' && a.value === b.value : a.value !== b.value);
  const canLabel = (w, { wires }) => {
    const at = wires.indexOf(w);
    if (!chosen.length || chosen.includes(w.id)) return fits(w, wires[at - 1]) || fits(w, wires[at + 1]);
    return chosen.length === 1 && [wires[at - 1], wires[at + 1]].some((x) => x?.id === chosen[0] && fits(w, x));
  };
  // Point at a wire. The marks on other stands go away.
  const point = (w, stand) => {
    const away = chosen.filter((id) => !stand.wires.some((x) => x.id === id)).map((id) => [`w${id}`, null]);
    return { ...Object.fromEntries(away), [`w${w.id}`]: 1 };
  };

  // What does a tap on this wire do?
  const tapOn = (w, stand) => {
    const isMine = stand.owner === me;
    if (w.cut || !playing || phase === 'over') return null;
    const set = (more) => html`data-set="${json(more)}"`;
    const go = (action) => html`data-send="${json(action)}"`;
    if (phase === 'info') {
      if (!isMine || !toDo || rule === 'missing' || w.kind === 'red' || w.info || w.x || (w.kind !== 'blue' && !liar)) return null;
      return liar ? set({ show: w.id }) : go({ t: 'info', wire: w.id });
    }
    if (phase === 'swap') return isMine && game.swap.to === me && !w.x ? go({ t: 'swap', wire: w.id }) : null;
    if (phase !== 'play') return null;
    if (mode === 'three' || mode === 'four') return set({ [`w${w.id}`]: 1 });
    if (tool === 4) return isMine && w.kind === 'blue' && !w.info && !w.x ? go({ t: 'gear', id: 4, wire: w.id }) : null;
    if (tool === 1 || tool === 12) return isMine && canLabel(w, stand) ? set({ [`w${w.id}`]: 1 }) : null;
    if (tool === 2) return isMine && !w.x ? set({ give: w.id }) : null;
    if (!mine) return null;
    if (mode === 'trip') return isMine ? null : go({ t: 'trip', wire: w.id });
    if (mode === 'flip') return !isMine && value !== undefined ? go({ t: 'cut', value, wires: [w.id], flip: true }) : null;
    if (tool !== null && ![3, 5, 10].includes(tool)) return null;
    if (isMine) {
      if (!usable(game, me).some((x) => x.id === w.id) || whyNot(game, me, w.value)) return null;
      if (tool === 10 && value !== undefined && w.value !== value) return set({ value2: w.value });
      return set({ value: w.value });
    }
    if (!canPoint(game, me, stand, w)) return null;
    if (tool === 5) return set({ stand: stands.indexOf(stand), whole: w.id });
    return set(point(w, stand));
  };

  const wire = (w, stand) => {
    const isMine = stand.owner === me;
    const known = w.value ?? w.known;
    const kind = w.kind ?? kindOfWire(known);
    const classes = ['wire', kind];
    if (w.cut) classes.push('cut');
    if (w.x) classes.push('unsorted');
    if (w.known !== undefined) classes.push('peek');
    const shown = shownValue(known, w); // like 4.1 or 7.5
    const tap = tapOn(w, stand);
    if (isMine && !w.cut && (w.value === value || w.value === value2) && w.value !== undefined && mode !== 'three') classes.push('picked');
    if (chosen.includes(w.id) || local.give === w.id || local.show === w.id || (tool === 5 && local.stand === stands.indexOf(stand) && !w.cut && !w.x && !isMine)) classes.push('picked');
    if (game.news?.wires?.includes(w.id)) classes.push('fresh');
    const label = wireLabel(w, isMine);
    const at = stand.wires.indexOf(w);
    const mark = stand.labels.find((l) => l.ids.includes(w.id) && l.ids.includes(stand.wires[at + 1]?.id));
    return html`<button class="${classes.join(' ')}" ${!w.cut && !isMine && wireNote(w)} ${tap ?? 'disabled'} aria-label="${label}"><span>${shown}</span>${
      w.info && !w.cut && infoTag(w)}${mark && markTag(mark)}</button>`;
  };

  const standOf = (stand) => {
    const answer = game.news?.type === 'radar' ? game.news.answers[stands.indexOf(stand)] : undefined;
    return html`<div class="stand">${stand.wires.map((w) => wire(w, stand))}${(answer === true || answer === false) && answerTag(answer)}
      ${stand.none.length > 0 && noneTag(stand)}</div>`;
  };
  const seat = (id) => html`<div class="seat ${turn === id && phase === 'play' ? 'turn' : ''}">
    <header>${id === me ? 'Your wires' : who(players, id)}${id === game.captain && ['rookie', 'careless', 'liar', 'flip', 'prank'].includes(rule) && html`<small class="job">Captain</small>`}
      ${game.limit[id] && html`<small class="job">${id === me && rule === 'secret' && game.weak !== me ? 'You are not the weak link.' : LIMIT_TEXT[game.limit[id]]}</small>`}
      <small>${game.detector.includes(id) && phase === 'play' ? 'Detector ready' : ''}</small></header>
    ${phase !== 'over' && html`<p class="low-high" aria-hidden="true"><span>low</span><i></i><span>high</span></p>`}
    ${stands.filter((s) => s.owner === id).map(standOf)}</div>`;

  // Equipment on the table.
  const gearArt = (id) => `./bombbusters/art/gear-${String(id).padStart(2, '0')}.webp`;
  const usableNow = (g) => g.open && !g.used && playing && phase === 'play' && mayUseGear(game, me, g.id) && (!OWN_TURN.includes(g.id) || mine) && !(g.id === 6 && game.lives >= game.maxLives);
  const gearRow = game.gear.length > 0 && html`<div class="gear-row" aria-label="Equipment">${game.gear.map((g) => gearHtml(g, local, gearArt))}</div>`;
  const reading = game.gear.find((g) => g.id && g.id === local.read && !g.hidden);
  const direct = [6, 9, 13];
  const readBox = reading && mode === null && html`<div class="sheet center"><img class="gear-big" src="${raw(gearArt(reading.id))}" alt="" draggable="false"><p><b>${TOOLS[reading.id][0]}</b></p><p>${TOOLS[reading.id][1]}</p>
    <p class="hint">${gearHint(reading, game)}</p>
    <div class="cta">${usableNow(reading) && (direct.includes(reading.id) ? button({ t: 'gear', id: reading.id }, 'Use it') : html`<button class="primary" data-put="${start(gearKey(reading))}">Use it</button>`)}
      <button class="quiet" data-set="${json({ read: reading.id })}">Close</button></div></div>`;

  // The cards of the mission.
  const card = (n, extra = '') => html`<b class="number-card ${extra}">${n}</b>`;
  const strip = () => {
    if (rule === 'order' && game.cards.length) return html`<div class="row center">${game.cards.map((n, i) => missionCard(i, card, n))}</div>`;
    if (rule === 'arrow' && game.cards.length) return html`<div class="row center">${game.arrow === 'left' && leftArrow()}${game.cards.map((n) => card(n))}${game.arrow === 'right' && rightArrow()}</div>`;
    if (rule === 'deadly') return html`<div class="row center">${card(game.cards[0], 'danger')}</div>`;
    if (['boxes', 'four', 'noble', 'bat', 'cards'].includes(rule) && game.cards.length) return html`<div class="row center">${game.cards.map((n) => card(n))}${rule === 'four' && !game.done && boxesNote(game)}${rule === 'noble' && !game.done && deckNote(game)}</div>`;
    if (['prank', 'joker'].includes(rule)) return html`<p class="news center">${LIMIT_TEXT[game.limits[0]] ?? 'No limit any more.'}</p>`;
    if (rule === 'secret' && game.shown) return html`<p class="news center">${weakText(name, game)}</p>`;
    if (rule === 'secret' && playing) return html`<p class="news center">${game.weak === me ? 'You are the weak link. Follow your limit and tell nobody.' : 'Somebody else is the weak link.'}</p>`;
    if (rule === 'guess' && playing && phase !== 'over') return html`<p class="hint center">Your number cards: ${game.held[me].map((n) => card(n))}</p>`;
    return html``;
  };

  const people = (list, action, extra = 'primary') => html`<div class="cta">${list.map((id) => button(action(id), id === me ? 'Me' : name(id), extra))}</div>`;
  const sheet = (title, body = '') => html`<div class="sheet center"><p><b>${title}</b></p>${body}</div>`;
  const alive = (id) => stands.some((s) => s.owner === id && s.wires.some((w) => !w.cut));

  // A tool or a special action is chosen.
  const special = () => {
    if (mode === 'three' || mode === 'four') {
      const count = mode === 'three' ? 3 : 4;
      return sheet(mode === 'three' ? 'Tap all three red wires.' : `Tap all four ${game.cards[0]}. Your own count, too.`,
        html`<div class="cta">${chosen.length === count && button({ t: mode, wires: chosen }, 'Cut them all')}${cancel}</div>`);
    }
    if (mode === 'trip') return sheet('Tap a wire that you think is yellow.', html`<div class="cta">${cancel}</div>`);
    if (mode === 'flip') {
      const same = usable(game, me).filter((w) => w.value === value).length;
      const total = value === 'yellow' ? game.markers.yellow.count : 4;
      return sheet(value === undefined ? 'Which value does your turned wire have?' : 'Tap a wire with the same value.',
        html`<div class="row center">${[...all12, 'yellow'].map((n) => valueButton(n, value))}</div>
          <div class="cta">${value !== undefined && same + 1 === total - (cut[value] ?? 0) && button({ t: 'solo', value, flip: true }, 'Cut alone')}${cancel}</div>`);
    }
    if (mode === 'accuse') {
      return sheet(local.who ? 'Which limit?' : 'Who is the weak link?', html`<div class="cta">${local.who
        ? FIRST_LIMITS.map((c) => button({ t: 'accuse', who: local.who, card: c }, LIMIT_TEXT[c], ''))
        : others.map((id) => playerButton(id, name))}${cancel}</div>`);
    }
    const [title, effect] = TOOLS[tool];
    let body = '';
    if (tool === 1 || tool === 12) body = chosen.length === 2 && button({ t: 'gear', id: tool, wires: chosen }, 'Put the label');
    if (tool === 2 && local.give) body = people(others.filter(alive), (to) => ({ t: 'gear', id: 2, wire: local.give, to }));
    if (tool === 7) {
      const used = game.players.filter((id) => !game.detector.includes(id));
      const who_ = used.filter((id) => local[`p${game.players.indexOf(id)}`]);
      body = html`${used.map((id) => seatButton(who_, id, game, name))}${who_.length > 0 && who_.length < 3 && button({ t: 'gear', id: 7, who: who_ }, 'Use it')}`;
    }
    if (tool === 8) body = all12.map((n) => number(n, { t: 'gear', id: 8, value: n }));
    if (tool === 11) body = people(others.filter(alive), (to) => ({ t: 'gear', id: 11, to }));
    if (tool === 3 && value !== undefined && chosen.length > 0 && chosen.length < 4) body = button({ t: 'cut', value, wires: chosen, gear: 3 }, `Cut ${text(value)}`);
    if (tool === 5 && value !== undefined && local.whole) body = button({ t: 'cut', value, wires: [local.whole], gear: 5 }, `Cut ${text(value)}`);
    if (tool === 10 && value2 !== undefined && chosen.length === 1) body = button({ t: 'cut', value, value2, wires: chosen, ray: true }, 'Cut');
    return sheet(title, html`<p class="hint">${effect}</p><div class="cta">${body}${cancel}</div>`);
  };

  const extras = () => {
    const list = [];
    if (mine && rule === 'three' && !game.done) list.push(html`<button data-put="${start('three')}\">Cut the red wires</button>`);
    if (mine && ['four', 'noble'].includes(rule) && !game.done) list.push(html`<button data-put="${start('four')}\">${cutAllText(game)}</button>`);
    if (mine && rule === 'trip') list.push(html`<button data-put="${start('trip')}\">Point at a yellow wire</button>`);
    if (mine && rule === 'flip' && me === game.captain && own.some((w) => w.flip)) list.push(html`<button data-put="${start('flip')}\">Cut the turned wire</button>`);
    if (mine && rule === 'secret' && !game.done && !game.changed) list.push(html`<button data-put="${start('accuse')}\">Name the weak link</button>`);
    if (phase === 'play' && rule === 'prank' && me === game.captain && !game.changed && !game.stable && game.limits.length > 0) list.push(html`<button data-send='{"t":"change"}'>Take a new limit</button>`);
    if (phase === 'play' && rule === 'whisper' && playing) list.push(html`<button class="quiet" data-send='{"t":"said"}'>Somebody said a number</button>`);
    if (mine && passCost(game, me) !== null) list.push(html`<button class="bb-choice" data-send='{"t":"skip"}'>Pass</button>`);
    return list.length > 0 && html`<div class="cta">${list}</div>`;
  };

  let action = '';
  if (phase === 'over') {
    action = html`<p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'The bomb is safe. Well done!' : 'Boom! The bomb went off.'}</p>${!game.won && lostReason(game)}`;
  } else if (!playing) action = html`<p class="center">You are watching.</p>`;
  else if (phase === 'limits') {
    const next = game.players.find((id) => !game.limit[id]);
    action = next === me ? sheet('Pick your limit for this mission.', html`<div class="cta">${game.limits.map((c) => button({ t: 'limit', card: c }, LIMIT_TEXT[c], ''))}</div>`)
      : html`<p class="center">${name(next)} picks a limit.</p>`;
  } else if (rule === 'arrow' && !game.arrow && ['info', 'play'].includes(phase) && (game.chooser ?? game.captain) === me && !toDo) {
    action = sheet('On which end do you want to start?', html`<div class="cta">${button({ t: 'arrow', side: 'left' }, leftText(game))}${button({ t: 'arrow', side: 'right' }, rightText(game))}</div>`);
  } else if (phase === 'info') {
    if (!toDo) action = sheet('Waiting for the others to show a wire.');
    else if (rule === 'missing') {
      const none = new Set(stands.filter((s) => s.owner === me).flatMap((s) => s.none));
      action = sheet('Show a value that you do not have.', html`<div class="row center">${[...all12, 'yellow'].filter((n) => !none.has(n) && !own.some((w) => w.value === n)).map((n) => number(n, { t: 'none', value: n }))}</div>`);
    } else if (liar) {
      action = sheet(local.show ? 'Say a wrong number for this wire.' : 'You lie in this mission. Tap one of your wires.', local.show && html`<div class="row center">${
        all12.filter((n) => own.find((w) => w.id === local.show)?.value !== n).map((n) => number(n, { t: 'info', wire: local.show, value: n }))}</div>`);
    } else action = sheet('Tap one of your blue wires to show its value.');
  } else if (phase === 'tokens') {
    const [next] = game.queue;
    const after = game.players[(game.players.indexOf(me) + 1) % game.players.length];
    action = tokenPanel({ next, me, name, rule, sheet, game, number, after, all12 });
  } else if (phase === 'swap') {
    action = game.swap.to === me ? sheet(`${name(game.swap.from)} swaps a wire with you. Tap the wire you give.`) : html`<p class="center">${name(game.swap.to)} picks a wire to swap.</p>`;
  } else if (waiting && game.guess.by === me) {
    action = sheet(`Which number will ${name(turn)} cut? Hide a card.`, html`<div class="row center">${game.held[me].map((n) => number(n, { t: 'guess', card: n }))}</div>`);
  } else if (waiting) action = html`<p class="center">${name(game.guess.by)} hides a number card.</p>`;
  else if (rule === 'bat' && !turn) {
    const yes = [...new Set(stands.filter((s, i) => game.news?.answers?.[i]).map((s) => s.owner))];
    action = game.active === me ? sheet(`Who must cut ${game.cards[0]}?`, people(yes, (id) => ({ t: 'cutter', who: id }))) : html`<p class="center">${picksText(name, game)}</p>`;
  } else if (rule === 'snip' && !turn) {
    action = game.last === me ? html`<p class="center">Now it is the turn of somebody else.</p>` : sheet('Who is next?', own.length > 0 && html`<div class="cta">${button({ t: 'snip' }, 'Me!')}</div>`);
  } else if (mode !== null) action = special();
  else if (mine) {
    const ready = value !== undefined && chosen.length > 0;
    const many = chosen.length > 2 || (chosen.length === 2 && !mayDetect(game, me));
    action = html`<div class="sheet center">
      ${cutPanel(reds, rule, value, chosen, many, alone, ready)}</div>`;
  } else action = html`<p class="center">${name(turn)} is thinking. Do not say what you have.</p>`;

  const marker = (kind) => {
    const { sizes, count } = game.markers[kind];
    return sizes.length > 0 && html`<span class="stat marker ${kind}">${kind === 'red' ? 'Red' : 'Yellow'} <b>${sizes.join(', ')}</b>${sizes.length > count ? sizeNote(count) : ''}</span>`;
  };
  const note = rule === 'order' ? NOTES.order[plan.need] : NOTES[rule] ?? TOKEN_NOTES[plan.token];
  return html`<div class="felt">
    <div class="stats">${stat('Mission', game.mission)}${icons('Lives', ':love:', game.lives, game.maxLives)}${marker('yellow')}${marker('red')}${countdown(game.left)}
      ${phase !== 'over' && steps(['Show one wire', 'Cut equal wires in pairs'], phase === 'play' ? 1 : 0)}</div>
    ${note && html`<p class="hint center">${note}</p>`}
    ${phase !== 'over' && strip()}
    <div class="tally" aria-label="Cut wires">${Array.from({ length: game.blue }, (_, i) => i + 1).map((n) => html`
      <span class="${cut[n] === 4 ? 'all' : ''}" aria-label="${n}: ${cut[n] ?? 0} of 4 cut"><b>${n}</b><span class="wires">${Array.from({ length: 4 }, (_, i) => cutDot(i, cut, n))}</span></span>`)}</div>
    ${phase === 'info' && html`<p class="hint center">Each number has 4 wires. Blue ones are cut.</p>`}
    ${gearRow}
    ${newsLine(game.news, players, me)}
    ${phase === 'over' && action}
    ${others.map(seat)}
    <div class="own side-bar">${phase !== 'over' && html`${readBox || action}${extras()}`}${playing && seat(me)}</div>
  </div>`;
}

export const mount = (root, { send }) => withClock(root, send, mountScreen(root, {
  send, render,
  keyOf: (g) => json([g.phase, g.turn, g.news, g.todo, g.guess?.card, g.limits.length, g.queue.length, g.gear.filter((x) => x.used).length, g.arrow]),
}));
