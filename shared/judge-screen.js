// The screen for games with one judge: Dark Cards and Meme Cards.
import { ranking } from './extras.js';
import { html, json, mountScreen, nameOf, plain, stat, steps, who } from './screen.js';

export const judgeRules = (what) => `
  <ol>
    <li>One player is the judge. ${what}</li>
    <li>All others secretly play the funniest card from their hand.</li>
    <li>The cards are mixed and shown. The judge reads them out loud and picks the best.</li>
    <li>Its owner gets a point. Then the next player is the judge.</li>
  </ol>
  <p>Once per game you can swap your whole hand. The first with enough points wins.</p>`;

// The best card of each round.
export const judgeStory = (game) => game.phase === 'show' && { id: game.round, prompt: game.prompt, by: game.entries[game.winner].by, cards: game.entries[game.winner].cards };
export const judgeTell = (drawPrompt) => ({ prompt, by, cards }, players) => html`${drawPrompt(prompt, cards)}<small class="good">${nameOf(players, by)} +1</small>`;

// Extra help: who leads.
export const judgeExtras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw: ({ players, game }) => ranking(game.points, players, game.goal),
}];

export const judgeOptions = [
  { name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'Points to win', choices: [[5, '5'], [3, '3, short'], [8, '8, long']] },
  { name: 'size', label: 'Cards in your hand', choices: [[7, '7'], [5, '5'], [10, '10']] },
];

// `drawPrompt(prompt, answers)` shows the text or picture, `answers` may fill it.
export function mountJudge(root, { send, drawPrompt }) {
  function render({ me, players, game }, local) {
    const { phase, prompt } = game;
    const judge = me === game.judge;
    const judgeName = nameOf(players, game.judge);
    const picks = (local.picks ?? []).filter((c) => game.hand?.includes(c));
    const need = prompt.pick;
    const toggled = (card) => (picks.includes(card) ? picks.filter((c) => c !== card) : [...picks.slice(0, need - 1), card]);
    const points = html`<div class="row center">${game.players.map((id) => html`<span class="stat">${who(players, id)} <b>${game.points[id]}</b>${id === game.judge && phase !== 'over' ? html`<small class="job">:scales: Judge</small>` : ''}</span>`)}</div>`;
    if (phase === 'over') {
      const best = Math.max(...Object.values(game.points));
      const winners = game.players.filter((id) => game.points[id] === best);
      return html`<div class="felt"><div class="sheet center"><p class="result">${winners.map((id) => nameOf(players, id)).join(' and ')} wins!</p><p>${best} points. What a sense of humor.</p></div>${points}</div>`;
    }
    let body;
    if (phase === 'play') {
      const sent = game.mine;
      body = judge ? html`<div class="sheet center"><p class="result">You are the judge</p><p>The others pick their cards.</p></div>`
        : !game.hand || !game.players.includes(me) ? html`<p class="center">You can join the next game.</p>`
          : sent ? html`<div class="sheet center"><p>You played:</p>${sent.map((c) => html`<p class="news">${plain(c)}</p>`)}<p>Wait for the others.</p></div>`
            : html`<div class="answers">${game.hand.map((card) => html`<button class="answer ${picks.includes(card) ? 'chosen' : ''}"
                data-put="${json({ picks: toggled(card) })}" aria-pressed="${picks.includes(card)}">
                ${need > 1 && picks.includes(card) && html`<b>${picks.indexOf(card) + 1}</b>`}${plain(card)}</button>`)}</div>
              <div class="dock cta"><button class="primary" data-send="${json({ t: 'hand', cards: picks })}" ${picks.length === need ? '' : 'disabled'}>
                ${picks.length === need ? 'Play' : need > 1 ? `Pick ${need} cards in order` : 'Pick a card'}</button></div>
              ${!game.swapped.includes(me) && html`<button class="quiet" data-send='{"t":"swap"}'>Swap my whole hand (once per game)</button>`}`;
    } else {
      const show = phase === 'show';
      body = html`<p class="center news">${show ? `${nameOf(players, game.entries[game.winner].by)} gets the point!`
        : judge ? 'Read them out loud. Then tap the best one.' : `${judgeName} picks the best one.`}</p>
        <div class="answers">${game.entries.map((entry, i) => html`<button class="answer ${show && game.winner === i ? 'chosen' : ''}"
          ${judge && !show ? '' : 'disabled'} data-send="${json({ t: 'win', i })}">${entry.cards.map((c) => html`<span>${plain(c)}</span>`)}
          ${entry.by && html`<small>${nameOf(players, entry.by)}</small>`}</button>`)}</div>
        ${show && game.players.includes(me) && html`<div class="dock cta"><button class="primary" data-send='{"t":"next"}'>Next round</button></div>`}`;
    }
    const filled = phase === 'show' ? game.entries[game.winner].cards : phase === 'play' ? picks : [];
    return html`<div class="felt wide-felt"><div class="stats">${stat('Round', game.round)}${stat('Points to win', game.goal)}${steps(['Play a card', 'The judge picks', 'Point'], { play: 0, judge: 1 }[phase] ?? 2)}</div>
      <div class="split judge"><div class="prompt">${drawPrompt(prompt, filled)}</div><div class="side-bar">${body}</div></div>${points}</div>`;
  }
  return mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}` });
}
