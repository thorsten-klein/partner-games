// A clock that runs down on the screen. The host sends how much time is left,
// so the clocks of the devices do not have to be the same.
import { html } from './screen.js';
import { el } from './ui.js';

export const countdown = (left) => (typeof left === 'number' ? html`<span class="stat clock" data-left="${left}" role="timer"></span>` : '');

// A big number in the middle of the screen: 3, 2, 1.
export const bigCount = (left) => html`<div class="big-count" role="timer"><b data-left="${left}" data-big></b></div>`;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pop = (node) => !calm() && node.animate([
  { scale: 2.2, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.25 }, { scale: 0.9, opacity: 1, offset: 0.8 }, { scale: 0.6, opacity: 0.2 },
], { duration: 1000, easing: 'ease-out' });

// Shows a big word for a moment, for example after the count.
export function flash(word) {
  const node = el('b', { textContent: word });
  const box = el('div', { className: 'big-count' }, node);
  document.body.append(box);
  pop(node);
  setTimeout(() => box.remove(), 800);
}

const text = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// Adds the clock to a screen. At zero it tells the host once. The host checks its own clock.
export function withClock(root, send, screen) {
  let left = null;
  let since = 0;
  let told = 0;
  const tick = () => {
    const node = root.querySelector('[data-left]');
    if (!node || left === null) return;
    const rest = Math.max(0, left - (performance.now() - since));
    if ('big' in node.dataset) {
      const number = String(Math.max(1, Math.ceil(rest / 1000)));
      if (node.textContent !== number) { node.textContent = number; pop(node); }
    } else {
      node.textContent = text(rest);
      node.classList.toggle('bad', rest < 15000);
    }
    if (!rest && performance.now() - told > 1000) { told = performance.now(); send({ t: 'time' }); }
  };
  const timer = setInterval(tick, 50);
  root.addEventListener('click', tick); // the screen was drawn again
  return {
    ...screen,
    update(view) {
      left = view.game.left ?? null;
      since = performance.now();
      screen.update(view);
      tick();
    },
    unmount() {
      clearInterval(timer);
      root.removeEventListener('click', tick);
      screen.unmount();
    },
  };
}
