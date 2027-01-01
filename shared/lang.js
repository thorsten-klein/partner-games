// The language of this device. The code is written in English. For German, each text
// is looked up in shared/de/. Gaps are {0}, {1} ... A text without an entry stays English.
import { DE } from './de/index.js';

export const LANGUAGES = [['en', 'English'], ['de', 'Deutsch']];

const store = globalThis.document && localStorage; // not there in the tests
const saved = store?.getItem?.('lang');
const device = globalThis.navigator?.language ?? 'en';

function firstLang() {
  if (['en', 'de'].includes(saved)) return saved;
  if (store && device.startsWith('de')) return 'de';
  return 'en';
}

export const lang = firstLang();
export const setLang = (next) => { store.setItem('lang', next); location.reload(); };

const words = lang === 'de' ? DE : new Map();
export const missing = new Set(); // for the tests

// Texts with gaps, for sentences that are put together before they get here.
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
let patterns = null;
const makePatterns = () => [...words].filter(([key]) => /\{\d\}/.test(key) && /\p{L}{2}/u.test(key.replace(/\{\d\}/g, ''))).map(([key, value]) => {
  const order = [...key.matchAll(/\{(\d)\}/g)].map((m) => m[1]);
  return { test: new RegExp(`^${key.split(/\{\d\}/).map(escape).join('(.+?)')}$`, 's'), order, value, size: key.length };
}).sort((a, b) => b.size - a.size);

// Names of players stay as they are, even if a name is also a word, like "Hunter".
const names = new Set();
export function keepNames(players) {
  for (const { name } of players) {
    if (!name || names.has(name)) continue;
    names.add(name);
    known.clear();
  }
}

// German names that come with a set of cards: [English, German]
export function addWords(list) {
  if (lang !== 'de') return;
  for (const [en, de] of list) if (!words.has(en)) words.set(en, de);
  known.clear();
}

// Returns undefined if there is no German text.
const known = new Map();

function find(key) {
  if (!known.has(key)) {
    if (known.size > 5000) known.clear();
    known.set(key, words.get(key) ?? match(key));
    if (known.get(key) === undefined) missing.add(key);
  }
  return known.get(key);
}

function match(key) {
  patterns ??= makePatterns();
  for (const { test, order, value } of patterns) {
    const found = test.exec(key);
    // A word in “quotes” is a word card or was written by a player.
    if (found) return value.replace(/(„?)\{(\d)\}/g, (_, quote, n) => { const part = found[1 + order.indexOf(n)] ?? ''; return quote + (quote ? part : tr(part)); });
  }
  return undefined;
}

export function tr(text) {
  if (lang === 'en' || typeof text !== 'string' || !/\p{L}{2}/u.test(text)) return text;
  const key = text.trim().replace(/\s+/g, ' ');
  if (names.has(key)) return text;
  const found = find(key);
  return found === undefined ? text : text.replace(text.trim(), () => found);
}

// ---- Texts with tags ----

// A gap in a page is a number between two of these signs. No text has them.
export const MARK = '\uE000';
const GAP = /\uE000(\d+)\uE000/g;
const PIECES = /(<(?!\/?(?:b|i|u|em|strong|code)>)[^<>]*>)/; // these small tags stay inside of a sentence
const SPOKEN = /(\s(?:aria-label|title|placeholder|alt)=")([^"]*)(")/g;

// Changes each text of a page part. Gaps get new numbers from 0, `put` gives the text back.
export function eachText(page, change) {
  const one = (text) => {
    if (!/\p{L}{2}/u.test(text.replace(/<[^<>]*>/g, ''))) return text;
    const gaps = [];
    const key = text.replace(GAP, (all) => `{${gaps.push(all) - 1}}`).trim().replace(/\s+/g, ' ');
    const next = change(key);
    if (next === undefined) return text;
    const before = text.slice(0, text.length - text.trimStart().length);
    const after = text.slice(text.trimEnd().length);
    return before + next.replace(/\{(\d)\}/g, (_, n) => gaps[n] ?? '') + after;
  };
  return page.split(PIECES).map((piece, i) => (i % 2 ? piece.replace(SPOKEN, (_, a, text, b) => a + one(text) + b) : one(piece))).join('');
}
export const translatePage = (page) => (lang === 'en' ? page : eachText(page, find));

// Splits a template into fixed texts and the numbers of its values.
export function translateParts(parts) {
  const page = parts.map((part, i) => (i ? MARK + (i - 1) + MARK + part : part)).join('');
  return translatePage(page).split(GAP).map((piece, i) => (i % 2 ? Number(piece) : piece));
}
