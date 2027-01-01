// The common knowledge of computer players: finds clues, and reads them.
import { IDEAS_DE } from './ideas-de.js';
import { IDEAS } from './ideas-list.js';
import { WORDS } from './words.js';

const plain = (word) => String(word).toLocaleLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
  .normalize('NFD').replace(/[^a-z0-9]/g, '');

// German names in the list are written without umlauts. People should see the right ones.
const UMLAUTS = {
  Heiss: 'Heiß', Ruessel: 'Rüssel', Gruen: 'Grün', Weiss: 'Weiß', Suess: 'Süß', Gewuerz: 'Gewürz', Fruehstueck: 'Frühstück', Getraenk: 'Getränk',
  Tuer: 'Tür', Naehen: 'Nähen', Glueck: 'Glück', Koeniglich: 'Königlich', Maerchen: 'Märchen', Buero: 'Büro', Raetsel: 'Rätsel', Schluessel: 'Schlüssel',
  Hoch: 'Hoch', Gross: 'Groß', Glaenzend: 'Glänzend', Geraeusch: 'Geräusch', Muell: 'Müll', Behaelter: 'Behälter', Bruecke: 'Brücke', Fussball: 'Fußball',
  Koerper: 'Körper', Fuss: 'Fuß', Moebel: 'Möbel', Gemuese: 'Gemüse', Boese: 'Böse', Gefaengnis: 'Gefängnis',
};
const LIST = IDEAS.trim().split('\n').map((line) => {
  const [names, members] = line.split(': ');
  const [en, de] = names.split('/');
  return { en, de, set: new Set(members.split(' ')), more: new Set() };
});
for (const line of IDEAS_DE.trim().split('\n')) {
  const [de, members] = line.split(': ');
  let idea = LIST.find((x) => plain(x.de) === plain(de));
  if (!idea) { idea = { en: null, de, set: new Set(), more: new Set() }; LIST.push(idea); }
  for (const word of members.split(' ')) idea.more.add(plain(word));
}
for (const idea of LIST) {
  idea.weight = 1 / Math.sqrt(idea.set.size + idea.more.size / 2 + 3);
  idea.de = UMLAUTS[idea.de] ?? idea.de;
}

const names = new Map(); // any spelling -> name in the list
for (const { set } of LIST) for (const name of set) names.set(plain(name), name);
// The English words in German, in the same order. Only these two are missing.
const english = WORDS.en.filter((w) => !['King', 'Nurse'].includes(w));
const IN_GERMAN = `
Gitarre Sumpf Eingang Film Plastik Spiegel Sturm Brücke Kerze Pirat Motor Garten Schatten
Krone Wüste Knopf Wal Uhr Brief Vulkan Kissen Hammer Zirkus Honig Rakete Maske Insel Nadel
Donner Burg Arzt Feder Magnet Pfeffer Roboter Seide Tunnel Geige Fenster Anker Korb Kamera
Diamant Elefant Wald Gespenst Krankenhaus Eisen Dschungel Küche Leiter Markt Nacht Ozean
Klavier Königin Fluss Schule Turm Regenschirm Dorf Winter Yacht Zebra Apfel Ballon Kanone
Drache Adler Fabrik Glas Hotel Eis Jacke Ritter Zitrone Museum Nest Orange Reisepass
Steinbruch Regenbogen Salz Theater Uniform Vampir Rad Brot Kaktus Zahnarzt Ägypten Feuer
Riese Hafen Tinte Jazz Känguru Bibliothek Mond Zeitung Oper Tasche Radio Spinne Lehrer
Butter Schach Tanz Echo Bauernhof Gold Helm Insekt Richter Lampe Medizin Nudel Ofen Papier
Seil Schnee Zug Urlaub Hochzeit Flughafen Batterie Kaffee Detektiv Erdbeben Festival
Schwerkraft Horizont Erfindung Kuss Blitz Berg Olympia Gefängnis Rennen Satellit Tattoo
Tiger Baum Zauberer Friseur Käse Trommel Mode Großmutter Jäger Lotterie Marmor Parade
Puzzle Rezept Matrose Seife Statue Zucker Schwert Taxi Tempel Zelt Vertrag Wein Wolf Wecker
Bäckerei Bart Höhle Kette Vorhang Traum Fossil Leder Leuchtturm Öl Parfüm Pyramide Sand
Geheimnis Dampf Bühne Teleskop Thron Pokal Tresor Wolle`.trim().split(/\s+/);
IN_GERMAN.forEach((word, i) => names.set(plain(word), english[i].toLowerCase()));
WORDS.en.forEach((word) => names.set(plain(word), word.toLowerCase()));

