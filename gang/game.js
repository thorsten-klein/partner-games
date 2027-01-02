import { html, icons, json, mountScreen, nameOf, steps, who } from '../shared/screen.js';
import { SECRET, newGame } from './rules.js';

export { act, viewFor } from './rules.js';
// The limit can change while the game runs.
function changeAlarms(game, value) {
  if (value <= game.alarms) return false;
  game.maxAlarms = Number(value);
  return true;
}
export const options = [
  { name: 'alarms', live: changeAlarms, label: 'Alarms until you lose', choices: [[3, '3'], [5, '5, relaxed'], [2, '2, hard']] },
  { name: 'challenges', label: 'Challenges', choices: [[0, 'None'], [1, 'After each open vault']] }];
export const create = ({ options: { alarms, challenges }, players }) => newGame({ players, challenges: Number(challenges ?? 0) === 1, maxAlarms: Number(alarms ?? 3) });
export const isOver = (game) => game.phase === 'over';
export const decided = (game, id) => (game.phase === 'chips' && game.players.includes(id) ? game.ready.includes(id) : null);
export const plays = (game, id) => game.players.includes(id);

export const notes = (game) => (game.phase === 'chips' ? 'text' : null);
export const story = (game) => game.phase !== 'chips' && { id: game.heist, success: game.result.success, order: game.result.order.map(({ player, chip, name, ok }) => ({ player, chip, name, ok })) };

const SECRET_NAME = 'Secret hand';
const nameFor = (players, id) => (id === SECRET ? SECRET_NAME : nameOf(players, id));

function orderRow(e, players) {
  return html`<div class="${e.ok ? '' : 'bad'}">${e.chip}. ${nameFor(players, e.player)}: ${e.name}</div>`;
}

export const tell = ({ id, success, order }, players) => html`<b class="${success ? 'good' : 'bad'}">${success ? 'The vault is open!' : 'Alarm! The order was wrong.'}</b>
  ${order.map((e) => orderRow(e, players))}`;
const HANDS = [['Straight flush', '5 in a row, one sign'], ['Four of a kind', '4 equal'], ['Full house', '3 equal and 2 equal'], ['Flush', '5 of one sign'],
  ['Straight', '5 in a row'], ['Three of a kind', '3 equal'], ['Two pairs', '2 and 2 equal'], ['Pair', '2 equal'], ['High card', 'nothing of this']];

export { extras } from './extras.js';
export const risky = ['ready']; // moves that cannot be changed later

export const rules = `
  <p>You are one team. Together you must know who has the best poker hand.</p>
  <ol>
    <li>Everyone gets two secret cards. Five shared cards come to the table over four rounds: none, three, four, five.</li>
    <li>In each round everyone takes a chip. Chip 1 says: I have the weakest hand. The highest chip says: I have the best.</li>
    <li>You can take a chip from the middle or from another player. Do not talk about your cards.</li>
    <li>When all have a chip and are happy, press “Done”.</li>
  </ol>
  <p>After round four all show their cards, from chip 1 upwards. Each hand must be at least as good as the one before. Then the vault opens. If not, the alarm goes off. Three vaults win. Too many alarms lose.</p>
  <p><b>Hands, from weak to strong:</b> high card, pair, two pairs, three of a kind, straight, flush, full house, four of a kind, straight flush.</p>
  <p><b>Challenges:</b> after each open vault the next one is harder. The table shows how.</p>
  <p><b>With two players</b> there is also a secret hand. You see only one of its two cards. It needs a chip, too. Both of you can give it a chip, or swap it. At the end it must have the right place.</p>`;

const SIGNS = { spade: ':spade:', heart: ':heart:', club: ':clubs:', diamond: ':diamond:' };
const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const face = ({ suit, rank }, size = '') => html`<span class="card ${suit} ${size}" role="img" aria-label="${suit} ${RANKS[rank] ?? rank}">${RANKS[rank] ?? rank}<small>${SIGNS[suit]}</small></span>`;
const CHALLENGE = {
  late: 'Challenge: the first round is left out.', secret: 'Challenge: the chips of earlier rounds are hidden.',
  hold: 'Challenge: you cannot take chips from others.', short: 'Challenge: the last card opens only at the end.',
};
const chipOf = (n, round, extra = '') => html`<span class="chip-face round-${round} ${extra}">${n}</span>`;

function chipLabel(owner, me, n, name) {
  if (owner === me) return `Give back chip ${n}`;
  if (owner) return `Take chip ${n} from ${name(owner)}`;
  return `Take chip ${n}`;
}

function readyText(game, me, everyone) {
  if (game.ready.includes(me)) return 'Wait for the others…';
  if (everyone) return 'Done';
  if (game.chips[me]) return 'Not all have a chip';
  return 'Take a chip';
}

function finalText(game) {
  if (game.vaults === 3) return 'Three vaults. You win!';
  if (game.alarms === game.maxAlarms) return 'Too many alarms. You are caught.';
  return null;
}

function resultText(phase, final, success) {
  if (phase === 'over' && final) return final;
  if (success) return 'The vault is open!';
  return 'Alarm! The order was wrong.';
}

function noChip() {
  return html`<span class="chip-face none"></span>`;
}

