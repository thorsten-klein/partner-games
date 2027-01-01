// A wooden shelf with the boxes of all games, and some small things on top of it.
import { tr } from './lang.js';
import { el } from './ui.js';

const THINGS = ['plant', 'dice', 'books', 'cat', 'hourglass', 'meeple', 'mug', 'cup', 'lamp'];

// A box that stands in the shelf. Its side and lid are parts of the cover.
function box(info, className, ...front) {
  const part = (name) => { const node = el('i', { className: name }); node.style.backgroundImage = `url("${info.logo}")`; return node; };
  return el('span', { className: `shelf-box ${className}` }, part('lid'), part('side'), ...front);
}

const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// `search` is the field above the shelf. It hides all games without these words.
// `place(info, ...content)` gives the node of one game, like a button or a list item.
export function shelf(list, games, place, note, search) {
  const sorted = [...games].sort((a, b) => tr(a.name).localeCompare(tr(b.name)));
  const things = el('div', { className: 'shelf-top', ariaHidden: 'true' }, ...THINGS.map((name) => el('img', { src: `./shared/shelf/${name}.webp`, alt: '' })));
  list.replaceChildren(...sorted.map((info) => place(info,
    // The cover, and next to it a wider box with the text.
    el('span', { className: 'shelf-room' },
      box(info, 'cover', el('img', { src: info.logo, alt: '' })),
      box(info, 'info', el('span', { className: 'shelf-text' }, el('b', { textContent: info.name }), el('span', { textContent: info.text }), el('small', { textContent: note(info) })))),
    el('span', { className: 'shelf-board' }))));
  list.classList.add('shelf');
  const none = el('p', { className: 'shelf-none', textContent: 'No game found.', role: 'status' });
  const filter = () => {
    const words = plain(search.value).split(/\s+/).filter(Boolean);
    sorted.forEach((info, i) => {
      const text = plain([info.name, tr(info.name), tr(info.text)].join(' '));
      list.children[i].hidden = !words.every((word) => text.includes(word));
    });
    none.hidden = sorted.some((_, i) => !list.children[i].hidden);
    list.hidden = !none.hidden;
  };
  search.oninput = filter;
  filter();
  return el('div', { className: 'shelf-case' }, things, list, none);
}

export const searchField = () => {
  const field = el('input', { type: 'search', className: 'game-search', placeholder: 'Search games', autocomplete: 'off', enterKeyHint: 'search' });
  field.setAttribute('aria-label', tr('Search games'));
  return field;
};
