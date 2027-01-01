// Sets of pictures, like mysterium/themes/manor/. Each kind of card has its own folder there.
// tools/cards.js makes the pictures and the list of the cards.
import { html, raw } from './screen.js';
import { addWords } from './lang.js';

const number = (n) => String(n + 1).padStart(3, '0');

// The mark comes from the content of the picture. So a new picture has a new address, see picture-worker.js.
function themeFile(folder, kind, n, marks) {
  return `${folder}/${kind}/${number(n)}.webp?${marks[kind][n]}`;
}

export function makeTheme(label, folder, cards, marks) {
  for (const kind of Object.values(cards)) addWords(kind.filter((card) => card.de).map((card) => [card.name, card.de]));
  return {
    label,
    cards,
    picture: (kind, n) => html`<img class="dream own-picture" alt="Picture ${n + 1}" draggable="false" src="${raw(themeFile(folder, kind, n, marks))}">`,
  };
}
