// A wooden shelf with the boxes of all games, and some small things on top of it.
import { el } from './ui.js';

const THINGS = ['plant', 'dice', 'books', 'cat', 'hourglass', 'meeple', 'mug', 'cup', 'lamp'];

// A box that stands in the shelf. Its side and lid are parts of the cover.
function box(info, className, ...front) {
  const part = (name) => { const node = el('i', { className: name }); node.style.backgroundImage = `url("${info.logo}")`; return node; };
  return el('span', { className: `shelf-box ${className}` }, part('lid'), part('side'), ...front);
}

// `place(info, ...content)` gives the node of one game, like a button or a list item.
export function shelf(list, games, place, note) {
  const things = el('div', { className: 'shelf-top', ariaHidden: 'true' }, ...THINGS.map((name) => el('img', { src: `./shared/shelf/${name}.webp`, alt: '' })));
  list.replaceChildren(...games.map((info) => place(info,
    // The cover, and next to it a wider box with the text.
    el('span', { className: 'shelf-room' },
      box(info, 'cover', el('img', { src: info.logo, alt: '' })),
      box(info, 'info', el('span', { className: 'shelf-text' }, el('b', { textContent: info.name }), el('span', { textContent: info.text }), el('small', { textContent: note(info) })))),
    el('span', { className: 'shelf-board' }))));
  list.classList.add('shelf');
  return el('div', { className: 'shelf-case' }, things, list);
}
