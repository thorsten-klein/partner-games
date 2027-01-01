import { html, plain } from '../shared/screen.js';
import { newGame } from '../shared/judge.js';
import { judgeOptions, judgeRules, judgeTell, mountJudge } from '../shared/judge-screen.js';
import { LANGUAGES, homeLanguage } from '../shared/words.js';
import { CARDS } from './cards.js';

export { act, removePlayer, viewFor } from '../shared/judge.js';
export const options = [{ name: 'lang', label: 'Cards', choices: LANGUAGES, preset: homeLanguage }, ...judgeOptions];
export const create = ({ options: { lang, goal, size }, players }) =>
  newGame({ players, ...CARDS[lang], goal: Number(goal ?? 5), size: Number(size ?? 7) });
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.judge && game.phase !== 'over' ? 'Judge' : '');
export const decided = (game, id) => (game.phase === 'play' && game.players.includes(id) && id !== game.judge ? game.done.includes(id) : null);
export { judgeExtras as extras } from '../shared/judge-screen.js';
export const risky = ['hand', 'win']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'judge' && id === game.judge;

export const rules = `<p>Fill the gap with the worst possible answer. For adults with dark humor.</p>
  ${judgeRules('Everyone sees a text with a gap.')}<p>All cards are our own.</p>`;

function gapHtml(answers, i) {
  return html`<u>${answers[i] ? plain(answers[i]) : '\u2003\u2003\u2003'}</u>`;
}

function answerLine(a) {
  return html`<p><u>${plain(a)}</u></p>`;
}

function textPart(part, i, parts, answers) {
  return html`${plain(part)}${i < parts.length - 1 && gapHtml(answers, i)}`;
}

function drawPrompt({ text }, answers) {
  const parts = text.split('_');
  if (parts.length === 1) return html`<p>${plain(text)}</p>${answers.map((a) => answerLine(a))}`;
  return html`<p>${parts.map((part, i) => textPart(part, i, parts, answers))}</p>`;
}

export { judgeStory as story } from '../shared/judge-screen.js';
export const tell = judgeTell(drawPrompt);
export const mount = (root, { send }) => mountJudge(root, { send, drawPrompt });
