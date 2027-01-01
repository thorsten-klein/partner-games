// Finds the words and colors in the text of a card. Computer players use them to "see" the picture.
import { createHash } from 'node:crypto';
import { knows } from '../shared/ideas.js';

// A short mark made from the content of a picture. picture-worker.js makes the same one.
export const markOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 10);

const COLORS = {
  red: 'red crimson scarlet burgundy ruby rust rusted blood wine maroon cherry',
  orange: 'orange amber copper ember tangerine terracotta apricot',
  yellow: 'yellow gold golden ochre mustard honey brass sunlit',
  green: 'green emerald jade moss mossy olive sage fern mint',
  blue: 'blue indigo navy sapphire turquoise teal cyan azure cobalt aqua',
  purple: 'violet purple lavender plum lilac amethyst mauve',
  pink: 'pink rose blush peach coral',
  brown: 'brown sepia mahogany walnut bronze chestnut oak tan',
  white: 'white ivory pearl cream silver snow',
  black: 'black ebony charcoal obsidian',
  gray: 'gray grey slate ash smoke pewter iron',
};
const COLOR = new Map(Object.entries(COLORS).flatMap(([name, all]) => all.split(' ').map((word) => [word, name])));

// Words that say nothing about the thing itself.
const EMPTY = new Set(`a an the and or of in on at to by with from into onto over under above below behind beside between through across around against inside outside near
  its his her their it that which whose who while as is are be being been has have one two three four five half way up down off out not no
  tiny small little large big huge giant colossal great long short tall narrow wide round curved solitary single lone several many few other each every some
  old vintage antique victorian ancient weathered worn faded eerie moody ominous mysterious quiet still soft gentle gently slowly softly lost dropped fallen forgotten
  dark bright glowing pale deep warm heavy tarnished ornate textured surface desk surrounded resting lying standing sitting hanging floating holding photo portrait
  toy top end side middle center edge full empty open closed made part piece pieces pair scene subject figure person thing kind place stern brooding
  only where when like very just also then than but for all both front back left right new grand master`.split(/\s+/));
const CUT = new Set('with|on|in|under|from|of|by|at|against|that|whose|which|over|near|behind|beside|inside|above|below|through|across|around|into|as|half|for|full|playing|holding|wearing|hanging|sitting|sleeping|asleep|reading|flying|standing|riding|watching|drinking|carrying|growing|leaning'.split('|'));

const split = (text) => text.toLowerCase().replace(/['’]s?\b/g, '').split(/[^a-zäöü]+/).filter((word) => word.length > 2 && !EMPTY.has(word) && !COLOR.has(word));
// "a frog in a tailcoat" -> "frog"
const head = (phrase) => {
  const words = phrase.split(/\b/);
  const end = words.findIndex((word) => CUT.has(word));
  return split((end < 0 ? phrase : words.slice(0, end).join('')) || phrase).at(-1);
};
const unique = (list) => [...new Set(list.filter(Boolean))];

const line = (text, name) => new RegExp(`^${name}: (.*)$`, 'm').exec(text)?.[1].trim() ?? '';
const things = (text) => text.split('. ')[0].replace(/\.$/, '').split(', ');

export function readCard(text) {
  const title = `${line(text, 'Name')} ${line(text, 'Title')}`;
  const subject = line(text, 'Subject');
  const small = [...things(line(text, 'Extra objects')), ...things(line(text, 'Surprise objects'))];
  // Known words come first. The title names the biggest thing.
  const main = unique([...split(title).filter(knows), ...split(subject).filter(knows), ...split(title)]);
  const colors = line(text, 'Color palette').split('. ')[0].toLowerCase().split(/[^a-z]+/);
  const card = {
    seen: main.slice(0, 8),
    small: unique(small.flatMap((phrase) => [head(phrase), ...split(phrase).filter(knows)])).filter((word) => !main.slice(0, 8).includes(word)),
    colors: unique(colors.map((word) => COLOR.get(word))),
  };
  const [name, de] = [line(text, 'Name'), line(text, 'German')];
  return name ? { name, de, ...card } : card;
}
