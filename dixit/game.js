import { html, json, mountScreen, nameOf, plain, raw, stat, steps, who } from '../shared/screen.js';
import { choices, lookOf } from './themes/index.js';
import { details } from '../shared/viewer.js';
import { newGame } from './rules.js';

export { act, removePlayer, viewFor } from './rules.js';
export const pack = 'dixit'; // the host can load own pictures
export const options = [{ name: 'pictures', label: 'Pictures', choices },
  { name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'Points to win', choices: [[30, '30'], [15, '15, short'], [45, '45, long']] }];
export const create = ({ options: { goal, pictures }, players, packSize }) =>
  newGame({ players, own: pictures === 'own', theme: pictures, pictures: pictures === 'own' ? packSize : lookOf({ theme: pictures }).count, goal: Number(goal ?? 30) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.teller && game.phase !== 'over' ? 'Teller' : '');
export const decided = (game, id) => (['hide', 'vote'].includes(game.phase) && game.players.includes(id) && (id !== game.teller || (game.race && game.phase === 'vote')) ? game.done.includes(id) : null);

export const story = (game) => game.phase === 'show' && { id: game.round, clue: game.clue, teller: game.teller, own: game.own, theme: game.theme, card: game.table.find((c) => c.by === game.teller)?.card, gained: game.gained };

const SIDES = { team: 'Your team', ghost: 'Ghost rabbit' }; // with two players

function pointsRow(players, id, n) {
  return html`<div class="${id === 'ghost' ? 'bad' : 'good'}">${SIDES[id] ?? nameOf(players, id)} +${n}</div>`;
}

export const tell = ({ clue, teller, card, own, theme, gained }, players) => html`<div class="told"><span class="tiny-dream">${lookOf({ own, theme }).picture(card)}</span><div><b>“${plain(clue)}”</b> ${nameOf(players, teller)}
  ${Object.entries(gained).filter(([, n]) => n > 0).map(([id, n]) => pointsRow(players, id, n))}</div></div>`;

export { extras } from './extras.js';
export const risky = ['tell', 'hide', 'vote']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'tell' && id === game.teller;

export const rules = `
  <p>Tell a tiny story to a dream picture. Not too clear, not too strange.</p>
  <ol>
    <li>The teller picks a picture from their hand and writes a word or a sentence for it.</li>
    <li>All others secretly give a picture that also fits. With three players, each gives two.</li>
    <li>The pictures are mixed. All others vote: which one is from the teller?</li>
  </ol>
  <p><b>Points:</b> if some, but not all, find the picture, the teller and the finders get 3. If all or nobody find it, the teller gets nothing and all others get 2. Each vote for your own picture gives you 1.</p>
  <h3>With two players</h3>
  <p>You are a team. Together you play against the ghost rabbit.</p>
  <ol>
    <li>The teller picks a picture and writes a clue. The other one gives a picture that fits.</li>
    <li>The ghost rabbit adds 4 pictures from the deck.</li>
    <li>Both secretly vote: which picture is from the other one?</li>
  </ol>
  <p>Are both right? Then your team gets 3 points. If not, the ghost rabbit gets them. Who reaches the goal first wins.</p>
  <p><b>A good clue</b> fits your picture, but leaves room for a picture of the other one. Play fair: no clue for two pictures at once, no secret codes, and no clue twice.</p>
  <p>The pictures are our own. The painted ones are made with AI.</p>`;

function bigPicture(picture, picked) {
  return html`<div class="dream-big">${picture(picked)}</div>`;
}

function tellPanel(teller, cards, picked, game, picture, tellerName) {
  if (teller) return html`<div class="split"><div>${cards(true)}</div><form class="sheet side-bar" data-form="tell">
        <p>You are the teller. Tap a picture and write something for it.</p>
        <input type="hidden" name="card" value="${picked ?? ''}">
        <input id="tale-${game.round}" name="clue" aria-label="Your story" placeholder="A word or a sentence" maxlength="80" autocomplete="off">
        <button class="primary" ${picked === null ? 'disabled' : ''}>${picked === null ? 'Tap a picture' : 'Tell'}</button>
        ${picked !== null && bigPicture(picture, picked)}</form></div>`;
  return html`<p class="center">${tellerName} is dreaming up a story.</p>${cards(false)}`;
}

function matchPanel(active, cards, game, picked, picture, players) {
  if (active) return html`<div class="split"><div>${cards(true)}</div><div class="sheet side-bar">
        <p>Which of your pictures fits too? ${game.each > 1 ? `${game.given + 1} of ${game.each}` : ''}</p>
        <button class="primary" ${picked === null ? 'disabled' : ''} data-send="${json({ t: 'hide', card: picked })}">${picked === null ? 'Tap a picture' : 'Give this picture'}</button>
        ${picked !== null && bigPicture(picture, picked)}</div></div>`;
  return html`<p class="center">${game.race ? searchText(nameOf(players, otherOf(game, game.teller))) : 'The others look for pictures.'}</p>`;
}

const otherOf = (game, me) => game.players.find((id) => id !== me);
const searchText = (name) => `${name} looks for a picture.`;
const fromText = (name) => `Which picture is from ${name}?`;
const waitText = (name) => `Waiting for ${name}.`;

// The same for two players: both vote.
function raceText({ me, players, game }, show, voting) {
  if (show) return game.gained.team ? 'Both right! Your team gets the points.' : 'Not both right. The ghost rabbit gets the points.';
  const name = nameOf(players, otherOf(game, me));
  return voting ? fromText(name) : waitText(name);
}

function voteText(show, teller, tellerName, voting) {
  if (show) {
    if (teller) return 'These were the votes.';
    return `The picture of ${tellerName} is marked.`;
  }
  if (voting) return fromText(tellerName);
  return 'The others vote.';
}

function voteDock(voting, choice, show, hand, waiting) {
  if (voting) return html`<div class="row center">${details('.dreams')}</div><div class="dock cta"><button class="primary" ${choice === undefined ? 'disabled' : ''} data-send="${json({ t: 'vote', i: choice })}">${choice === undefined ? 'Tap a picture' : 'Vote'}</button></div>`;
  if (show) return hand && html`<div class="dock cta"><button class="primary" data-send='{"t":"next"}'>Next round</button></div>`;
  return waiting;
}

function noGain() {
  return html`<span></span>`;
}

function gainedNote(game, id) {
  return html`<span class="good">+${game.gained[id]}</span>`;
}

function trackRow(name, id, points, game) {
  return html`<div class="${id === 'ghost' ? 'ghost' : ''}">${name}<span class="track" aria-hidden="true"><i style="width:${Math.min(100, (points / game.goal) * 100)}%"></i></span><b>${points}</b>${game.gained[id] ? gainedNote(game, id) : noGain()}</div>`;
}

const RABBIT = raw('<svg class="rabbit" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" stroke="#4b3f72" stroke-width="1.4" stroke-linejoin="round" d="M8.5 10C6 5 6.500 1.500 8.300 1.500S11 5 11 9h2c0-4 .9-7.500 2.700-7.500S18 5 15.500 10c2.500 1.300 3.500 3.500 3.500 6v6.500l-2.300-1.700-2.400 1.700-2.300-1.700-2.300 1.700-2.400-1.700L5 22.500V16c0-2.500 1-4.700 3.500-6z"/><g fill="#4b3f72"><circle cx="9.700" cy="14.200" r="1.200"/><circle cx="14.300" cy="14.200" r="1.200"/><ellipse cx="12" cy="17.200" rx="1" ry=".8"/></g></svg>');
const teamName = html`<b>${SIDES.team}</b>`;
const rabbitName = html`<b>${RABBIT} ${SIDES.ghost}</b>`;

// A race to the goal.
function raceHtml(players, game) {
  if (game.race) return html`<div class="race">${trackRow(teamName, 'team', game.race.team, game)}${trackRow(rabbitName, 'ghost', game.race.ghost, game)}</div>`;
  const ids = [...game.players].sort((a, b) => game.points[b] - game.points[a]);
  return html`<div class="race">${ids.map((id) => trackRow(who(players, id), id, game.points[id], game))}</div>`;
}

function winText(players, game) {
  const names = (best) => game.players.filter((id) => game.points[id] === best).map((id) => nameOf(players, id)).join(' and ');
  if (game.race) return html`<p class="result ${game.won ? 'good' : 'bad'}">${game.won ? 'Your team wins!' : 'The ghost rabbit wins.'}</p><p>Sweet dreams.</p>`;
  const best = Math.max(...Object.values(game.points));
  return html`<p class="result">${names(best)} wins!</p><p>${best} points. Sweet dreams.</p>`;
}

function playerStat(players, id) {
  return html`<span class="stat">${who(players, id)}</span>`;
}

function dreamCard(card, picked, active, picture) {
  return html`<button class="dream-card ${card === picked ? 'chosen' : ''}" ${active ? '' : 'disabled'}
    data-set="${json({ card })}">${picture(card)}</button>`;
}

function detailsRow() {
  return html`<div class="row center">${details('.dreams')}</div>`;
}

function cardVotes(players, card, game, i) {
  return html`<small>${card.by === null ? rabbitName : nameOf(players, card.by)}</small><span class="voters">${Object.entries(game.votes).filter(([, v]) => v === i).map(([id]) => who(players, id))}</span>`;
}

// Is this a picture that somebody had to find?
const isRight = (game, { by }) => (game.race ? by !== null : by === game.teller);

// All pictures on the table: first the vote, then who they are from.
function votePanel(view, local, waiting) {
  const { me, players, game } = view;
  const { picture } = lookOf(game);
  const teller = me === game.teller;
  const show = game.phase === 'show';
  const voting = !show && game.hand && (game.race || !teller) && game.myVote === null;
  const choice = voting && !game.table[local.i]?.mine ? local.i : undefined;
  const text = game.race ? raceText(view, show, voting) : voteText(show, teller, nameOf(players, game.teller), voting);
  const card = (c, i) => html`<button class="dream-card ${choice === i || game.myVote === i ? 'chosen' : ''} ${show && isRight(game, c) ? 'right' : ''}"
        ${voting && !c.mine ? '' : 'disabled'} data-set="${json({ i })}">${picture(c.card)}
        ${c.mine && html`<small>Yours</small>`}
        ${show && cardVotes(players, c, game, i)}</button>`;
  return html`<p class="center">${text}</p>
      <div class="dreams wide">${game.table.map(card)}</div>
      ${voteDock(voting, choice, show, game.hand, game.race ? '' : waiting)}`;
}

function render({ me, players, game }, local) {
  const { phase, hand } = game;
  const { picture } = lookOf(game);
  const teller = me === game.teller;
  const tellerName = nameOf(players, game.teller);
  const others = game.players.filter((id) => id !== game.teller);
  const points = raceHtml(players, game);
  const waiting = html`<div class="row center">${others.map((id) => playerStat(players, id))}</div>`;
  const picked = hand?.includes(local.card) ? local.card : null;
  const cards = (active) => html`<div class="dreams">${hand?.map((card) => dreamCard(card, picked, active, picture))}</div>${active && detailsRow()}`;
  const clue = game.clue && html`<p class="big-word center">“${plain(game.clue)}”</p>`;

  let body;
  if (phase === 'over') {
    body = html`<div class="sheet center">${winText(players, game)}</div>${points}`;
  } else if (phase === 'tell') {
    body = tellPanel(teller, cards, picked, game, picture, tellerName);
  } else if (phase === 'hide') {
    const active = hand && !teller && game.given < game.each;
    body = html`${clue}${matchPanel(active, cards, game, picked, picture, players)}${waiting}${!active && cards(false)}`;
  } else {
    body = html`${clue}${votePanel({ me, players, game }, local, waiting)}`;
  }
  return html`<div class="felt wide-felt"><div class="stats">${stat('Round', game.round)}${stat('Points to win', game.goal)}${phase !== 'over' && steps(['Story', 'Add pictures', 'Vote', 'Points'], ['tell', 'hide', 'vote', 'show'].indexOf(phase))}</div>${body}${phase === 'show' || phase === 'tell' ? points : ''}</div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.given}` });
