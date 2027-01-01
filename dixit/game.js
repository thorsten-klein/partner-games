import { html, json, mountScreen, nameOf, plain, stat, steps, who } from '../shared/screen.js';
import { choices, lookOf } from './themes/index.js';
import { details } from '../shared/viewer.js';
import { act, newGame, removePlayer, viewFor } from './rules.js';

export { act, removePlayer, viewFor };
export const pack = 'dixit'; // the host can load own pictures
export const options = [{ name: 'pictures', label: 'Pictures', choices },
  { name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'Points to win', choices: [[30, '30'], [15, '15, short'], [45, '45, long']] }];
export const create = ({ options: { goal, pictures }, players, packSize }) =>
  newGame({ players, own: pictures === 'own', theme: pictures, pictures: pictures === 'own' ? packSize : lookOf({ theme: pictures }).count, goal: Number(goal ?? 30) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.teller && game.phase !== 'over' ? 'Teller' : '');
export const decided = (game, id) => (['hide', 'vote'].includes(game.phase) && game.players.includes(id) && id !== game.teller ? game.done.includes(id) : null);

export const story = (game) => game.phase === 'show' && { id: game.round, clue: game.clue, teller: game.teller, own: game.own, theme: game.theme, card: game.table.find((c) => c.by === game.teller)?.card, gained: game.gained };
export const tell = ({ clue, teller, card, own, theme, gained }, players) => html`<div class="told"><span class="tiny-dream">${lookOf({ own, theme }).picture(card)}</span><div><b>“${plain(clue)}”</b> ${nameOf(players, teller)}
  ${Object.entries(gained).filter(([, n]) => n > 0).map(([id, n]) => html`<div class="good">${nameOf(players, id)} +${n}</div>`)}</div></div>`;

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
  <p>The pictures are our own. The painted ones are made with AI.</p>`;

function render({ me, players, game }, local) {
  const { phase, hand } = game;
  const { picture } = lookOf(game);
  const teller = me === game.teller;
  const tellerName = nameOf(players, game.teller);
  const others = game.players.filter((id) => id !== game.teller);
  // A race to the goal.
  const points = html`<div class="race">${[...game.players].sort((a, b) => game.points[b] - game.points[a]).map((id) =>
    html`<div>${who(players, id)}<span class="track" aria-hidden="true"><i style="width:${Math.min(100, (game.points[id] / game.goal) * 100)}%"></i></span><b>${game.points[id]}</b>${game.gained[id] ? html`<span class="good">+${game.gained[id]}</span>` : html`<span></span>`}</div>`)}</div>`;
  const waiting = html`<div class="row center">${others.map((id) => html`<span class="stat">${who(players, id)}</span>`)}</div>`;
  const picked = hand?.includes(local.card) ? local.card : null;
  const cards = (active) => html`<div class="dreams">${hand?.map((card) => html`<button class="dream-card ${card === picked ? 'chosen' : ''}" ${active ? '' : 'disabled'}
    data-set="${json({ card })}">${picture(card)}</button>`)}</div>${active && html`<div class="row center">${details('.dreams')}</div>`}`;
  const clue = game.clue && html`<p class="big-word center">“${plain(game.clue)}”</p>`;

  let body;
  if (phase === 'over') {
    const best = Math.max(...Object.values(game.points));
    body = html`<div class="sheet center"><p class="result">${game.players.filter((id) => game.points[id] === best).map((id) => nameOf(players, id)).join(' and ')} wins!</p><p>${best} points. Sweet dreams.</p></div>${points}`;
  } else if (phase === 'tell') {
    body = teller ? html`<div class="split"><div>${cards(true)}</div><form class="sheet side-bar" data-form="tell">
        <p>You are the teller. Tap a picture and write something for it.</p>
        <input type="hidden" name="card" value="${picked ?? ''}">
        <input id="tale-${game.round}" name="clue" aria-label="Your story" placeholder="A word or a sentence" maxlength="80" autocomplete="off">
        <button class="primary" ${picked === null ? 'disabled' : ''}>${picked === null ? 'Tap a picture' : 'Tell'}</button>
        ${picked !== null && html`<div class="dream-big">${picture(picked)}</div>`}</form></div>`
      : html`<p class="center">${tellerName} is dreaming up a story.</p>${cards(false)}`;
  } else if (phase === 'hide') {
    const active = hand && !teller && game.given < game.each;
    body = html`${clue}${active ? html`<div class="split"><div>${cards(true)}</div><div class="sheet side-bar">
        <p>Which of your pictures fits too? ${game.each > 1 ? `${game.given + 1} of ${game.each}` : ''}</p>
        <button class="primary" ${picked === null ? 'disabled' : ''} data-send="${json({ t: 'hide', card: picked })}">${picked === null ? 'Tap a picture' : 'Give this picture'}</button>
        ${picked !== null && html`<div class="dream-big">${picture(picked)}</div>`}</div></div>`
      : html`<p class="center">The others look for pictures.</p>`}${waiting}${!active && cards(false)}`;
  } else {
    const show = phase === 'show';
    const voting = phase === 'vote' && hand && !teller && game.myVote === null;
    const choice = voting && !game.table[local.i]?.mine ? local.i : undefined;
    body = html`${clue}
      <p class="center">${show ? (teller ? 'These were the votes.' : `The picture of ${tellerName} is marked.`) : voting ? `Which picture is from ${tellerName}?` : 'The others vote.'}</p>
      <div class="dreams wide">${game.table.map((card, i) => html`<button class="dream-card ${choice === i || game.myVote === i ? 'chosen' : ''} ${show && card.by === game.teller ? 'right' : ''}"
        ${voting && !card.mine ? '' : 'disabled'} data-set="${json({ i })}">${picture(card.card)}
        ${card.mine && html`<small>Yours</small>`}
        ${show && html`<small>${nameOf(players, card.by)}</small><span class="voters">${Object.entries(game.votes).filter(([, v]) => v === i).map(([id]) => who(players, id))}</span>`}</button>`)}</div>
      ${voting ? html`<div class="row center">${details('.dreams')}</div><div class="dock cta"><button class="primary" ${choice === undefined ? 'disabled' : ''} data-send="${json({ t: 'vote', i: choice })}">${choice === undefined ? 'Tap a picture' : 'Vote'}</button></div>`
      : show ? hand && html`<div class="dock cta"><button class="primary" data-send='{"t":"next"}'>Next round</button></div>` : waiting}`;
  }
  return html`<div class="felt wide-felt"><div class="stats">${stat('Round', game.round)}${stat('Points to win', game.goal)}${phase !== 'over' && steps(['Story', 'Add pictures', 'Vote', 'Points'], ['tell', 'hide', 'vote', 'show'].indexOf(phase))}</div>${body}${phase === 'show' || phase === 'tell' ? points : ''}</div>`;
}

export const mount = (root, { send }) => mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}${g.given}` });
