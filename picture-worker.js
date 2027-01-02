// Runs in the background of the browser. It keeps the pictures of the cards on the device.
// Each address ends with a mark made from the content: 001.webp?3fa2b1c9d0. So a picture is loaded again only if it changed.
const STORE = 'pictures';
const PICTURE = /\/themes\/.+\.webp\?([0-9a-f]{10})$/;

async function markOf(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash].map((n) => n.toString(16).padStart(2, '0')).join('').slice(0, 10);
}

// Reads the picture, and tells the page how much of it is here.
async function readAll(url, answer, page) {
  const size = Number(answer.headers.get('content-length'));
  const pieces = [];
  let have = 0;
  const reader = answer.body.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    pieces.push(next.value);
    have += next.value.length;
    if (size) page?.postMessage({ picture: url, part: Math.min(1, have / size) });
  }
  return new Blob(pieces).arrayBuffer();
}

async function keep(url, mark, answer, page) {
  // Right after an update the server may still send the old picture. Do not keep that one.
  if (await markOf(await readAll(url, answer.clone(), page)) !== mark) return;
  const store = await caches.open(STORE);
  await store.delete(url, { ignoreSearch: true }); // the older one
  await store.put(url, answer);
}

async function picture(event, mark) {
  const { url } = event.request;
  const old = await caches.match(url).catch(() => null);
  if (old) return old;
  const answer = await fetch(url);
  // Without free space it is just not kept.
  if (answer.ok) {
    const copy = answer.clone(); // at once, before the page reads it
    event.waitUntil(clients.get(event.clientId).then((page) => keep(url, mark, copy, page)).catch(() => {}));
  }
  return answer;
}

addEventListener('install', () => skipWaiting());
addEventListener('activate', (event) => event.waitUntil(clients.claim()));
// After a hard refresh the page asks for the worker again.
addEventListener('message', (event) => event.waitUntil(clients.claim()));
addEventListener('fetch', (event) => {
  const mark = PICTURE.exec(event.request.url)?.[1];
  if (mark) event.respondWith(picture(event, mark));
});
