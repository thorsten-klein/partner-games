// Finds all texts in the code that people can read. Only for the tests.
import { readFileSync } from 'node:fs';
import { eachText } from './lang.js';
function scan(src) {
  const out = []; let i = 0;
  const str = (q) => { let s = ''; i++; while (src[i] !== q) { if (src[i] === '\\') { i++; s += src[i] === 'n' ? '\n' : src[i] === 'u' ? String.fromCharCode(parseInt(src.slice(i + 1, (i += 4) + 1), 16)) : src[i]; } else s += src[i]; i++; } i++; return s; };
  const tpl = (tag) => { const parts = ['']; i++; while (src[i] !== '`') { if (src[i] === '\\') { parts[parts.length - 1] += src[i + 1]; i += 2; } else if (src.startsWith('${', i)) { i += 2; code('}'); parts.push(''); } else parts[parts.length - 1] += src[i++]; } i++; out.push({ tag, parts }); };
  const code = (end) => { let depth = 0; while (i < src.length) { const c = src[i];
    if (end && c === end && !depth) { i++; return; }
    if (c === '{') depth++; if (c === '}') depth--;
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; }
    if (c === '/' && /[=(,:[!&|?{};>]\s*$/.test(src.slice(Math.max(0, i - 6), i))) { i++; let cls = false; while (src[i] !== '/' || cls) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; continue; }
    if (c === "'" || c === '"') { const s = str(c); out.push({ s }); continue; }
    if (c === '`') { tpl(/(\w+)\s*$/.exec(src.slice(Math.max(0, i - 12), i))?.[1] === 'html' ? 'html' : ''); continue; }
    i++; } };
  code(null); return out;
}
export function textsOf(file) {
  const keys = new Set();
  const page = (p) => eachText(p, (k) => { keys.add(k); });
  if (file.endsWith('.html')) { page(readFileSync(file, 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/g, '')); return keys; }
  for (const { s, parts } of scan(readFileSync(file, 'utf8'))) {
    if (s !== undefined) { if (/^[A-Z“"].*\p{L}/u.test(s) || /\p{L}+ .*\p{L}/u.test(s)) page(s); continue; }
    page(parts.map((p, i) => (i ? `\u0001${i - 1}\u0001${p}` : p)).join(''));
  }
  return keys;
}
