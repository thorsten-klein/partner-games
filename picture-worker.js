// Runs in the background of the browser. It keeps the pictures of the cards on the device.
// Each address ends with a mark made from the content: 001.webp?3fa2b1c9d0. So a picture is loaded again only if it changed.
const STORE = 'pictures';
const PICTURE = /\/themes\/.+\.webp\?([0-9a-f]{10})$/;

async function markOf(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash].map((n) => n.toString(16).padStart(2, '0')).join('').slice(0, 10);
}

async function keep(url, mark, answer) {
  // Right after an update the server may still send the old picture. Do not keep that one.
  if (await markOf(await answer.clone().arrayBuffer()) !== mark) return;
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
  if (answer.ok) event.waitUntil(keep(url, mark, answer.clone()).catch(() => {}));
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
