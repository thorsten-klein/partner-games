// The screen for games with one judge: Dark Cards.
import { ranking } from './extras.js';
import { RANDOM, goalOf } from './judge.js';
import { html, json, mountScreen, nameOf, plain, stat, steps, who } from './screen.js';

export const judgeRules = (what) => `
  <ol>
    <li>One player is the judge. ${what}</li>
    <li>All others secretly play the funniest card from their hand.</li>
    <li>The cards are mixed and shown. The judge reads them out loud and picks the best.</li>
    <li>Its owner gets a point. Then the next player is the judge.</li>
  </ol>
  <p>Once per game you can swap your whole hand. The first with enough points wins.</p>
  <p><b>With two players</b> there is a third one: Mr. Random. He adds 3 answers from the deck. Is one of them the best? Then he gets the point. He plays in each round, so he needs twice as many points to win.</p>`;

const MR_RANDOM = { id: RANDOM, name: 'Mr. Random' };
const nameFor = (players, id) => (id === RANDOM ? MR_RANDOM.name : nameOf(players, id));

// The best card of each round.
export const judgeStory = (game) => game.phase === 'show' && { id: game.round, prompt: game.prompt, by: game.entries[game.winner].by, cards: game.entries[game.winner].cards };
export const judgeTell = (drawPrompt) => ({ prompt, by, cards }, players) => html`${drawPrompt(prompt, cards)}<small class="${by === RANDOM ? 'bad' : 'good'}">${nameFor(players, by)} +1</small>`;

// Extra help: who leads.
export const judgeExtras = [{
  name: 'points', label: 'Show points so far', button: 'Points so far',
  draw: ({ players, game }) => ranking(game.points, [...players, MR_RANDOM], game.goal, { [RANDOM]: goalOf(game, RANDOM) }),
}];

export const judgeOptions = [
  { name: 'goal', live: (game, value) => { game.goal = Number(value); }, label: 'Points to win', choices: [[5, '5'], [3, '3, short'], [8, '8, long']] },
  { name: 'size', label: 'Cards in your hand', choices: [[7, '7'], [5, '5'], [10, '10']] },
];

function orderMark(picks, card) {
  return html`<b>${picks.indexOf(card) + 1}</b>`;
}

function playedCard(c) {
  return html`<p class="news">${plain(c)}</p>`;
}

function handAnswer(picks, card, toggled, need) {
  return html`<button class="answer ${picks.includes(card) ? 'chosen' : ''}"
                data-put="${json({ picks: toggled(card) })}" aria-pressed="${picks.includes(card)}">
                ${need > 1 && picks.includes(card) && orderMark(picks, card)}${plain(card)}</button>`;
}

function swapButton() {
  return html`<button class="quiet" data-send='{"t":"swap"}'>Swap my whole hand (once per game)</button>`;
}

function playLabel(picks, need) {
  if (picks.length === need) return 'Play';
  if (need > 1) return `Pick ${need} cards in order`;
  return 'Pick a card';
}

function writePanel(judge, game, me, sent, picks, toggled, need) {
  if (judge) return html`<div class="sheet center"><p class="result">You are the judge</p><p>${RANDOM in game.points ? 'The other player picks. Mr. Random adds 3 answers.' : 'The others pick their cards.'}</p></div>`;
  if (!game.hand || !game.players.includes(me)) return html`<p class="center">You can join the next game.</p>`;
  if (sent) return html`<div class="sheet center"><p>You played:</p>${sent.map((c) => playedCard(c))}<p>Wait for the others.</p></div>`;
  return html`<div class="answers">${game.hand.map((card) => handAnswer(picks, card, toggled, need))}</div>
              <div class="dock cta"><button class="primary" data-send="${json({ t: 'hand', cards: picks })}" ${picks.length === need ? '' : 'disabled'}>
                ${playLabel(picks, need)}</button></div>
              ${!game.swapped.includes(me) && swapButton()}`;
}

function roundText(show, players, game, judge, judgeName) {
  if (show) return `${nameFor(players, game.entries[game.winner].by)} gets the point!`;
  if (judge) return 'Read them out loud. Then tap the best one.';
  return `${judgeName} picks the best one.`;
}

function cardsToFill(phase, game, picks) {
  if (phase === 'show') return game.entries[game.winner].cards;
  if (phase === 'play') return picks;
  return [];
}

function judgeTag() {
  return html`<small class="job">:scales: Judge</small>`;
}

const partOf = (n, all) => `${n} of ${all}`;

function playerStat(players, id, game, phase) {
  return html`<span class="stat">${id === RANDOM ? MR_RANDOM.name : who(players, id)} <b>${id === RANDOM ? partOf(game.points[id], goalOf(game, id)) : game.points[id]}</b>${id === game.judge && phase !== 'over' ? judgeTag() : ''}</span>`;
}

function entryName(players, entry) {
  return html`<small>${nameFor(players, entry.by)}</small>`;
}

function nextDock() {
  return html`<div class="dock cta"><button class="primary" data-send='{"t":"next"}'>Next round</button></div>`;
}

// `drawPrompt(prompt, answers)` shows the text, `answers` may fill it.
export function mountJudge(root, { send, drawPrompt }) {
  function render({ me, players, game }, local) {
    const { phase, prompt } = game;
    const judge = me === game.judge;
    const judgeName = nameOf(players, game.judge);
    const seats = [...game.players, ...(RANDOM in game.points ? [RANDOM] : [])];
    const picks = (local.picks ?? []).filter((c) => game.hand?.includes(c));
    const need = prompt.pick;
    const toggled = (card) => (picks.includes(card) ? picks.filter((c) => c !== card) : [...picks.slice(0, need - 1), card]);
    const points = html`<div class="row center">${seats.map((id) => playerStat(players, id, game, phase))}</div>`;
    if (phase === 'over') {
      const winners = seats.filter((id) => game.points[id] >= goalOf(game, id));
      const best = game.points[winners[0]];
      return html`<div class="felt"><div class="sheet center"><p class="result">${winners.map((id) => nameFor(players, id)).join(' and ')} wins!</p><p>${best} points. What a sense of humor.</p></div>${points}</div>`;
    }
    let body;
    if (phase === 'play') {
      const sent = game.mine;
      body = writePanel(judge, game, me, sent, picks, toggled, need);
    } else {
      const show = phase === 'show';
      body = html`<p class="center news">${roundText(show, players, game, judge, judgeName)}</p>
        <div class="answers">${game.entries.map((entry, i) => html`<button class="answer ${show && game.winner === i ? 'chosen' : ''}"
          ${judge && !show ? '' : 'disabled'} data-send="${json({ t: 'win', i })}">${entry.cards.map((c) => html`<span>${plain(c)}</span>`)}
          ${entry.by && entryName(players, entry)}</button>`)}</div>
        ${show && game.players.includes(me) && nextDock()}`;
    }
    const filled = cardsToFill(phase, game, picks);
    return html`<div class="felt wide-felt"><div class="stats">${stat('Round', game.round)}${stat('Points to win', game.goal)}${steps(['Play a card', 'The judge picks', 'Point'], { play: 0, judge: 1 }[phase] ?? 2)}</div>
      <div class="split judge"><div class="prompt">${drawPrompt(prompt, filled)}</div><div class="side-bar">${body}</div></div>${points}</div>`;
  }
  return mountScreen(root, { send, render, keyOf: (g) => `${g.round}${g.phase}` });
}
