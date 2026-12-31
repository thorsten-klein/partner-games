import { html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { PILES, act, fits, need, newGame, viewFor } from './rules.js';

export { act, viewFor };
export const options = [{ name: 'least', label: 'Cards per turn', choices: [[2, 'At least 2'], [3, 'At least 3, hard']] }];
export const create = ({ options: { least }, players }) => newGame({ players, least: Number(least ?? 2) });
export const isOver = (game) => game.over;
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (!game.over && game.players[game.turn] === id ? 'Turn' : '');

export const rules = `
  <p>Together you play all cards from 2 to 99 on four piles.</p>
  <ol>
    <li>Two piles go up from 1. Two piles go down from 100.</li>
    <li>On your turn play at least two cards, on any piles. When the deck is empty, one card is enough.</li>
    <li><b>The trick:</b> you may go exactly 10 back. On 47 going up you may play 37.</li>
    <li>End your turn. You draw new cards.</li>
  </ol>
  <p>Never say your numbers. But you may ask the others to keep a pile free: tap a pile when it is not your turn.</p>
  <p>You lose when someone cannot play enough cards. Fewer than 10 cards left is very good.</p>`;

function render({ me, players, game }, local) {
  const mine = !game.over && game.players[game.turn] === me;
  const hand = game.hand;
  const card = hand?.includes(local.card) ? local.card : null;
  const missing = need(game) - game.played;
  const pile = (i) => {
    const { up } = PILES[i];
    const ok = mine && card !== null && fits(game.piles, i, card);
    const back = ok && (up ? card < game.piles[i] : card > game.piles[i]);
    const hints = Object.entries(game.hints).filter(([, p]) => p === i).map(([id]) => id);
    const action = ok ? html`data-send="${json({ t: 'play', card, pile: i })}" data-set='{"card":null}'`
      : !mine && !game.over && hand ? html`data-send="${json({ t: 'hint', pile: i })}"` : 'disabled';
    return html`<button class="tg-pile ${up ? 'up' : 'down'} ${ok ? 'target' : ''} ${card !== null && mine && !ok ? 'dull' : ''} ${game.last?.pile === i ? 'fresh' : ''}" ${action}
      aria-label="Pile going ${up ? 'up' : 'down'}, ${game.piles[i]}">
      <small>${up ? ':up: up' : ':down: down'}</small><b>${game.piles[i]}</b>
      <span>${back ? '10 back!' : hints.length ? `:hand: ${hints.map((id) => nameOf(players, id)).join(', ')}` : ''}</span></button>`;
  };
  const end = game.left === 0 ? 'You beat The Game!' : game.left < 10 ? 'Very good!' : 'The Game wins.';
  return html`<div class="felt">
    <div class="stats">${stat('Deck', game.deck)}${stat('Cards left', game.left)}</div>
    <div class="row center">${game.players.filter((id) => id !== me).map((id) => html`<span class="stat">${who(players, id)} ${game.counts[id]}${!game.over && game.players[game.turn] === id ? ' · plays' : ''}</span>`)}</div>
    ${game.over && html`<div class="sheet center"><p class="result ${game.left < 10 ? 'good' : 'bad'}">${end}</p><p>${game.left} cards left.</p></div>`}
    <div class="tg-piles">${[0, 1, 2, 3].map(pile)}</div>
    ${game.last?.back && html`<p class="news good center">${nameOf(players, game.last.by)} jumped 10 back!</p>`}
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${game.over ? 'Your cards' : mine ? (card !== null ? 'Tap a pile.' : missing > 0 ? `Your turn. Play ${missing} more.` : 'Play on, or end your turn.')
        : `${nameOf(players, game.players[game.turn])} plays. Tap a pile to keep it free.`}</p>
      <div class="row center">${hand.map((n) => html`<button class="card ${n === card ? 'chosen' : ''}" data-set="${json({ card: n })}" ${mine ? '' : 'disabled'}>${n}</button>`)}</div>
      ${mine && html`<div class="cta"><button class="primary" data-send='{"t":"end"}' ${missing > 0 ? 'disabled' : ''}>End turn</button></div>`}</div>`}
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}` });
