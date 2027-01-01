// A wooden shelf with the boxes of all games, and some small things on top of it.
import { el } from './ui.js';

const THINGS = ['plant', 'dice', 'books', 'cat', 'hourglass', 'meeple', 'mug', 'cup', 'lamp'];

// The box of a game: the cover in front, and a dark side and lid from the same picture.
function gameBox(info) {
  const part = (name) => { const node = el('i', { className: name }); node.style.backgroundImage = `url("${info.logo}")`; return node; };
  return el('span', { className: 'game-box' }, part('lid'), part('side'), el('img', { src: info.logo, alt: '' }));
}

// `place(info, ...content)` gives the node of one game, like a button or a list item.
export function shelf(list, games, place, note) {
  const things = el('div', { className: 'shelf-top', ariaHidden: 'true' }, ...THINGS.map((name) => el('img', { src: `./shared/shelf/${name}.webp`, alt: '' })));
  list.replaceChildren(...games.map((info) => place(info,
    el('span', { className: 'shelf-room' }, gameBox(info)),
    el('span', { className: 'shelf-tag' }, el('b', { textContent: info.name }), el('span', { textContent: info.text }), el('small', { textContent: note(info) })))));
  list.classList.add('shelf');
  return el('div', { className: 'shelf-case' }, things, list);
}
