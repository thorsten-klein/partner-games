import { html, json, mountScreen, nameOf, raw, stat, who } from '../shared/screen.js';
import { PILES, cardsLeft, fits, jumps, need, newGame } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [{ name: 'least', live: (game, value) => { game.least = Number(value); }, label: 'Cards per turn', choices: [[2, 'At least 2'], [3, 'At least 3, hard']] }];
export const create = ({ options: { least }, players }) => newGame({ players, least: Number(least ?? 2) });
export const isOver = (game) => game.over;
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (!game.over && game.players[game.turn] === id ? 'Turn' : '');

export const story = (game) => game.last && { ...game.last, left: game.hands ? cardsLeft(game) : 0 };

function pileName(pile) {
  return `Pile ${pile + 1}`;
}

function backNote() {
  return html` <b class="good">10 back!</b>`;
}

export const tell = ({ by, pile, card, back }, players) => html`${nameOf(players, by)}: <span class="card small">${card}</span> ${PILES[pile].up ? ':up:' : ':down:'} ${pileName(pile)}${back && backNote()}`;

export { extras } from './extras.js';
export const risky = ['play']; // moves that cannot be changed later

export const rules = `
  <p>Together you play all cards from 2 to 99 on four piles.</p>
  <ol>
    <li>Two piles go up from 1. Two piles go down from 100.</li>
    <li>On your turn play at least two cards, on any piles. When the deck is empty, one card is enough.</li>
    <li><b>The trick:</b> you may go exactly 10 back. On 47 going up you may play 37.</li>
    <li>End your turn. You draw new cards.</li>
  </ol>
  <p>Never say your numbers. But you may ask the others to keep a pile free: tap a pile when it is not your turn. If you can jump 10 back there, the others see that too.</p>
  <p>You lose when someone cannot play enough cards. Fewer than 10 cards left is very good.</p>`;

function pileAction(ok, card, i, mine, game, hand) {
  if (ok) return html`data-send="${json({ t: 'play', card, pile: i })}" data-set='{"card":null}'`;
  if (!mine && !game.over && hand) return html`data-send="${json({ t: jumps(game.piles, i, hand) ? 'jump' : 'hint', pile: i })}"`;
  return raw('disabled');
}

function pileHint(back, hints, players) {
  if (back) return '10 back!';
  if (hints.length) return `:hand: ${hints.map((id) => nameOf(players, id)).join(', ')}`;
  return '';
}

function endText(game) {
  if (game.left === 0) return 'You beat The Game!';
  if (game.left < 10) return 'Very good!';
  return 'The Game wins.';
}

function turnText(game, mine, card, missing, players) {
  if (game.over) return 'Your cards';
  if (mine) {
    if (card !== null) return 'Tap a pile.';
    if (missing > 0) return `Your turn. Play ${missing} more.`;
    return 'Play on, or end your turn.';
  }
  return `${nameOf(players, game.players[game.turn])} plays. Tap a pile to keep it free.`;
}

function jumpText(jumpers) {
  return `${jumpers}: I can jump 10 back here!`;
}

function otherCard(up, game, i) {
  return `or ${up ? game.piles[i] - 10 : game.piles[i] + 10}`;
}

function jumpNote(jumpers) {
  return html`<strong class="tg-jump">${jumpText(jumpers)}</strong>`;
}

function cardsText(game, id) {
  return `${game.counts[id]} cards`;
}

function playsTag() {
  return html`<b class="now-plays">plays</b>`;
}

function doneButton(missing) {
  return html`<div class="cta"><button class="primary" data-send='{"t":"end"}' ${missing > 0 ? 'disabled' : ''}>End turn</button></div>`;
}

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
    const jumpers = Object.entries(game.jumps).filter(([, piles]) => piles.includes(i)).map(([id]) => nameOf(players, id)).join(', ');
    const action = pileAction(ok, card, i, mine, game, hand);
    return html`<button class="tg-pile ${up ? 'up' : 'down'} ${ok ? 'target' : ''} ${card !== null && mine && !ok ? 'dull' : ''} ${game.last?.pile === i ? 'fresh' : ''}" ${action}
      aria-label="Pile going ${up ? 'up' : 'down'}, ${game.piles[i]}">
      <small>${up ? ':up: up' : ':down: down'}</small><b>${game.piles[i]}</b>
      <i class="tg-bar" aria-hidden="true"><i style="width:${up ? game.piles[i] : 100 - game.piles[i]}%"></i></i>
      <em>${up ? `over ${game.piles[i]}` : `under ${game.piles[i]}`}${(up ? game.piles[i] > 11 : game.piles[i] < 90) && html`<br>${otherCard(up, game, i)}`}</em>
      <span>${pileHint(back, hints, players)}</span>
      ${jumpers && !game.over && jumpNote(jumpers)}</button>`;
  };
  const end = endText(game);
  return html`<div class="felt">
    <div class="stats">${stat('Deck', game.deck)}${stat('Cards left', game.left)}<span class="stat-bar" aria-hidden="true"><i style="width:${100 - Math.round((game.left / 98) * 100)}%"></i></span></div>
    <div class="row center">${game.players.filter((id) => id !== me).map((id) => html`<span class="stat">${who(players, id)} <small>${cardsText(game, id)}</small>${!game.over && game.players[game.turn] === id ? playsTag() : ''}</span>`)}</div>
    ${game.over && html`<div class="sheet center"><p class="result ${game.left < 10 ? 'good' : 'bad'}">${end}</p><p>${game.left} cards left.</p></div>`}
    <div class="tg-piles">${[0, 1, 2, 3].map(pile)}</div>
    ${!game.over && html`<p class="hint center">A card that is exactly 10 back is always fine.</p>`}
    ${game.last?.back && html`<p class="news good center">${nameOf(players, game.last.by)} jumped 10 back!</p>`}
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${turnText(game, mine, card, missing, players)}</p>
      <div class="row center">${hand.map((n) => html`<button class="card ${n === card ? 'chosen' : ''}" data-set="${json({ card: n })}" ${mine ? '' : 'disabled'}>${n}</button>`)}</div>
      ${mine && doneButton(missing)}</div>`}
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.turn}` });