// Ideas that share many things, like "Ship" and "Water".
const nearby = new Map();

function near(i) {
  if (!nearby.has(i)) {
    const all = (x) => [...x.set, ...x.more];
    const mine = new Set(all(LIST[i]));
    nearby.set(i, LIST.flatMap((other, j) => {
      const theirs = all(other);
      const share = theirs.filter((w) => mine.has(w)).length / Math.min(mine.size, theirs.length);
      return j !== i && share >= 0.25 ? [[j, share]] : [];
    }));
  }
  return nearby.get(i);
}

const cache = new Map();
// The ideas behind a word: Map(idea -> strength), or null if nobody ever heard of it.
export function meaning(word) {
  const key = plain(word);
  if (!cache.has(key)) cache.set(key, look(key));
  return cache.get(key);
}

function look(key) {
  const found = new Map();
  if (!key) return null;
  const add = (i, power) => found.set(i, Math.max(found.get(i) ?? 0, power));
  LIST.forEach((idea, i) => {
    if (![idea.en, idea.de].some((n) => n && plain(n) === key)) return;
    add(i, 3 * idea.weight);
    for (const [j, share] of near(i)) add(j, share * LIST[j].weight);
  });
  const name = names.get(key) ?? names.get(key.replace(/(s|en|e|n)$/, ''));
  LIST.forEach((idea, i) => { if (idea.set.has(name) || idea.more.has(key)) add(i, idea.weight); });
  if (found.size) return found;
  // "Rainforest" still sounds like "forest".
  if (key.length > 4) {
    const all = [...names.keys(), ...LIST.flatMap((x) => [x.en, x.de]).filter(Boolean).map(plain)];
    const part = all.filter((n) => n.length > 3 && n !== key && (key.includes(n) || n.includes(key))).sort((a, b) => b.length - a.length)[0];
    if (part) return look(part);
  }
  return null;
}

// How well two words fit together. 0 is not at all. Above 0.5 is a good match.
const pairs = new Map();
export function closeness(a, b) {
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  if (!pairs.has(key)) {
    if (pairs.size > 200000) pairs.clear();
    pairs.set(key, compare(a, b));
  }
  return pairs.get(key);
}

function compare(a, b) {
  const [x, y] = [meaning(a), meaning(b)];
  if (!x || !y) return 0;
  let sum = 0;
  for (const [idea, power] of x) if (y.has(idea)) sum += power * y.get(idea) * 6;
  return Math.min(2, sum);
}

// All words that a computer player may write as a clue.
const lists = {};
export function vocabulary(lang) {
  lists[lang] ??= [...new Set([...LIST.map((idea) => idea[lang]), ...(lang === 'de' ? IN_GERMAN : WORDS[lang])])].filter((w) => w && /^\p{L}+$/u.test(w));
  return lists[lang];
}

// "de" or "en": the list that knows more of these words.
const known = { en: new Set(vocabulary('en').map(plain)), de: new Set([...vocabulary('de'), ...WORDS.de].map(plain)) };
export function languageOf(words) {
  const count = (lang) => words.filter((w) => known[lang].has(plain(w))).length;
  return count('de') > count('en') ? 'de' : 'en';
}

// Is this word in one of the lists?
export const knows = (word) => { const key = plain(word); return names.has(key) || names.has(key.replace(/(s|en|e|n)$/, '')) || LIST.some((idea) => [idea.en, idea.de].some((n) => n && plain(n) === key)); };

// The best match between a free text and some words.
export function fit(text, words) {
  const parts = String(text).split(/[^\p{L}]+/u).filter((w) => w.length > 2);
  return parts.reduce((sum, part) => sum + Math.max(0, ...words.map((w) => closeness(part, w))), 0);
}
