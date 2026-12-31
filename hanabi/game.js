import { dots, html, json, mountScreen, nameOf, stat, who } from '../shared/screen.js';
import { COLORS, COPIES, MAX_CLUES, act, newGame, score, touches, viewFor } from './rules.js';

export { act, viewFor };
export const options = [
  { name: 'fuses', label: 'Fuses (mistakes)', choices: [[3, '3'], [5, '5, relaxed'], [1, '1, hard']] },
  { name: 'rainbow', label: 'Rainbow cards', choices: [[0, 'None'], [1, 'With rainbow, harder']] }];
export const create = ({ options: { fuses, rainbow }, players }) => newGame({ players, fuses: Number(fuses ?? 3), rainbow: Number(rainbow ?? 0) === 1 });
export const isOver = (game) => game.over;
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (!game.over && game.players[game.turn] === id ? 'Turn' : '');

const SIGNS = { red: ':heart:', yellow: ':star:', green: ':clubs:', blue: ':diamond:', white: ':circle:', rainbow: ':rainbow:' };

export const rules = `
  <p>Build five fireworks, one per color. Each goes from 1 to 5. You see the cards of the others, but never your own.</p>
  <p>On your turn do one thing:</p>
  <ul>
    <li><b>Give a clue.</b> Name one color or one number to one player. All cards that fit are marked. This costs a clue token.</li>
    <li><b>Throw a card away.</b> This brings one token back.</li>
    <li><b>Play a card.</b> If it is the next one of its color, it stays. If not, you lose a fuse.</li>
  </ul>
  <p>A finished firework gives a token back. After three lost fuses the show is over and you get nothing. When the last card is taken, everyone has one more turn.</p>
  <p>Per color there are three 1s, two each of 2, 3 and 4, and only one 5.</p>
  <p><b>Rainbow cards</b> are a sixth color. They count as every color when you give a clue. But you cannot name “rainbow”.</p>`;

const colorsOf = (game) => Object.keys(game.fires);
const face = (card, extra = '') => html`<span class="card small ${card.color} ${extra}">${card.number}<small>${SIGNS[card.color]}</small></span>`;

// What a player knows about a card in their own hand.
function known(card) {
  const color = card.colors.length === 1 ? card.colors[0] : null;
  const number = card.numbers.length === 1 ? card.numbers[0] : null;
  return { color, number };
}

function ratings(points) {
  if (points === 25) return 'Perfect! A show for the ages.';
  if (points > 20) return 'Wonderful! The crowd goes wild.';
  if (points > 15) return 'Great show!';
  if (points > 10) return 'A nice show.';
  return points > 5 ? 'Polite applause.' : 'Oh dear. Try again.';
}

function newsLine(n, players, me) {
  if (!n) return '';
  const by = n.by === me ? 'You' : nameOf(players, n.by);
  if (n.type === 'clue') {
    const what = n.kind === 'color' ? `${n.value} ${SIGNS[n.value]}` : `number ${n.value}`;
    const to = n.to === me ? 'you' : nameOf(players, n.to);
    return html`<p class="news center">${by} to ${to}: ${n.cards.length} × ${what}</p>`;
  }
  const card = `${n.card.color} ${n.card.number}`;
  const text = { play: `${by} played ${card}.`, miss: `${by} played ${card}. It does not fit!`, discard: `${by} threw away ${card}.` }[n.type];
  return html`<p class="news center ${n.type === 'play' ? 'good' : n.type === 'miss' ? 'bad' : ''}">${text}</p>`;
}

