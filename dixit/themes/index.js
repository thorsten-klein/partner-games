// The picture sets of Dixit. A new one: make a folder, run tools/cards.js, and add a line here.
import { DREAMS, dream, inDream } from '../../shared/dreams.js';
import { ownPicture } from '../../shared/pack.js';
import { seeDrawing, seeCard } from '../../shared/dream-bot.js';
import { makeTheme } from '../../shared/themes.js';
import dreamland, { marks as dreamlandMarks } from './dreamland/cards.js';

const painted = (theme) => ({
  label: theme.label, count: theme.cards.card.length,
  picture: (n) => theme.picture('card', n), eye: (n) => seeCard(theme.cards.card[n]),
});
// `drawn` is only for older saved games.
const THEMES = {
  dreamland: painted(makeTheme('Painted dreams', 'dixit/themes/dreamland', dreamland, dreamlandMarks)),
  drawn: { count: DREAMS, picture: dream, eye: (n) => seeDrawing(inDream(n)) },
};
export const choices = [...Object.entries(THEMES).filter(([, { label }]) => label).map(([id, { label }]) => [id, label]), ['own', 'My own pictures']];
// Older saved games have no theme.
export const lookOf = ({ own, theme }) => (own ? { ...THEMES.drawn, picture: ownPicture } : THEMES[theme] ?? THEMES.drawn);
