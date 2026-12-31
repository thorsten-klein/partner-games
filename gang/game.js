import { dots, html, json, mountScreen, nameOf, who } from '../shared/screen.js';
import { act, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'alarms', label: 'Alarms until you lose', choices: [[3, '3'], [5, '5, relaxed'], [2, '2, hard']] },
  { name: 'challenges', label: 'Challenges', choices: [[0, 'None'], [1, 'After each open vault']] }];
export const create = ({ options: { alarms, challenges }, players }) => newGame({ players, challenges: Number(challenges ?? 0) === 1, maxAlarms: Number(alarms ?? 3) });
export const isOver = (game) => game.phase === 'over';
export const decided = (game, id) => (game.phase === 'chips' && game.players.includes(id) ? game.ready.includes(id) : null);
export const plays = (game, id) => game.players.includes(id);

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
  <p><b>Challenges:</b> after each open vault the next one is harder. The table shows how.</p>`;

const SIGNS = { spade: ':spade:', heart: ':heart:', club: ':clubs:', diamond: ':diamond:' };
const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const face = ({ suit, rank }, size = '') => html`<span class="card ${suit} ${size}" role="img" aria-label="${suit} ${RANKS[rank] ?? rank}">${RANKS[rank] ?? rank}<small>${SIGNS[suit]}</small></span>`;
const CHALLENGE = {
  late: 'Challenge: the first round is left out.', secret: 'Challenge: the chips of earlier rounds are hidden.',
  hold: 'Challenge: you cannot take chips from others.', short: 'Challenge: the last card opens only at the end.',
};
const chipOf = (n, round, extra = '') => html`<span class="chip-face round-${round} ${extra}">${n}</span>`;

function render({ me, players, game }) {
  const { phase, round } = game;
  const inGame = game.players.includes(me);
  const all = game.players.map((_, i) => i + 1);
  const owned = Object.values(game.chips);
  const name = (id) => nameOf(players, id);
  const everyone = game.players.every((id) => game.chips[id]);
  const history = (id) => html`<span class="past">${game.history.map((chips, r) => chips[id] && chipOf(chips[id], r, 'tiny'))}</span>`;
  const chipButton = (n, owner) => html`<button class="chip-button" ${inGame ? '' : 'disabled'} data-send="${json({ t: 'take', chip: n })}"
    aria-label="${owner === me ? `Give back chip ${n}` : owner ? `Take chip ${n} from ${name(owner)}` : `Take chip ${n}`}">${chipOf(n, round)}</button>`;

  let bottom = '';
  if (phase === 'chips') {
    bottom = html`<div class="seat">
      <div class="gang-table"><p class="hint">${['Round 1: only your own cards', 'Round 2', 'Round 3', 'Last round'][round]}</p>
        <div class="row center">${Array.from({ length: 5 }, (_, i) => (game.table[i] ? face(game.table[i]) : html`<span class="card back"></span>`))}</div></div>
      <div class="row center pool">${all.filter((n) => !owned.includes(n)).map((n) => chipButton(n, null))}
        ${everyone && html`<p>All chips are taken. You can still swap.</p>`}</div>
    </div>
    <div class="gang-seats">${game.players.filter((id) => id !== me).map((id) => html`<div class="seat">
      <header>${who(players, id)}${game.ready.includes(id) && html`<small class="good">Done</small>`}</header>
      <div class="row">${game.chips[id] ? chipButton(game.chips[id], id) : html`<span class="chip-face none"></span>`}${history(id)}</div></div>`)}</div>
    ${inGame && html`<div class="seat mine own">
      <header>You${history(me)}<small>${game.mine}</small></header>
      <div class="gang-me"><div class="row">${game.hands[me].map((card) => face(card))}</div>
        ${game.chips[me] ? chipButton(game.chips[me], me) : html`<span class="chip-face none"></span>`}</div>
      <div class="cta"><button class="primary" data-send="${json({ t: 'ready' })}" ${everyone && !game.ready.includes(me) ? '' : 'disabled'}>
        ${game.ready.includes(me) ? 'Wait for the others…' : everyone ? 'Done' : game.chips[me] ? 'Not all have a chip' : 'Take a chip'}</button></div>
    </div>`}`;
  } else {
    const { success, order } = game.result;
    const final = game.vaults === 3 ? 'Three vaults. You win!' : game.alarms === game.maxAlarms ? 'Too many alarms. You are caught.' : null;
    bottom = html`<div class="seat center"><p class="result ${success ? 'good' : 'bad'}">${phase === 'over' && final ? final : success ? 'The vault is open!' : 'Alarm! The order was wrong.'}</p>
      <div class="row center">${game.table.map((card) => face(card, 'small'))}</div></div>
    <ol class="showdown">${order.map((entry) => html`<li class="seat ${entry.ok ? '' : 'wrong'}">
      ${chipOf(entry.chip, 3)}<div class="grow">${who(players, entry.player)}<small>${entry.name}${entry.ok ? '' : ' · weaker than the hand before'}</small></div>
      <div class="row">${game.hands[entry.player].map((card) => face(card, 'small'))}</div></li>`)}</ol>
    ${phase === 'reveal' && inGame && html`<div class="cta"><button class="primary" data-send="${json({ t: 'next' })}">${final ? 'See the result' : 'Next vault'}</button></div>`}`;
  }
  return html`<div class="felt">
    <div class="stats">${dots('Vaults', game.vaults, 3, 'var(--mint)')}${dots('Alarms', game.alarms, game.maxAlarms, '#e5484d')}</div>
    ${phase === 'chips' && game.challenge && html`<p class="news center">${CHALLENGE[game.challenge]}</p>`}
    ${bottom}</div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.heist}${g.round}` });
