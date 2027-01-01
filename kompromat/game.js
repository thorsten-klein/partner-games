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
export const tell = ({ round, card, winner, sums }, players) => html`<small>${`Round ${round}`}</small> <b>${picture(card)} ${MISSIONS[card].name}</b>: ${winner ? nameOf(players, winner) : 'Nobody'}
  <div><small>${sums.map(([id, n], i) => html`${i > 0 && ' · '}${nameOf(players, id)} ${n}`)}</small></div>`;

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
const face = (n) => (n === 0.5 ? '½' : n === 1 ? '1/11' : n);
const small = (cards, fresh) => cards.map((n, i) =>
  html`<i class="kp-card ${n === null ? 'back' : ''} ${n === 1 ? 'ace' : ''} ${fresh && i === cards.length - 1 ? 'fresh' : ''}">${n === null ? '' : face(n)}</i>`);
const worth = (m) => (m.points && m.kind !== 'item' ? `${m.points} pts` : m.kind === 'item' ? 'Item' : '2 · 6 · 12');

function render({ me, players, game }, local) {
  const { phase, turn, reveal } = game;
  const plays = game.players.includes(me);
  const self = plays ? me : game.players[0];
  const rival = other(game, self);
  const mine = plays && turn?.id === me;
  const picks = mine && turn.mission === null;
  const tap = plays && local.item != null && MISSIONS[local.item].use === 'tap' && game.won[me].includes(local.item);

  const column = ({ card, trap }, m) => {
    const mission = MISSIONS[card];
    const [up, down] = [game.tries[rival][m], game.tries[self][m]];
    const now = reveal?.mission === m;
    const go = picks && !down.length ? { t: 'go', mission: m } : tap && up.length ? { t: 'item', card: local.item, mission: m } : null;
    const sum = (cards) => (cards.length && !cards.includes(null) ? html`<b class="${isBust(cards) ? 'bad' : ''}">${total(cards)}</b>` : html`<b>&nbsp;</b>`);
    return html`<div class="kp-column ${now ? 'now' : ''} ${turn?.mission === m ? 'busy' : ''}">
      <div class="kp-cards top">${up.length ? small(up) : html`<u class="kp-empty"></u>`}</div>${sum(up)}
      <button class="kp-mission ${go ? 'target' : ''}" ${go ? html`data-send="${json(go)}" data-set='{"item":null}'` : 'disabled'} aria-label="${mission.name}, ${worth(mission)}">
        <img class="kp-art" src="${raw(missionArt(card))}" alt="" draggable="false">
        <small>${mission.name}</small><em>${worth(mission)}</em>
        ${trap !== null && html`<u>${':bomb:'.repeat(MISSIONS[trap].marks)}</u>`}</button>
      ${sum(down)}<div class="kp-cards">${down.length ? small(down, turn?.mission === m && mine) : html`<u class="kp-empty"></u>`}</div></div>`;
  };

  const agent = (id) => {
    const own = game.won[id].map((i) => MISSIONS[i]);
    return html`<div class="kp-agent ${turn?.id === id ? 'turn' : ''}">${who(players, id)}
      <span class="kp-fame" role="img" aria-label="Notoriety ${game.fame[id]} of ${TOO_FAMOUS}">:eye: ${game.fame[id]}/${TOO_FAMOUS}</span>
      <span class="kp-won">${own.map((m) => html`<span title="${m.name}">${picture(MISSIONS.indexOf(m))}</span>`)}</span><b>${points(game.won[id], game.fame[id])}</b></div>`;
  };

  let text = '';
  let buttons = '';
  if (phase === 'reveal') {
    const { winner, bust, perfect } = reveal;
    const mission = MISSIONS[game.row[reveal.mission].card];
    text = html`<p class="center">${picture(MISSIONS.indexOf(mission))} <b>${mission.name}</b></p>
      <p class="center">${winner ? `${nameOf(players, winner)} wins this mission.` : 'Nobody wins this mission.'}
      ${bust.map((id) => ` ${nameOf(players, id)} went over 21.`)}</p>`;
    buttons = html`${perfect.includes(me) && html`<button data-send='{"t":"calm"}'>21! Give back 1 notoriety</button>`}
      ${plays && html`<button class="primary" data-send='{"t":"next"}'>${reveal.mission + 1 < game.row.length ? 'Next mission' : game.round < game.rounds ? 'Next round' : 'See the result'}</button>`}`;
  } else if (picks) {
    text = html`<div class="kp-first"><i class="kp-card big">${face(turn.card)}</i><p>${tap ? 'Tap a mission to listen in.' : 'This is your open card. Tap a mission for it.'}</p></div>`;
  } else if (mine) {
    const cards = game.tries[me][turn.mission];
    const over = isBust(cards);
    text = html`<p class="center">${over ? html`<b class="bad">${total(cards)}. Too much! Keep a straight face.</b>` : html`You have <b>${total(cards)}</b>. ${game.decks[me]} cards left for today.`}</p>
      <div class="to-21 ${over ? 'over' : ''}" role="img" aria-label="${total(cards)} of 21"><i style="width:${Math.min(100, (total(cards) / 21) * 100)}%"></i><small>21</small></div>`;
    buttons = html`<button data-send='{"t":"stop"}' class="${over ? 'primary' : ''}">Stop</button>
      ${!over && game.decks[me] > 0 && html`<button class="primary" data-send='{"t":"draw"}'>Draw a card</button>`}`;
  } else if (turn) text = html`<p class="center">${nameOf(players, turn.id)} ${turn.mission === null ? 'picks a mission.' : 'draws cards.'}</p>`;

  const items = plays && phase !== 'over' ? game.won[me].filter((c) => MISSIONS[c].kind === 'item' && !game.used.includes(c)) : [];
  return html`<div class="felt">
    <div class="stats">${stat('Round', `${game.round} of ${game.rounds}`)}${phase !== 'over' && steps(['Pick a mission', 'Draw or stop', 'Compare'], phase === 'reveal' ? 2 : turn?.mission === null ? 0 : 1)}</div>
    ${phase === 'over' && html`<div class="sheet center"><p class="result ${game.winner === self ? 'good' : ''}">${game.winner ? `${nameOf(players, game.winner)} wins!` : 'A draw!'}</p>
      <p>${game.reason === 'fame' ? `${nameOf(players, other(game, game.winner))} is too well known now.` : `${points(game.won[self], game.fame[self])} to ${points(game.won[rival], game.fame[rival])} points.`}</p></div>`}
    ${agent(rival)}
    <div class="kp-table">${game.row.map(column)}</div>
    ${phase !== 'over' && html`<p class="hint center">Closest to 21 wins a mission. Over 21 loses it.</p>`}
    ${agent(self)}
    ${phase !== 'over' && html`<div class="sheet own ${mine ? 'my-turn' : ''}">${text}<div class="cta">${buttons}</div>
      ${plays && game.peeked[0] !== undefined && html`<p class="center hint">Your next cards: ${game.peeked.map(face).join(', ')}</p>`}
      ${items.map((c) => { const m = MISSIONS[c]; return html`<button class="kp-item ${local.item === c ? 'chosen' : ''}" ${m.use === 'tap' ? html`data-set="${json({ item: c })}"` : html`data-send="${json({ t: 'item', card: c })}"`}>
        <img class="kp-item-art" src="${raw(missionArt(c))}" alt="" draggable="false"><span><b>${m.name}</b><small>${m.text}</small></span></button>`; })}</div>`}
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.turn?.id}${g.turn?.mission}` });
