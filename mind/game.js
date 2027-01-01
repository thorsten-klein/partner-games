import { bigCount, flash, withClock } from '../shared/clock.js';
import { html, icons, json, mountScreen, nameOf, rowName, stat, steps, who } from '../shared/screen.js';
import { el, modal } from '../shared/ui.js';
import { REWARDS, newGame } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [
  { name: 'lives', label: 'Extra lives', choices: [[0, 'None'], [1, '1'], [3, '3']] },
  { name: 'blind', label: 'Cards on the pile', choices: [[0, 'Open'], [1, 'Face down, harder']] }];
export const create = ({ options: { lives, blind }, players }) => newGame({ players, count: 3000, blind: Number(blind ?? 0) === 1, extraLives: Number(lives ?? 0) });
export const isOver = (game) => game.phase === 'over';
export const decided = (game, id) => (game.phase === 'ready' && game.players.includes(id) ? game.ready.includes(id) : null);
export const plays = (game, id) => game.players.includes(id);

export { extras } from './extras.js';
export const realtime = true;

export const rules = `
  <p>Play all cards in rising order, from 1 to 100. But nobody may talk or give signs.</p>
  <ol>
    <li>In level 1 each player has one card. In level 2 two cards, and so on.</li>
    <li>When all are ready, a clock counts down: 3, 2, 1. Then you all start together.</li>
    <li>There are no turns. Play your lowest card when you feel it is time.</li>
    <li>Was there a lower card in another hand? Then the team loses a life, and all lower cards go away.</li>
    <li>A star helps: if all agree, everyone puts away their lowest card.</li>
  </ol>
  <p>Some levels give you a new life or a star. Finish the last level to win.</p>
  <p><b>Face down:</b> nobody sees the played cards. At the end of the level they are turned over. Each card after a higher one costs a life.</p>`;

function wrongText(n) {
  return `Wrong place: ${n.wrong.join(', ')}`;
}

function orderCard(n, c) {
  return html`<span class="card small ${n.wrong.includes(c) ? 'red' : ''}">${c}</span> `;
}

function rewardText(n) {
  return ` You get a ${n.reward}.`;
}

function news({ news: n, players: ids, level }, players) {
  if (!n) return html``;
  const lost = n.cards?.map((c) => `${c.card} (${nameOf(players, c.player)})`).join(', ');
  return html`<div class="center">
    ${n.type === 'miss' && html`<p class="news bad">${nameOf(players, n.by)} played ${n.card}. Too early: ${lost}</p>`}
    ${n.type === 'down' && html`<p class="news">${nameOf(players, n.by)} played a card.</p>`}
    ${n.type === 'open' && html`<p class="news ${n.wrong.length ? 'bad' : 'good'}">${n.wrong.length ? wrongText(n) : 'All in the right order!'}</p><p>${n.order.map((c) => orderCard(n, c))}</p>`}
    ${n.type === 'star' && html`<p class="news">Star used. Gone: ${lost}</p>`}
    ${n.done && html`<p class="news good">Level ${n.done} done!${n.reward ? rewardText(n) : ''}</p>`}
  </div>`;
}

function goneText(gone, m) {
  return `Gone: ${gone(m.cards)}`;
}

function levelName(level) {
  return `Level ${level}`;
}

function earlyText(gone, m) {
  return `Too early. Gone: ${gone(m.cards)}`;
}

function goneNote(gone, m) {
  return html`<p>${goneText(gone, m)}</p>`;
}

// Who played what: this level first, then the level before.
function history({ players, game }) {
  const gone = (cards) => cards.map((c) => `${c.card} (${nameOf(players, c.player)})`).join(', ');
  const rounds = game.log.filter((round) => round.moves.length).reverse();
  return rounds.map(({ level, moves }) => html`<h3>${levelName(level)}</h3>
    <ol class="mind-log">${moves.map((m, i) => {
      const late = m.card && moves.slice(0, i).some((before) => before.card > m.card); // only with cards face down
      return html`<li class="${m.type === 'miss' || late ? 'bad' : ''}">
      ${m.type === 'star' ? html`<b>:goldstar: Star used</b>` : html`<span class="card small">${m.card ?? '?'}</span>${who(players, m.by)}`}
      ${m.type === 'miss' && html`<p>${earlyText(gone, m)}</p>`}${late && html`<p>Too late</p>`}
      ${m.type === 'star' && goneNote(gone, m)}</li>`;
    })}</ol>`);
}

function levelClass(n, game) {
  if (n === game.level) return 'now';
  if (n < game.level) return 'past';
  return '';
}

function starText(game) {
  return `Use a star? ${game.votes.length} of ${game.players.length} agree`;
}

function starButton(game, me, phase) {
  return html`<div class="cta"><button data-send="${json({ t: 'star' })}" aria-pressed="${game.votes.includes(me)}" ${phase === 'play' ? '' : 'disabled'}>
          ${game.votes.length ? starText(game) : 'Ask for a star'}</button></div>`;
}

function handButton(hand, phase) {
  if (hand.length) return html`<button class="mind-play" data-send="${json({ t: 'play' })}" ${phase === 'play' ? '' : 'disabled'}><small>Play</small>${hand[0]}</button>`;
  return html`<p class="center">You are out of cards. Trust the others.</p>`;
}