function render({ me, players, game }, local) {
  const turn = game.players[game.turn];
  const mine = turn === me && !game.over;
  const points = game.fuses ? score(game) : 0;
  const chosen = game.hands[me]?.find((card) => card.id === local.card);
  const to = local.to;
  const marked = game.news?.type === 'clue' ? game.news.cards : [];

  const other = (id) => html`<div class="seat ${turn === id && !game.over ? 'turn' : ''}">
    <header>${who(players, id)}
      ${mine && html`<button class="mini" data-set="${json({ to: id })}" aria-pressed="${to === id}" ${game.clues ? '' : 'disabled'}>Clue</button>`}
    </header>
    <div class="row">${game.hands[id].map((card) => {
    const k = known(card);
    return html`<span class="held ${marked.includes(card.id) ? 'marked' : ''}">${face(card)}
        <small>${[k.color && SIGNS[k.color], k.number].filter(Boolean).join(' ') || (card.hinted ? '·' : '')}</small></span>`;
  })}</div>
    ${mine && to === id && html`<div class="clue-row">
      ${COLORS.filter((c) => game.hands[id].some((card) => touches(card, 'color', c))).map((c) => html`
        <button class="card small ${c}" aria-label="Clue ${c}" data-send="${json({ t: 'clue', to: id, kind: 'color', value: c })}">${SIGNS[c]}</button>`)}
      ${[1, 2, 3, 4, 5].filter((n) => game.hands[id].some((card) => card.number === n)).map((n) => html`
        <button class="card small" aria-label="Clue ${n}" data-send="${json({ t: 'clue', to: id, kind: 'number', value: n })}">${n}</button>`)}
    </div>`}
  </div>`;

  return html`<div class="felt">
    <div class="stats">
      ${dots('Clues', game.clues, MAX_CLUES, 'var(--sky)')}
      ${dots('Fuses', game.fuses, game.maxFuses, '#e5484d')}
      ${stat('Deck', game.deck)}
    </div>
    <div class="fires">${colorsOf(game).map((c) => html`<span class="card ${c} ${game.fires[c] ? '' : 'waiting'}"
      aria-label="${c}: ${game.fires[c]}">${game.fires[c] || ''}<small>${SIGNS[c]}</small></span>`)}</div>
    ${newsLine(game.news, players, me)}
    ${game.over && html`<p class="result center">${points} of ${5 * colorsOf(game).length} points. ${ratings(points * 5 / colorsOf(game).length)}</p>`}
    ${game.players.filter((id) => id !== me).map(other)}
    ${game.hands[me] && html`<div class="seat own ${mine ? 'turn' : ''}">
      <header>Your cards<small>${game.over ? '' : mine ? 'Your turn' : `${nameOf(players, turn)}’s turn`}</small></header>
      <div class="row center">${game.hands[me].map((card) => {
    if (game.over) return face(card);
    const k = known(card);
    return html`<button class="card ${k.color ?? 'back'} ${card.hinted ? 'hinted' : ''} ${card.id === local.card ? 'chosen' : ''} ${marked.includes(card.id) ? 'fresh' : ''}"
          data-set="${json({ card: card.id })}" aria-pressed="${card.id === local.card}"
          aria-label="Your card: ${k.color ?? 'unknown color'}, ${k.number ?? 'unknown number'}">${k.number ?? '?'}<small>${k.color ? SIGNS[k.color] : ''}</small></button>`;
  })}</div>
      ${chosen && html`<p class="could">Can be ${chosen.colors.map((c) => html`<span class="pip ${c}">${SIGNS[c]}</span>`)} and ${chosen.numbers.join(', ')}</p>
        ${mine && html`<div class="cta">
          <button data-send="${json({ t: 'discard', card: chosen.id })}" ${game.clues === MAX_CLUES ? 'disabled' : ''}>Throw away</button>
          <button class="primary" data-send="${json({ t: 'play', card: chosen.id })}">Play</button></div>`}`}
      ${mine && !chosen && html`<p class="hint center">Tap one of your cards, or give a clue.</p>`}
    </div>`}
    ${game.trash.length > 0 && html`<details class="trash"><summary>Thrown away (${game.trash.length})</summary>
      ${colorsOf(game).map((c) => {
    const gone = game.trash.filter((card) => card.color === c).map((card) => card.number).sort();
    return gone.length > 0 && html`<p><span class="pip ${c}">${SIGNS[c]}</span> ${gone.map((n) =>
      (gone.filter((x) => x === n).length === COPIES[n] && n > game.fires[c] ? html`<b class="bad">${n}</b> ` : `${n} `))}</p>`;
  })}</details>`}
  </div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => g.turns });
