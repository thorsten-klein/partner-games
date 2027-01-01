// Finds all texts in the code that people can read. Only for the tests.
import { readFileSync } from 'node:fs';
import { MARK, eachText } from './lang.js';

// Reads the code sign by sign. Gives all strings as { s } and all templates as { tag, parts }.
class Scanner {
  found = [];
  #src;
  #at = 0;

  constructor(src) { this.#src = src; }

  get #sign() { return this.#src[this.#at]; }

  // The sign behind a backslash.
  #escaped() {
    this.#at += 1;
    if (this.#sign === 'n') return '\n';
    if (this.#sign !== 'u') return this.#sign;
    const code = this.#src.slice(this.#at + 1, this.#at + 5);
    this.#at += 4;
    return String.fromCodePoint(Number.parseInt(code, 16));
  }

  #string(quote) {
    let s = '';
    this.#at += 1;
    while (this.#sign !== quote) {
      s += this.#sign === '\\' ? this.#escaped() : this.#sign;
      this.#at += 1;
    }
    this.#at += 1;
    this.found.push({ s });
  }

  #template(tag) {
    const parts = [''];
    this.#at += 1;
    while (this.#sign !== '`') {
      if (this.#src.startsWith('${', this.#at)) {
        this.#at += 2;
        this.code('}');
        parts.push('');
        continue;
      }
      if (this.#sign === '\\') this.#at += 1;
      parts[parts.length - 1] += this.#sign;
      this.#at += 1;
    }
    this.#at += 1;
    this.found.push({ tag, parts });
  }

  #regex() {
    let inClass = false;
    this.#at += 1;
    while (this.#sign !== '/' || inClass) {
      if (this.#sign === '\\') this.#at += 1;
      else if (this.#sign === '[') inClass = true;
      else if (this.#sign === ']') inClass = false;
      this.#at += 1;
    }
    this.#at += 1;
  }

  // Goes behind this text, or to the end.
  #skipTo(text) {
    const end = this.#src.indexOf(text, this.#at);
    this.#at = end < 0 ? this.#src.length : end + text.length;
  }

  // The last signs before this place, without spaces.
  #before(size) { return this.#src.slice(Math.max(0, this.#at - size), this.#at).trimEnd(); }

  // Steps over a comment, a string, a template or a regular expression. False if there is none.
  #special() {
    if (this.#src.startsWith('//', this.#at)) this.#skipTo('\n');
    else if (this.#src.startsWith('/*', this.#at)) this.#skipTo('*/');
    else if (this.#sign === '/' && /[=(,:[!&|?{};>]$/.test(this.#before(6))) this.#regex();
    else if (this.#sign === "'" || this.#sign === '"') this.#string(this.#sign);
    else if (this.#sign === '`') this.#template(this.#before(12).endsWith('html') ? 'html' : '');
    else return false;
    return true;
  }

  code(end) {
    let depth = 0;
    while (this.#at < this.#src.length) {
      const atEnd = this.#sign === end && !depth;
      if (!atEnd && this.#special()) continue;
      if (this.#sign === '{') depth += 1;
      if (this.#sign === '}') depth -= 1;
      this.#at += 1;
      if (atEnd) return;
    }
  }
}

function scan(src) {
  const scanner = new Scanner(src);
  scanner.code(null);
  return scanner.found;
}

// A sentence starts with a big letter, or it has more than one word.
function isText(s) {
  if (/^[A-Z“"]/.test(s) && /\p{L}/u.test(s.slice(1))) return true;
  const space = s.search(/\p{L} /u);
  return space >= 0 && /\p{L}/u.test(s.slice(space + 2));
}

export function textsOf(file) {
  const keys = new Set();
  const page = (text) => eachText(text, (key) => { keys.add(key); });
  const src = readFileSync(file, 'utf8');
  if (file.endsWith('.html')) {
    page(src.replace(/<(script|style)[\s\S]*?<\/\1>/g, ''));
    return keys;
  }
  for (const { s, parts } of scan(src)) {
    if (parts) page(parts.map((part, i) => (i ? MARK + (i - 1) + MARK + part : part)).join(''));
    else if (isText(s)) page(s);
  }
  return keys;
}
