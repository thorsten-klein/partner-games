// Makes the cards of a theme. Each card is a picture and a text with the same name: vision/001.webp, vision/001.txt
//   node tools/cards.js mysterium/themes/manor                   reads the texts and pictures again and writes cards.js
//   node tools/cards.js mysterium/themes/manor <folder> [texts]  first converts all pictures like vision-001.jpg in the folder
// The pictures keep their full size. To convert them you need ImageMagick.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { markOf, readCard } from './words.js';

const run = promisify(execFile);
const [theme, from, texts = from && join(from, '.prompts/done')] = process.argv.slice(2);
if (!theme) throw new Error('Which theme? For example mysterium/themes/manor');

const folders = (dir) => readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

// The new text stays as it is, but without the files of this computer. Names that are already there stay, too.
function cleanText(text, old) {
  const names = old.split('\n').filter((line) => /^(Name|German): /.test(line));
  const lines = text.trim().split('\n').filter((line) => !/^(Style Reference|Output|Name|German): /.test(line));
  return `${[lines[0], ...names, ...lines.slice(1)].join('\n')}\n`;
}

if (from) {
  const pictures = [from, ...folders(from).filter((name) => name !== 'bak' && !name.startsWith('.')).map((name) => join(from, name))]
    .flatMap((dir) => readdirSync(dir).filter((file) => /^[a-z]+-\d+\.(jpe?g|png|webp)$/.test(file)).map((file) => join(dir, file)));
  const convert = async (file) => {
    const id = basename(file).replace(/\.\w+$/, '');
    const [kind, number] = id.split('-');
    const to = join(theme, kind, number);
    mkdirSync(join(theme, kind), { recursive: true });
    await run('convert', [file, '-strip', '-define', 'webp:method=6', '-quality', '70', `${to}.webp`]);
    writeFileSync(`${to}.txt`, cleanText(readFileSync(join(texts, `${id}.txt`), 'utf8'), existsSync(`${to}.txt`) ? readFileSync(`${to}.txt`, 'utf8') : ''));
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (pictures.length) await convert(pictures.pop()); }));
}

const kinds = folders(theme).map((kind) => {
  const cards = readdirSync(join(theme, kind)).filter((file) => file.endsWith('.txt')).sort()
    .map((file) => `    ${JSON.stringify(readCard(readFileSync(join(theme, kind, file), 'utf8')))},`);
  console.log(`${kind}: ${cards.length} cards`);
  return `  ${kind}: [\n${cards.join('\n')}\n  ],\n`;
});
const marks = Object.fromEntries(folders(theme).map((kind) =>
  [kind, readdirSync(join(theme, kind)).filter((file) => file.endsWith('.webp')).sort().map((file) => markOf(readFileSync(join(theme, kind, file))))]));
writeFileSync(join(theme, 'cards.js'), `// Made by tools/cards.js from the texts and pictures. Do not change it by hand.\nexport default {\n${kinds.join('')}};\n\n// One mark for each picture, made from its content.\nexport const marks = ${JSON.stringify(marks)};\n`);
