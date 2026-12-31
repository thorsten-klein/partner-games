import { dots, html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { act, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'lives', label: 'Extra lives', choices: [[0, 'None'], [1, '1'], [3, '3']] },
  { name: 'blind', label: 'Cards on the pile', choices: [[0, 'Open'], [1, 'Face down, harder']] }];
export const create = ({ options: { lives, blind }, players }) => newGame({ players, blind: Number(blind ?? 0) === 1, extraLives: Number(lives ?? 0) });
export const isOver = (game) => game.phase === 'over';
export const decided = (game, id) => (game.phase === 'ready' && game.players.includes(id) ? game.ready.includes(id) : null);
export const plays = (game, id) => game.players.includes(id);

export const rules = `
  <p>Play all cards in rising order, from 1 to 100. But nobody may talk or give signs.</p>
  <ol>
    <li>In level 1 each player has one card. In level 2 two cards, and so on.</li>
    <li>There are no turns. Play your lowest card when you feel it is time.</li>
    <li>Was there a lower card in another hand? Then the team loses a life, and all lower cards go away.</li>
    <li>A star helps: if all agree, everyone puts away their lowest card.</li>
  </ol>
  <p>Some levels give you a new life or a star. Finish the last level to win.</p>
  <p><b>Face down:</b> nobody sees the played cards. At the end of the level they are turned over. Each card after a higher one costs a life.</p>`;

function news({ news: n, players: ids, level }, players) {
  if (!n) return '';
  const lost = n.cards?.map((c) => `${c.card} (${nameOf(players, c.player)})`).join(', ');
  return html`<div class="center">
    ${n.type === 'miss' && html`<p class="news bad">${nameOf(players, n.by)} played ${n.card}. Too early: ${lost}</p>`}
    ${n.type === 'down' && html`<p class="news">${nameOf(players, n.by)} played a card.</p>`}
    ${n.type === 'open' && html`<p class="news ${n.wrong.length ? 'bad' : 'good'}">${n.wrong.length ? `Wrong place: ${n.wrong.join(', ')}` : 'All in the right order!'}</p><p>${n.order.map((c) => html`<span class="card small ${n.wrong.includes(c) ? 'red' : ''}">${c}</span> `)}</p>`}
    ${n.type === 'star' && html`<p class="news">Star used. Gone: ${lost}</p>`}
    ${n.done && html`<p class="news good">Level ${n.done} done!${n.reward ? ` You get a ${n.reward}.` : ''}</p>`}
  </div>`;
}

function render({ me, players, game }) {
  const { hand, pile, phase, counts } = game;
  const inGame = game.players.includes(me);
  const top = pile.length ? pile.at(-1) ?? '?' : null;
  const others = html`<div class="row center">${game.players.filter((id) => id !== me).map((id) => html`
    <div class="seat mind-seat">${who(players, id)}
      <span class="fan" aria-label="${counts[id]} cards">${Array.from({ length: counts[id] }, () => html`<i></i>`)}</span>
      ${phase === 'ready' && game.ready.includes(id) && html`<small class="good">Ready</small>`}
      ${game.votes.includes(id) && html`<small>Wants a star</small>`}
    </div>`)}</div>`;

  if (phase === 'over') {
    return html`<div class="felt"><div class="stats">${stat('Level', `${game.level} of ${game.levels}`)}</div>
      ${news(game, players)}
      <p class="result center ${game.won ? 'good' : 'bad'}">${game.won ? 'You are one mind. You win!' : `The end, in level ${game.level}.`}</p></div>`;
  }
  return html`<div class="felt">
    <div class="stats">
      ${stat('Level', `${game.level} of ${game.levels}`)}
      ${dots('Lives', game.lives, Math.max(game.lives, game.players.length), '#e5484d')}
      ${dots('Stars', game.stars, Math.max(game.stars, 1), 'var(--sun)')}
    </div>
    ${others}
    <div class="mind-pile">
      ${pile.slice(-4, -1).map((card, i, all) => html`<span class="card under" style="--i:${all.length - i}">${card ?? ''}</span>`)}
      <span class="card top ${top ? 'landed' : 'empty'}">${top ?? ''}</span>
    </div>
    ${news(game, players)}
    ${inGame && html`<div class="sheet own">
      ${phase === 'ready' ? html`
        <p class="center">${pile.length ? 'Take a breath. Then go on.' : `Level ${game.level}. Look at your cards.`}</p>
        <div class="row center">${hand.map((card) => html`<span class="card">${card}</span>`)}</div>
        <div class="cta"><button class="primary" data-send="${json({ t: 'ready' })}" ${game.ready.includes(me) ? 'disabled' : ''}>
          ${game.ready.includes(me) ? 'Wait for the others…' : 'I am ready'}</button></div>`
      : html`
        <div class="row center">${hand.slice(1).map((card) => html`<span class="card small dull">${card}</span>`)}</div>
        ${hand.length ? html`<button class="mind-play" data-send="${json({ t: 'play' })}"><small>Play</small>${hand[0]}</button>`
        : html`<p class="center">You are out of cards. Trust the others.</p>`}
        ${game.stars > 0 && html`<div class="cta"><button data-send="${json({ t: 'star' })}" aria-pressed="${game.votes.includes(me)}">
          ${game.votes.length ? `Use a star? ${game.votes.length} of ${game.players.length} agree` : 'Ask for a star'}</button></div>`}`}
    </div>`}
  </div>`;
}

export const mount = (root, { send }) =>
  mountScreen(root, { send, render, keyOf: (g) => `${g.level}${g.phase}` });
