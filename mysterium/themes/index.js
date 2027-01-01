// The picture sets of Mysterium. A new one: make a folder, run tools/cards.js, and add a line here.
// A theme may have only some of the folders. Then the drawn cards take their place.
import { html } from '../../shared/screen.js';
import { DREAMS, dream, inDream } from '../../shared/dreams.js';
import { ownPicture } from '../../shared/pack.js';
import { seeCard, seeDrawing } from '../../shared/dream-bot.js';
import { makeTheme } from '../../shared/themes.js';
import { CARDS } from '../rules.js';
import manor, { marks as manorMarks } from './manor/cards.js';

const FOLDERS = ['character', 'location', 'object'];

const drawn = {
  sizes: CARDS.map((list) => list.length),
  visions: DREAMS,
  picture: dream,
  eye: (n) => seeDrawing(inDream(n)),
  // Persons, places and items
  name: (kind, i) => CARDS[kind][i][1],
  face: (kind, i) => html`<span class="my-face"><i>${CARDS[kind][i][0]}</i>${CARDS[kind][i][1]}</span>`,
  cardEye: (kind, i) => seeDrawing([CARDS[kind][i][0].replaceAll(':', '')]),
};

function faceOf(own, kind, theme, i) {
  if (own(kind)) return html`<span class="my-face photo ${FOLDERS[kind] === 'object' ? 'upright' : ''}">${theme.picture(FOLDERS[kind], i)}${own(kind)[i].name}</span>`;
  return drawn.face(kind, i);
}

function painted(theme) {
  const own = (kind) => theme.cards[FOLDERS[kind]];
  const { vision } = theme.cards;
  return {
    label: theme.label,
    sizes: FOLDERS.map((_, kind) => own(kind)?.length ?? drawn.sizes[kind]),
    visions: vision?.length ?? drawn.visions,
    picture: vision ? (n) => theme.picture('vision', n) : drawn.picture,
    eye: vision ? (n) => seeCard(vision[n]) : drawn.eye,
    name: (kind, i) => own(kind)?.[i].name ?? drawn.name(kind, i),
    face: (kind, i) => faceOf(own, kind, theme, i),
    cardEye: (kind, i) => (own(kind) ? seeCard(own(kind)[i]) : drawn.cardEye(kind, i)),
  };
}

// `drawn` has no label: it is only for older saved games.
const THEMES = {
  manor: painted(makeTheme('The old manor', 'mysterium/themes/manor', manor, manorMarks)),
  drawn,
};
export const choices = [...Object.entries(THEMES).filter(([, { label }]) => label).map(([id, { label }]) => [id, label])];
// Older saved games have no theme.
// Own pictures are only in older saved games, and only as visions. Persons, places and items are painted ones.
const own = { ...THEMES.manor, picture: ownPicture, eye: drawn.eye };

function lookFor(theme, isOwn) {
  if (theme === 'own') return own;
  if (isOwn) return { ...drawn, picture: ownPicture };
  return THEMES[theme] ?? drawn;
}

export const lookOf = ({ own: isOwn, theme }) => lookFor(theme, isOwn);