function ownSeat(history, me, game, chipButton, everyone) {
  return html`<div class="seat mine own">
      <header>You${history(me)}<small>${game.mine}</small></header>
      <div class="gang-me"><div class="row">${game.hands[me].map((card) => face(card))}</div>
        ${game.chips[me] ? chipButton(game.chips[me], me) : html`<span class="chip-face none"></span>`}</div>
      <div class="cta"><button class="primary" data-send="${json({ t: 'ready' })}" ${everyone && !game.ready.includes(me) ? '' : 'disabled'}>
        ${readyText(game, me, everyone)}</button></div>
      <details class="poker" data-fold="poker"><summary>Poker hands, best first</summary><ol>${HANDS.map(([name, text]) => html`<li class="${name === game.mine ? 'now' : ''}"><b>${name}</b> ${text}</li>`)}</ol></details>
    </div>`;
}

// The secret hand of two players: tap a number, and it gets this chip.
function secretSeat(game, inGame, chips) {
  const [open] = game.hands[SECRET];
  const has = game.chips[SECRET];
  const give = (n) => html`<button class="chip-button ${has === n ? 'has' : ''}" ${inGame ? '' : 'disabled'} aria-pressed="${has === n}" data-send="${json({ t: 'take', chip: n, secret: true })}"
    aria-label="${has === n ? takeBackText(n) : giveText(n)}">${chipOf(n, game.round)}</button>`;
  return html`<div class="seat secret-hand" data-note="s${SECRET}"><header><b>${SECRET_NAME}</b>${pastChips(game, SECRET)}</header>
      <div class="row">${face(open, 'small')}<span class="card back small"></span><span class="give">${chips.map(give)}</span></div>
      <p class="hint">${has ? 'You both can change its chip.' : 'Tap a chip for this hand.'}</p></div>`;
}
const giveText = (n) => `Give chip ${n} to the secret hand`;
const takeBackText = (n) => `Take chip ${n} back from the secret hand`;
const pastChips = (game, id) => html`<span class="past">${game.history.map((chips, r) => chips[id] && chipOf(chips[id], r, 'tiny'))}</span>`;

function otherSeat(players, game, id, chipButton) {
  return html`<div class="seat" data-note="s${id}">
      <header>${who(players, id)}${game.ready.includes(id) && html`<small class="good">Done</small>`}</header>
      <div class="row">${game.chips[id] ? chipButton(game.chips[id], id) : noChip()}${pastChips(game, id)}</div></div>`;
}

function nextButton(final) {
  return html`<div class="cta"><button class="primary" data-send="${json({ t: 'next' })}">${final ? 'See the result' : 'Next vault'}</button></div>`;
}

function render({ me, players, game }) {
  const { phase, round } = game;
  const inGame = game.players.includes(me);
  const all = game.seats.map((_, i) => i + 1);
  const owned = Object.values(game.chips);
  const name = (id) => nameFor(players, id);
  const everyone = game.seats.every((id) => game.chips[id]);
  const history = (id) => pastChips(game, id);
  const chipButton = (n, owner) => html`<button class="chip-button" ${inGame ? '' : 'disabled'} data-send="${json({ t: 'take', chip: n })}"
    aria-label="${chipLabel(owner, me, n, name)}">${chipOf(n, round)}</button>`;

  let bottom = '';
  if (phase === 'chips') {
    bottom = html`<div class="seat">
      <div class="gang-table"><p class="hint">${['Round 1: only your own cards', 'Round 2', 'Round 3', 'Last round'][round]}</p>
        <div class="row center">${Array.from({ length: 5 }, (_, i) => (game.table[i] ? face(game.table[i]) : html`<span class="card back"></span>`))}</div></div>
      <div class="row center pool">${all.filter((n) => !owned.includes(n)).map((n) => chipButton(n, null))}
        ${everyone && html`<p>All chips are taken. You can still swap.</p>`}</div>
      <p class="chip-key"><span>1 = weakest hand</span><i></i><span>${`${all.length} = strongest hand`}</span></p>
    </div>
    <div class="gang-seats">${game.seats.filter((id) => id !== me).map((id) => (id === SECRET ? secretSeat(game, inGame, all) : otherSeat(players, game, id, chipButton)))}</div>
    ${inGame && ownSeat(history, me, game, chipButton, everyone)}`;
  } else {
    const { success, order } = game.result;
    const final = finalText(game);
    bottom = html`<div class="seat center"><p class="result ${success ? 'good' : 'bad'}">${resultText(phase, final, success)}</p>
      <div class="row center">${game.table.map((card) => face(card, 'small'))}</div></div>
    <ol class="showdown">${order.map((entry) => html`<li class="seat ${entry.ok ? '' : 'wrong'}">
      ${chipOf(entry.chip, 3)}<div class="grow">${entry.player === SECRET ? html`<b>${SECRET_NAME}</b>` : who(players, entry.player)}<small>${entry.name}${entry.ok ? '' : ' · weaker than the hand before'}</small></div>
      <div class="row">${game.hands[entry.player].map((card) => face(card, 'small'))}</div></li>`)}</ol>
    ${phase === 'reveal' && inGame && nextButton(final)}`;
  }
  return html`<div class="felt">
    <div class="stats">${icons('Vaults', ':vault:', game.vaults, 3)}${icons('Alarms', ':siren:', game.alarms, game.maxAlarms)}
      ${phase !== 'over' && steps(['Own cards', '3 cards', '4th card', '5th card', 'Show'], phase === 'chips' ? round : 4)}</div>
    ${phase === 'chips' && game.challenge && html`<p class="news center">${CHALLENGE[game.challenge]}</p>`}
    ${bottom}</div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.heist}${g.round}` });
