// A clock that runs down on the screen. The host sends how much time is left,
// so the clocks of the devices do not have to be the same.
import { html } from './screen.js';

export const countdown = (left) => (typeof left === 'number' ? html`<span class="stat clock" data-left="${left}" role="timer"></span>` : '');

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
    node.textContent = text(rest);
    node.classList.toggle('bad', rest < 15000);
    if (!rest && performance.now() - told > 1000) { told = performance.now(); send({ t: 'time' }); }
  };
  const timer = setInterval(tick, 200);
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
