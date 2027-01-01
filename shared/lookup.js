// A round button that opens something to look up. A game can export
//   lookUp(view)   returns { title, body }, with the body as html, or null if there is nothing now
import { el, iconSvg, modal } from './ui.js';

export function createLookUp({ button }) {
  let now = null;
  let box = null; // the open window
  const draw = () => { if (box && now) box.innerHTML = now.body.text; };

  button.innerHTML = iconSvg('grid');
  button.addEventListener('click', async () => {
    box = el('div');
    draw();
    await modal({ title: now.title, body: box, actions: [] });
    box = null;
  });
  return {
    update(next) {
      now = next;
      button.hidden = !next;
      if (next) button.setAttribute('aria-label', next.title);
      draw();
    },
  };
}
