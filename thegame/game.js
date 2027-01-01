import { tr } from '../shared/lang.js';
import { html, json, mountScreen, nameOf, playerRow, raw, rowName, stat } from '../shared/screen.js';
import { el, modal } from '../shared/ui.js';
import { FIRE, PILES, cardsLeft, fits, need, newGame, setFire, setSave } from './rules.js';

export { act, viewFor } from './rules.js';
export const options = [{ name: 'least', live: (game, value) => { game.least = Number(value); }, label: 'Cards per turn', choices: [[2, 'At least 2'], [3, 'At least 3, hard']] },
  { name: 'fire', live: (game, value) => setFire(game, value === 'yes'), label: 'Fire cards', choices: [['no', 'Off'], ['yes', 'On, harder']] },
  { name: 'save', live: (game, value) => setSave(game, value === 'yes'), label: 'Signs for the others, like "I can save!"', choices: [['yes', 'On'], ['no', 'Off']] }];
export const create = ({ options: { least, fire, save }, players }) => newGame({ players, least: Number(least ?? 2), fire: fire === 'yes', save: save !== 'no' });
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
  <p>Never say your numbers. But you may give signs with the buttons below each pile. "I can save!" means: I have a very good card for it. "Please stop here!" means: please leave this pile to me. Tap a sign on a pile to see who gave it, and at which number.</p>
  <p><b>Fire cards (an option):</b> 22, 33, 44, 55, 66 and 77 burn. If one is on top of a pile at the end of a turn, the next player must cover it. Else you all lose.</p>
  <p>You lose when someone cannot play enough cards. Fewer than 10 cards left is very good.</p>`;

function pileAction(ok, card, i) {
  if (ok) return html`data-send="${json({ t: 'play', card, pile: i })}" data-set='{"card":null}'`;
  return raw('disabled');
}

function pileHint(back, due, hot) {
  if (back) return '10 back!';
  if (due) return 'Cover it now!';
  if (hot) return 'It burns!';
  return '';
}

const pileNote = (text) => text && html`<strong class="${text === 'It burns!' ? 'burns' : ''}">${text}</strong>`;

const isHot = (game, number) => Boolean(game.fire) && FIRE.includes(number);

function endText(game) {
  if (game.left === 0) return 'You beat The Game!';
  if (Number.isInteger(game.burned)) return 'Nobody can cover the fire.';
  if (game.left < 10) return 'Very good!';
  return 'The Game wins.';
}

function turnText(game, mine, card, missing, players) {
  if (game.over) return 'Your cards';
  if (mine) {
    if (card !== null) return 'Tap a pile.';
    if (game.due?.length) return 'Your turn. Cover the fire!';
    if (missing > 0) return `Your turn. Play ${missing} more.`;
    return 'Play on, or end your turn.';
  }
  return `${nameOf(players, game.players[game.turn])} plays.`;
}

// The signs for the others: kind, button, tag on the pile, and what it means.
const SIGNS = [
  ['save', 'I can save!', 'Save!', 'They have a very good card for this pile. It can make the pile better again.'],
  ['stop', 'Please stop here!', 'Stop!', 'They have a good card for this pile. Please do not play there if you can.'],
];

// Who gave this sign on pile i, and at which number? [[id, number], ...]
function givers(game, t, i) {
  if (t === 'stop') return Object.entries(game.stops).filter(([, said]) => said[i] !== undefined).map(([id, said]) => [id, said[i]]);
  return Object.entries(game.saves).filter(([, piles]) => piles.includes(i)).map(([id]) => [id, game.piles[i]]);
}

function signButtons(game, me, i) {
  return html`<div class="tg-signs">${SIGNS.map(([t, label]) => {
    const on = givers(game, t, i).some(([id]) => id === me);
    return html`<button class="tg-sign ${t} ${on ? 'on' : ''}" aria-pressed="${String(on)}" data-send="${json({ t, pile: i })}">${label}</button>`;
  })}</div>`;
}

const signCount = (n) => html` <b>${n}</b>`;

// Small tags on the pile. A tap shows more.
function signTags(game, me, i) {
  const tags = SIGNS.map(([t, , tag]) => {
    const others = givers(game, t, i).filter(([id]) => id !== me);
    const old = others.every(([, number]) => number !== game.piles[i]);
    return others.length > 0 && html`<button class="tg-tag ${t} ${old ? 'old' : ''}" data-sign="${t}" data-pile="${i}">${tag}${others.length > 1 && signCount(others.length)}</button>`;
  });
  return html`<div class="tg-tags">${tags}</div>`;
}

function giverLine(name, number) {
  return html`<li>${name} tapped this at number ${number}.</li>`;
}

const changedNote = (number) => html`<p class="hint">Somebody has played there since then. The pile shows ${number} now.</p>`;

// The window about a sign on a pile.
function showSign({ game, players }, t, i) {
  const [, title, , meaning] = SIGNS.find(([kind]) => kind === t);
  const all = givers(game, t, i);
  const body = el('div', { className: 'tg-about' });
  body.innerHTML = html`<ul>${all.map(([id, number]) => giverLine(nameOf(players, id), number))}</ul>
    <p>${meaning}</p>
    ${all.some(([, number]) => number !== game.piles[i]) && changedNote(game.piles[i])}`.text;
  void modal({ title: tr(title), body });
}

function otherCard(up, game, i) {
  return `or ${up ? game.piles[i] - 10 : game.piles[i] + 10}`;
}

function cardsText(game, id) {
  const text = `${game.counts[id]} cards`;
  return html`<small>${text}</small>`;
}

function doneButton(wait) {
  return html`<div class="cta"><button class="primary" data-send='{"t":"end"}' ${wait ? 'disabled' : ''}>End turn</button></div>`;
}

const limitText = (up, number) => (up ? `over ${number}` : `under ${number}`);

// The card that jumps back 10, if there can be one.
function jumpNote(up, game, i) {
  const some = up ? game.piles[i] > 11 : game.piles[i] < 90;
  return some && html`<br>${otherCard(up, game, i)}`;
}

function signsOf(game, me, i) {
  if (game.over) return null;
  return [signTags(game, me, i), game.save && game.hand && signButtons(game, me, i)];
}

function pileView(game, me, i, card, mine) {
  const { up } = PILES[i];
  const number = game.piles[i];
  const ok = mine && card !== null && fits(game.piles, i, card);
  const dull = card !== null && mine && !ok;
  const marks = [up ? 'up' : 'down', ok && 'target', dull && 'dull', game.last?.pile === i && 'fresh', isHot(game, number) && 'fire'].filter(Boolean).join(' ');
  const back = ok && up === (card < number);
  const action = pileAction(ok, card, i);
  return html`<div class="tg-stack"><button class="tg-pile p${i} ${marks}" ${action}
    aria-label="Pile going ${up ? 'up' : 'down'}, ${game.piles[i]}">
    <small>${up ? ':up: up' : ':down: down'}</small><b>${game.piles[i]}</b>
    <i class="tg-bar" aria-hidden="true"><i style="width:${up ? game.piles[i] : 100 - game.piles[i]}%"></i></i>
    <em>${limitText(up, number)}${jumpNote(up, game, i)}</em>
    <span class="tg-notes">${pileNote(pileHint(back, !game.over && game.due?.includes(i), isHot(game, game.piles[i])))}</span></button>${signsOf(game, me, i)}</div>`;
}

function render({ me, players, game }, local) {
  const mine = !game.over && game.players[game.turn] === me;
  const hand = game.hand;
  const card = hand?.includes(local.card) ? local.card : null;
  const missing = need(game) - game.played;
  const end = endText(game);
  return html`<div class="felt">
    <div class="stats">${rowName('Cards:')}${stat('Deck', game.deck)}${stat('Left', game.left)}<span class="stat-bar" aria-hidden="true"><i style="width:${100 - Math.round((game.left / 98) * 100)}%"></i></span></div>
    ${playerRow(players, game.players, { active: (id) => !game.over && game.players[game.turn] === id, note: (id) => cardsText(game, id) })}
    ${game.over && html`<div class="sheet center"><p class="result ${game.left < 10 ? 'good' : 'bad'}">${end}</p><p>${game.left} cards left.</p></div>`}
    <div class="tg-piles">${[0, 1, 2, 3].map((i) => pileView(game, me, i, card, mine))}</div>
    ${!game.over && html`<p class="hint center">A card with a difference of exactly 10 can be used to go the opposite direction.</p>`}
    ${game.last?.back && html`<p class="news good center">${nameOf(players, game.last.by)} jumped 10 back!</p>`}
    ${hand && html`<div class="sheet own ${mine ? 'my-turn' : ''}">
      <p class="center">${turnText(game, mine, card, missing, players)}</p>
      <div class="row center">${hand.map((n) => html`<button class="card ${n === card ? 'chosen' : ''} ${isHot(game, n) ? 'fire' : ''}" data-set="${json({ card: n })}" ${mine ? '' : 'disabled'}>${n}</button>`)}</div>
      ${mine && doneButton(missing > 0 || game.due?.length > 0)}</div>`}
  </div>`;
}

export function mount(root, { send }) {
  const screen = mountScreen(root, { send, render, keyOf: (g) => `${g.turn}` });
  let view = null;
  const open = (e) => {
    const tag = e.target.closest('[data-sign]');
    if (tag) showSign(view, tag.dataset.sign, Number(tag.dataset.pile));
  };
  root.addEventListener('click', open);
  return {
    ...screen,
    update(next) { view = next; screen.update(next); },
    unmount() { root.removeEventListener('click', open); screen.unmount(); },
  };
}
