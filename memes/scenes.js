// Funny little scenes. Each part: picture, x, y, size, turn. The view is 100 x 75.
import { html, pictureAt } from '../shared/screen.js';

const scene = (sky, ground, ...parts) => ({ sky, ground, parts });
export const SCENES = [
  scene('#ffb070', '#b5522b', ['fire', 18, 58, 34], ['fire', 84, 56, 38], ['dog', 50, 50, 34], ['coffee', 68, 62, 13]),
  scene('#bfe3ff', '#8ccf7e', ['cat', 32, 48, 36], ['cucumber', 70, 62, 22, 30], ['bang', 48, 18, 16]),
  scene('#d9ccff', '#8f7bd1', ['zombie', 50, 44, 48], ['mobile', 68, 48, 14], ['alarmclock', 18, 24, 20]),
  scene('#ffe08a', '#e0a93a', ['rooster', 30, 50, 36], ['meat', 70, 54, 30], ['broken', 52, 20, 14]),
  scene('#a7d8f0', '#4c87b0', ['shark', 60, 54, 44], ['diver', 24, 46, 24], ['music', 40, 16, 12]),
  scene('#cfe8d5', '#6fa37c', ['clown', 50, 40, 46], ['briefcase', 70, 62, 20], ['chart', 18, 24, 20]),
  scene('#2c3354', '#171b30', ['ghost', 34, 42, 38], ['sofa', 66, 56, 40], ['popcorn', 46, 60, 14]),
  scene('#ffd0dc', '#e58aa4', ['bride', 34, 46, 40], ['groom', 60, 46, 40], ['runner', 88, 56, 22]),
  scene('#cdefff', '#f4f9ff', ['penguin', 28, 50, 28], ['penguin', 50, 50, 28], ['flamingo', 74, 46, 38]),
  scene('#e9e2d0', '#b8a47e', ['baby', 50, 38, 42], ['laptop', 50, 62, 28], ['coffee', 78, 60, 14]),
  scene('#aee3ff', '#7ec46f', ['snail', 26, 58, 26], ['racecar', 70, 56, 36], ['finish', 88, 22, 18], ['wind', 48, 58, 12]),
  scene('#ffe9b8', '#d9a86c', ['dino', 36, 42, 50], ['broom', 66, 52, 26], ['cutlery', 84, 60, 16]),
  scene('#c9f0e4', '#68b59b', ['yogi', 50, 46, 40], ['fire', 16, 52, 24], ['tornado', 84, 40, 36], ['bee', 32, 20, 10]),
  scene('#3a2b52', '#231a35', ['vampire', 40, 44, 44], ['garlic', 70, 58, 20], ['pizza', 84, 58, 18]),
  scene('#ffd3a8', '#c98a56', ['dog', 28, 54, 34], ['piano', 66, 56, 34], ['music', 50, 18, 16]),
  scene('#cbe2ff', '#7c98c4', ['robot', 34, 44, 40], ['rose', 54, 56, 16], ['basket', 78, 56, 26], ['love', 60, 20, 12]),
  scene('#e4f7c5', '#9cc65a', ['sheep', 20, 52, 26], ['sheep', 42, 52, 26], ['wolf', 64, 50, 28], ['sheep', 86, 52, 26]),
  scene('#ffc4c4', '#d06a6a', ['granny', 40, 44, 42], ['lifter', 76, 46, 34], ['yarn', 20, 64, 14]),
  scene('#b9e6ff', '#e9d59a', ['crab', 50, 58, 28], ['sunglasses', 50, 48, 14], ['wave', 14, 56, 30], ['cocktail', 78, 58, 18]),
  scene('#d8d8e4', '#9a9ab0', ['noseemonkey', 22, 46, 30], ['nohearmonkey', 50, 46, 30], ['nospeakmonkey', 78, 46, 30]),
  scene('#ffe3f1', '#f0a5c8', ['cake', 50, 54, 36], ['cat', 50, 26, 22], ['balloon', 14, 30, 20], ['balloon', 88, 26, 20]),
  scene('#16324f', '#0c1d30', ['astronaut', 40, 44, 38], ['earth', 82, 20, 24], ['key', 66, 40, 11], ['question', 58, 16, 14]),
  scene('#f3ead9', '#caa97a', ['rabbit', 34, 54, 26], ['wheel', 70, 42, 46], ['briefcase', 22, 66, 12]),
  scene('#ccf2ff', '#6cc0d8', ['duck', 30, 54, 30], ['bathtub', 62, 56, 44], ['police', 88, 44, 24]),
  scene('#ffdf9e', '#c57f3f', ['cactus', 24, 46, 40], ['hugger', 54, 44, 34], ['plaster', 78, 40, 16], ['plaster', 70, 60, 14]),
  scene('#e8ddff', '#a78fd6', ['wizard', 36, 44, 42], ['frog', 70, 58, 24], ['ring', 70, 40, 11], ['sparkle', 56, 26, 16]),
  scene('#d2f5d0', '#7bb871', ['sloth', 44, 44, 40], ['trophy', 78, 52, 26], ['sleep', 64, 20, 14]),
  scene('#ffcfa6', '#a8623b', ['burger', 50, 50, 44], ['ant', 18, 64, 11], ['ant', 28, 66, 11], ['ant', 80, 66, 11]),
  scene('#bcd3ff', '#5d78b4', ['toilet', 50, 50, 38], ['crown', 50, 20, 20], ['guard', 18, 48, 32], ['guard', 82, 48, 32]),
  scene('#f7f0b8', '#cdbb48', ['cow', 38, 46, 40], ['ufo', 72, 18, 32], ['hand', 60, 50, 14]),
];

export const drawScene = ({ sky, ground, parts }) => html`<svg viewBox="0 0 100 75" role="img" aria-label="Meme picture">
  <rect width="100" height="75" fill="${sky}"/><path d="M0 60q25-7 50-2t50-2v19H0z" fill="${ground}"/>
  ${parts.map((part) => pictureAt(...part))}</svg>`;