function handPanel(phase, pile, game, hand, me) {
  if (phase === 'ready') return html`
        <p class="center">${pile.length ? 'Take a breath. Then go on.' : `Level ${game.level}. Look at your cards.`}</p>
        <div class="row center">${hand.map((card) => html`<span class="card">${card}</span>`)}</div>
        <div class="cta"><button class="primary" data-send="${json({ t: 'ready' })}" ${game.ready.includes(me) ? 'disabled' : ''}>
          ${game.ready.includes(me) ? 'Wait for the others…' : 'I am ready'}</button></div>`;
  return html`
        <div class="row center">${hand.slice(1).map((card) => html`<span class="card small dull">${card}</span>`)}</div>
        ${handButton(hand, phase)}
        ${game.stars > 0 && starButton(game, me, phase)}`;
}

function seatHtml(players, id, counts, phase, game) {
  return html`
    <div class="seat mind-seat">${who(players, id)}
      <span class="fan" aria-label="${counts[id]} cards">${Array.from({ length: counts[id] }, () => html`<i></i>`)}</span>
      ${phase === 'ready' && game.ready.includes(id) && html`<small class="good">Ready</small>`}
      ${game.votes.includes(id) && html`<small>Wants a star</small>`}
    </div>`;
}

function levelText(game) {
  return `${game.level} of ${game.levels}`;
}

function historySheet(players, game) {
  return html`<div class="sheet">${history({ players, game })}</div>`;
}

function rewardNote(n) {
  return html`<small>${REWARDS[n] === 'star' ? ':goldstar:' : ':love:'}</small>`;
}

const numberDot = (n) => html`<i style="left:${n}%"></i>`;
const ownDot = (n) => html`<i class="mine" style="left:${n}%"></i>`;
const lineTo = (n) => html`<b style="width:${n}%"></b>`;

function numberLine(pile, top, hand) {
  const dots = [...pile.filter(Boolean).map(numberDot), Number(top) ? lineTo(top) : '', ...(hand || []).map(ownDot)];
  return html`<div class="number-line" aria-hidden="true"><small>1</small><div>${dots}</div><small>100</small></div>`;
}

function pileButton(game, played, top) {
  return html`<button class="mind-pile" data-history ${played ? '' : 'disabled'} aria-label="Who played what?">
      ${game.pile.slice(-4, -1).map((card, i, all) => html`<span class="card under" style="--i:${all.length - i}">${card ?? ''}</span>`)}
      <span class="card top ${top ? 'landed' : 'empty'}">${top ?? ''}</span>
      ${played && html`<small>${game.log.at(-1).moves.length ? 'Who played what?' : 'Show the last round'}</small>`}
    </button>`;
}

function render({ me, players, game }) {
  const { hand, pile, phase, counts } = game;
  const inGame = game.players.includes(me);
  const played = game.log.some((round) => round.moves.length);
  const top = pile.length ? pile.at(-1) ?? '?' : null;
  const everybody = html`<div class="row center people">${rowName('Players:')}${game.players.map((id) => seatHtml(players, id, counts, phase, game))}</div>`;

  if (phase === 'over') {
    return html`<div class="felt"><div class="stats">${stat('Level', levelText(game))}</div>
      ${news(game, players)}
      <p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'You are one mind. You win!' : `The end, in level ${game.level}.`}</p>
      ${played && historySheet(players, game)}</div>`;
  }
  return html`<div class="felt">
    <div class="stats">
      ${stat('Level', `${game.level} of ${game.levels}`)}
      ${icons('Lives', ':love:', game.lives, game.players.length)}
      ${icons('Stars', ':goldstar:', game.stars, 1)}
      ${steps(['Look at your cards', 'Play from low to high'], phase === 'play' ? 1 : 0)}
    </div>
    <ol class="levels" aria-label="Levels">${Array.from({ length: game.levels }, (_, i) => i + 1).map((n) => html`<li class="${levelClass(n, game)}">${n}${REWARDS[n] && rewardNote(n)}</li>`)}</ol>
    ${phase === 'count' && bigCount(game.left)}
    ${everybody}
    ${pileButton(game, played, top)}
    ${numberLine(pile, top, inGame && hand)}
    ${news(game, players)}
    ${inGame && html`<div class="sheet own">
      ${handPanel(phase, pile, game, hand, me)}
    </div>`}
  </div>`;
}

export function mount(root, { send }) {
  const screen = withClock(root, send, mountScreen(root, { send, render, keyOf: (g) => `${g.level}${g.phase}` }));
  let view = null;
  const open = (e) => {
    if (!e.target.closest('[data-history]')) return;
    const body = el('div');
    body.innerHTML = history(view).map((part) => part.text).join('');
    for (const node of body.querySelectorAll('[data-who]')) delete node.dataset.who; // nobody is waiting here
    void modal({ title: 'Who played what?', body, actions: [] });
  };
  root.addEventListener('click', open);
  return {
    ...screen,
    update(next) {
      if (view?.game.phase === 'count' && next.game.phase === 'play') flash('Go!');
      view = next;
      screen.update(next);
    },
    unmount() { root.removeEventListener('click', open); screen.unmount(); },
  };
}
