import { html, json, mountScreen, nameOf, raw, stat, steps, who } from '../shared/screen.js';
import { MISSIONS, TOO_FAMOUS, isBust, newGame, other, points, total } from './rules.js';

export { act, viewFor } from './rules.js';
// The rounds can change while the game runs.
function changeRounds(game, value) {
  if (value < game.round) return false;
  game.rounds = Number(value);
  return true;
}
export const options = [{ name: 'rounds', live: changeRounds, label: 'Rounds', choices: [[6, '6 rounds'], [4, '4 rounds, short'], [3, '3 rounds, very short']] }];
export const create = ({ options: { rounds }, players }) => newGame({ players, rounds: Number(rounds ?? 6) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (game.turn?.id === id ? 'Turn' : '');

export const story = (game) => game.phase === 'reveal' && { id: `${game.round}-${game.reveal.mission}`, round: game.round, card: game.row[game.reveal.mission].card, winner: game.reveal.winner,
  sums: game.players.map((id) => [id, total(game.tries[id][game.reveal.mission])]) };
const picture = (index) => html`<img class="kp-thumb" src="${raw(missionArt(index))}" alt="" draggable="false">`;

function roundName(round) {
  return `Round ${round}`;
}

function playerSum(i, players, id, n) {
  return html`${i > 0 && ' · '}${nameOf(players, id)} ${n}`;
}

export const tell = ({ round, card, winner, sums }, players) => html`<small>${roundName(round)}</small> <b>${picture(card)} ${MISSIONS[card].name}</b>: ${winner ? nameOf(players, winner) : 'Nobody'}
  <div><small>${sums.map(([id, n], i) => playerSum(i, players, id, n))}</small></div>`;

export { extras } from './extras.js';
export const risky = ['draw', 'stop']; // moves that cannot be changed later

export const rules = `
  <p>Two agents want the same secrets. Get close to 21 at each mission, but not over it.</p>
  <ol>
    <li>On your turn you see one card. Put it openly at a mission.</li>
    <li>Then draw as many hidden cards for this mission as you like. Stop in time.</li>
    <li>You go to each mission once. Your 14 cards must last for all four.</li>
    <li>Then all cards are shown. The higher total wins the mission. On a tie, the one with more cards.</li>
  </ol>
  <p>Over 21? You get 1 <b>notoriety</b> :eye:. With 9 you lose at once. Exactly 21 lets you give one back.</p>
  <p><b>:bomb: Counterintelligence:</b> who wins this mission also gets the notoriety shown.</p>
  <p>Your cards: ½, 1 or 11 (twice), 2 to 6, 7 (three times), 8, 9, 10.</p>
  <p>At the end: points of the missions, 1 for each item and each notoriety. Documents and codes give 2, 6 or 12 points for 1, 2 or 3 of a kind.</p>`;

const missionArt = (index) => {
  const m = MISSIONS[index];
  if (m.kind === 'target') return `./kompromat/art/m-${String(index).padStart(2, '0')}.webp`;
  if (m.kind === 'item') return `./kompromat/art/item-${m.use}.webp`;
  return `./kompromat/art/${m.kind}.webp`;
};

function cardText(n) {
  if (n === 0.5) return '½';
  if (n === 1) return '1/11';
  return n;
}

const face = (n) => cardText(n);
const small = (cards, fresh) => cards.map((n, i) =>
  html`<i class="kp-card ${n === null ? 'back' : ''} ${n === 1 ? 'ace' : ''} ${fresh && i === cards.length - 1 ? 'fresh' : ''}">${n === null ? '' : face(n)}</i>`);

function worthText(m) {
  if (m.points && m.kind !== 'item') return `${m.points} pts`;
  if (m.kind === 'item') return 'Item';
  return '2 · 6 · 12';
}

const worth = (m) => worthText(m);

function missionAction(picks, down, m, tap, up, local) {
  if (picks && !down.length) return { t: 'go', mission: m };
  if (tap && up.length) return { t: 'item', card: local.item, mission: m };
  return null;
}

function sumHtml(cards) {
  if (cards.length && !cards.includes(null)) return html`<b class="${isBust(cards) ? 'bad' : ''}">${total(cards)}</b>`;
  return html`<b>&nbsp;</b>`;
}

function nextText(reveal, game) {
  if (reveal.mission + 1 < game.row.length) return 'Next mission';
  if (game.round < game.rounds) return 'Next round';
  return 'See the result';
}

function stepIndex(phase, turn) {
  if (phase === 'reveal') return 2;
  if (turn?.mission === null) return 0;
  return 1;
}

function useItem(c) {
  return html`data-send="${json({ t: 'item', card: c })}"`;
}

function chooseItem(c) {
  return html`data-set="${json({ item: c })}"`;
}

function emptyPlace() {
  return html`<u class="kp-empty"></u>`;
}

function wonItem(m) {
  return html`<span title="${m.name}">${picture(MISSIONS.indexOf(m))}</span>`;
}

function overText(players, id) {
  return ` ${nameOf(players, id)} went over 21.`;
}

function calmButton() {
  return html`<button data-send='{"t":"calm"}'>21! Give back 1 notoriety</button>`;
}

function nextButton(reveal, game) {
  return html`<button class="primary" data-send='{"t":"next"}'>${nextText(reveal, game)}</button>`;
}

function bustNote(cards) {
  return html`<b class="bad">${total(cards)}. Too much! Keep a straight face.</b>`;
}

function totalNote(cards, game, me) {
  return html`You have <b>${total(cards)}</b>. ${game.decks[me]} cards left for today.`;
}

function drawButton() {
  return html`<button class="primary" data-send='{"t":"draw"}'>Draw a card</button>`;
}

function winsText(players, game) {
  return `${nameOf(players, game.winner)} wins!`;
}

function fameText(players, game) {
  return `${nameOf(players, other(game, game.winner))} is too well known now.`;
}

function pointsText(game, self, rival) {
  return `${points(game.won[self], game.fame[self])} to ${points(game.won[rival], game.fame[rival])} points.`;
}

function itemButton(local, c, m) {
  return html`<button class="kp-item ${local.item === c ? 'chosen' : ''}" ${m.use === 'tap' ? chooseItem(c) : useItem(c)}>
        <img class="kp-item-art" src="${raw(missionArt(c))}" alt="" draggable="false"><span><b>${m.name}</b><small>${m.text}</small></span></button>`;
}

function columnHtml(seat, { card, trap }, m) {
  const { game, self, rival, mine, picks, tap, local } = seat;
  const { turn } = game;
  const mission = MISSIONS[card];
  const [up, down] = [game.tries[rival][m], game.tries[self][m]];
  const go = missionAction(picks, down, m, tap, up, local);
  const busy = turn?.mission === m;
  return html`<div class="kp-column ${game.reveal?.mission === m ? 'now' : ''} ${busy ? 'busy' : ''}">
      <div class="kp-cards top">${up.length ? small(up) : html`<u class="kp-empty"></u>`}</div>${sumHtml(up)}
      <button class="kp-mission ${go ? 'target' : ''}" ${go ? html`data-send="${json(go)}" data-set='{"item":null}'` : 'disabled'} aria-label="${mission.name}, ${worth(mission)}">
        <img class="kp-art" src="${raw(missionArt(card))}" alt="" draggable="false">
        <small>${mission.name}</small><em>${worth(mission)}</em>
        ${trap !== null && html`<u>${':bomb:'.repeat(MISSIONS[trap].marks)}</u>`}</button>
      ${sumHtml(down)}<div class="kp-cards">${down.length ? small(down, busy && mine) : emptyPlace()}</div></div>`;
}

function agentHtml({ players, game }, id) {
  const own = game.won[id].map((i) => MISSIONS[i]);
  return html`<div class="kp-agent ${game.turn?.id === id ? 'turn' : ''}">${who(players, id)}
      <span class="kp-fame" role="img" aria-label="Notoriety ${game.fame[id]} of ${TOO_FAMOUS}">:eye: ${game.fame[id]}/${TOO_FAMOUS}</span>
      <span class="kp-won">${own.map((m) => wonItem(m))}</span><b>${points(game.won[id], game.fame[id])}</b></div>`;
}

function revealPanel({ me, players, game, plays }) {
  const { winner, bust, perfect, mission: m } = game.reveal;
  const mission = MISSIONS[game.row[m].card];
  return {
    text: html`<p class="center">${picture(MISSIONS.indexOf(mission))} <b>${mission.name}</b></p>
      <p class="center">${winner ? `${nameOf(players, winner)} wins this mission.` : 'Nobody wins this mission.'}
      ${bust.map((id) => overText(players, id))}</p>`,
    buttons: html`${perfect.includes(me) && calmButton()}
      ${plays && nextButton(game.reveal, game)}`,
  };
}

function drawPanel({ me, game }) {
  const cards = game.tries[me][game.turn.mission];
  const over = isBust(cards);
  return {
    text: html`<p class="center">${over ? bustNote(cards) : totalNote(cards, game, me)}</p>
      <div class="to-21 ${over ? 'over' : ''}" role="img" aria-label="${total(cards)} of 21"><i style="width:${Math.min(100, (total(cards) / 21) * 100)}%"></i><small>21</small></div>`,
    buttons: html`<button data-send='{"t":"stop"}' class="${over ? 'primary' : ''}">Stop</button>
      ${!over && game.decks[me] > 0 && drawButton()}`,
  };
}

const turnNote = (players, { id, mission }) => html`<p class="center">${nameOf(players, id)} ${mission === null ? 'picks a mission.' : 'draws cards.'}</p>`;

// What to do now: a text and the buttons for it.
function panelFor(seat) {
  const { players, game, mine, picks, tap } = seat;
  const { turn } = game;
  if (game.phase === 'reveal') return revealPanel(seat);
  if (picks) return { text: html`<div class="kp-first"><i class="kp-card big">${face(turn.card)}</i><p>${tap ? 'Tap a mission to listen in.' : 'This is your open card. Tap a mission for it.'}</p></div>`, buttons: '' };
  if (mine) return drawPanel(seat);
  return { text: turn ? turnNote(players, turn) : '', buttons: '' };
}

function ownSheet(seat) {
  const { me, game, local, plays, mine } = seat;
  const { text, buttons } = panelFor(seat);
  const items = plays ? game.won[me].filter((c) => MISSIONS[c].kind === 'item' && !game.used.includes(c)) : [];
  return html`<div class="sheet own ${mine ? 'my-turn' : ''}">${text}<div class="cta">${buttons}</div>
      ${plays && game.peeked[0] !== undefined && html`<p class="center hint">Your next cards: ${game.peeked.map(face).join(', ')}</p>`}
      ${items.map((c) => itemButton(local, c, MISSIONS[c]))}</div>`;
}

function resultSheet({ players, game, self, rival }) {
  return html`<div class="sheet center"><p class="result ${game.winner === self ? 'good' : ''}">${game.winner ? winsText(players, game) : 'A draw!'}</p>
      <p>${game.reason === 'fame' ? fameText(players, game) : pointsText(game, self, rival)}</p></div>`;
}

const canTap = (game, me, item) => item != null && MISSIONS[item].use === 'tap' && game.won[me].includes(item);

function render({ me, players, game }, local) {
  const { phase, turn } = game;
  const plays = game.players.includes(me);
  const self = plays ? me : game.players[0];
  const rival = other(game, self);
  const mine = plays && turn?.id === me;
  const seat = { me, players, game, local, plays, self, rival, mine, picks: mine && turn.mission === null, tap: plays && canTap(game, me, local.item) };
  const over = phase === 'over';
  return html`<div class="felt">
    <div class="stats">${stat('Round', `${game.round} of ${game.rounds}`)}${!over && steps(['Pick a mission', 'Draw or stop', 'Compare'], stepIndex(phase, turn))}</div>
    ${over && resultSheet(seat)}
    ${agentHtml(seat, rival)}
    <div class="kp-table">${game.row.map((column, m) => columnHtml(seat, column, m))}</div>
    ${!over && html`<p class="hint center">Closest to 21 wins a mission. Over 21 loses it.</p>`}
    ${agentHtml(seat, self)}
    ${!over && ownSheet(seat)}
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.turn?.id}${g.turn?.mission}` });
