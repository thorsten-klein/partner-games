import { html, plain } from '../shared/screen.js';
import { act, newGame, removePlayer, viewFor } from '../shared/judge.js';
import { judgeOptions, judgeRules, judgeStory, judgeTell, mountJudge } from '../shared/judge-screen.js';
import { LANGUAGES, homeLanguage } from '../shared/words.js';
import { CAPTIONS } from './captions.js';
import { SCENES, drawScene } from './scenes.js';

export { act, removePlayer, viewFor };
export const options = [{ name: 'lang', label: 'Cards', choices: LANGUAGES, preset: homeLanguage }, ...judgeOptions];
export const create = ({ options: { lang, goal, size }, players }) => newGame({
  players, prompts: SCENES.map((_, scene) => ({ scene, pick: 1 })), answers: CAPTIONS[lang], goal: Number(goal ?? 5), size: Number(size ?? 7),
});
export const isOver = (game) => game.phase === 'over';
export const plays = (game, id) => game.players.includes(id);
export const tag = (game, id) => (id === game.judge && game.phase !== 'over' ? 'Judge' : '');
export const decided = (game, id) => (game.phase === 'play' && game.players.includes(id) && id !== game.judge ? game.done.includes(id) : null);
export { judgeExtras as extras } from '../shared/judge-screen.js';
export const risky = ['hand', 'win']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'judge' && id === game.judge;

export const rules = `<p>Find the funniest line for the picture.</p>
  ${judgeRules('Everyone sees a picture.')}<p>Pictures and lines are our own.</p>`;

const drawPrompt = ({ scene }, answers) => html`<figure class="meme">${drawScene(SCENES[scene])}
  <figcaption>${plain(answers[0] ?? '…')}</figcaption></figure>`;

export const story = judgeStory;
export const tell = judgeTell(drawPrompt);
export const mount = (root, { send }) => mountJudge(root, { send, drawPrompt });
