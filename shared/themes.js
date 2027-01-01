// Sets of pictures, like mysterium/themes/manor/. Each kind of card has its own folder there.
// tools/cards.js makes the pictures and the list of the cards.
import { html, raw } from './screen.js';
import { addWords } from './lang.js';

const number = (n) => String(n + 1).padStart(3, '0');

function themeFile(folder, kind, n) {
  return `${folder}/${kind}/${number(n)}.webp`;
}

export function makeTheme(label, folder, cards) {
  for (const kind of Object.values(cards)) addWords(kind.filter((card) => card.de).map((card) => [card.name, card.de]));
  return {
    label,
    cards,
    picture: (kind, n) => html`<img class="dream own-picture" alt="Picture ${n + 1}" draggable="false" src="${raw(themeFile(folder, kind, n))}">`,
  };
}
