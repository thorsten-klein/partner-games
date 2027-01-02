// A picture stays hidden until all of it is there. Until then it has the class "loading", see games.css.
// The big cards also show a text and a bar. The worker tells how much of a picture is here, see picture-worker.js.
import { tr } from './lang.js';

const parts = new Map(); // address -> how much is here, from 0 to 1

function mark(img) {
  const loading = !img.complete || !img.getAttribute('src');
  img.classList.toggle('loading', loading);
  const part = loading && parts.get(img.src);
  if (part) showPart(img, part);
}

// Without a known part, the bar just moves.
function showPart(img, part) {
  img.style.setProperty('--part', part);
  img.classList.add('counted');
}

function markAll(node) {
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  if (node.matches('img')) mark(node);
  for (const img of node.querySelectorAll('img')) mark(img);
}

function done({ target }) {
  if (!(target instanceof HTMLImageElement)) return;
  target.classList.remove('loading', 'counted');
  parts.delete(target.src);
}

// A picture has no room for a text of its own. So the text is a small drawing in its background.
function textPicture(text) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 20"><text x="45" y="15" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="15" fill="#fff">${text}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Watches the whole page, also the windows and all that comes later.
export function watchPictures() {
  document.documentElement.style.setProperty('--loading-text', textPicture(tr('Loading …')));
  document.addEventListener('load', done, true);
  document.addEventListener('error', done, true);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => {
    if (!data?.picture) return;
    parts.set(data.picture, data.part);
    for (const img of document.querySelectorAll('img.loading')) if (img.src === data.picture) showPart(img, data.part);
  });
  new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) {
      if (type === 'attributes') markAll(target);
      else addedNodes.forEach(markAll);
    }
  }).observe(document.body, { childList: true, subtree: true, attributeFilter: ['src'] });
  markAll(document.body);
}
