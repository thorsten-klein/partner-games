// Gets all files of the website again from the server, past the store of the browser.
// Pictures with a mark stay: a changed picture has a new address, see picture-worker.js.
import { GAMES } from '../games.js';

const MARKED = /\.webp\?[0-9a-f]{10}$/;
const LINKS = /(?:from|import|import\()\s*['"](\.{1,2}\/[^'"`$]+)['"]/g;

// Starts with the page and follows the links in the code. So files of games that are not open come, too.
export async function getAllFresh() {
  const seen = new Set();
  const get = async (address) => {
    const url = new URL(address, document.baseURI).href.split('#')[0];
    if (seen.has(url) || MARKED.test(url) || !url.startsWith(location.origin)) return true;
    seen.add(url);
    const answer = await fetch(url, { cache: 'reload', signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!answer?.ok) return false;
    const text = /\.(js|css)$/.test(url.split('?')[0]) ? await answer.text() : (await answer.blob(), '');
    await Promise.all([...text.matchAll(LINKS)].map(([, link]) => get(new URL(link, url).href)));
    return true;
  };
  // Without the page itself there is no connection. Then the old files stay.
  if (!await get('./') || !await get('main.js')) return false;
  const used = performance.getEntriesByType('resource').map((entry) => entry.name); // also pictures
  const styles = [...document.querySelectorAll('link[href]')].map((link) => link.href);
  const games = GAMES.flatMap(({ id }) => ['game', 'bot'].map((name) => `./${id}/${name}.js`));
  await Promise.all([location.href, ...styles, ...games, ...used].map(get));
  return true;
}

// The worker keeps the pictures on this device. Without it all works the same, but pictures are loaded more often.
export async function keepPictures() {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return;
  try {
    await serviceWorker.register('./picture-worker.js');
    const { active } = await serviceWorker.ready;
    if (!serviceWorker.controller) active.postMessage('claim');
  } catch { /* not allowed here, like in a private window */ }
}
