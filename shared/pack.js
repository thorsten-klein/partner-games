// Pictures that the host brings along, for example photos of a real card set.
// They stay on the host's device. Players only get the ones they can see.
import { html } from './screen.js';

const [DB, STORE] = ['partner-games-pictures', 'pictures'];
const WIDTH = 360; // enough for a card, and small enough to send
export const LEAST = 50; // a game needs so many pictures

function store(mode, work) {
  return new Promise((done, fail) => {
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => fail(opening.error);
    opening.onsuccess = () => {
      const deal = opening.result.transaction(STORE, mode);
      const request = work(deal.objectStore(STORE));
      deal.oncomplete = () => { opening.result.close(); done(request.result); };
      deal.onerror = () => { opening.result.close(); fail(deal.error); };
    };
  });
}
const read = (pack) => store('readonly', (s) => s.get(pack)).catch(() => null);

async function shrink(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, WIDTH / image.width);
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(image.width * scale), height: Math.round(image.height * scale),
  });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.8);
}

let pictures = new Map(); // number -> data URL
let missing = () => {}; // asks the host for one picture
const asked = new Set();

export const packSize = async (pack) => (await read(pack))?.length ?? 0;
export async function savePack(pack, files) {
  const sorted = [...files].filter((f) => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name));
  const list = [];
  for (const file of sorted) {
    try { list.push(await shrink(file)); } catch { /* not a picture we can read */ }
  }
  if (list.length < LEAST) return list.length;
  await store('readwrite', (s) => s.put(list, pack));
  return list.length;
}

// Host: loads all its pictures. Guests get them one by one.
export async function openPack(pack) {
  pictures = new Map((await read(pack) ?? []).map((url, n) => [n, url]));
}
export const pictureData = (n) => pictures.get(n) ?? null;
export function askWith(send) {
  asked.clear();
  missing = send;
}
export function gotPicture(n, url) {
  if (!Number.isInteger(n)) return;
  // The host may still be loading, for example after a refresh. Ask again.
  if (!url) { setTimeout(() => missing(n), 1000); return; }
  if (!/^data:image\/jpeg;base64,[\w+/=]+$/.test(url)) return;
  pictures.set(n, url);
  for (const node of document.querySelectorAll(`img[data-picture="${n}"]`)) node.src = url;
}

function sourceOf(url) {
  return html`src="${url}"`;
}

export function ownPicture(n) {
  const url = pictures.get(n);
  if (!url && !asked.has(n)) { asked.add(n); missing(n); }
  return html`<img class="dream own-picture" data-picture="${n}" alt="Picture ${n + 1}" ${url ? sourceOf(url) : ''}>`;
}
