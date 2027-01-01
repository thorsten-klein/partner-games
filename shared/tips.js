// Short help for one part of a game. A tap or the mouse on its title shows it.
import { tr } from './lang.js';
import { el } from './ui.js';
import { html } from './screen.js';

// The title with its help. Both are English, the page translates them.
export const tip = (title, text) => html`<button type="button" class="tip" data-tip="${text}">${title}</button>`;

export function createTips(table) {
  const box = el('div', { id: 'tip-box', hidden: true });
  box.setAttribute('role', 'tooltip');
  document.body.append(box);
  let shown = null; // the text that is open now
  let place = 0; // where its title was
  let byTap = false; // a tap keeps it open when the mouse leaves

  function hide() { box.hidden = true; shown = null; byTap = false; }
  function show(button) {
    shown = button.dataset.tip;
    box.textContent = tr(shown);
    box.hidden = false;
    const at = button.getBoundingClientRect();
    place = at.top;
    const { width, height } = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, at.left + at.width / 2 - width / 2))}px`;
    box.style.top = `${at.bottom + height + 14 < innerHeight ? at.bottom + 6 : Math.max(8, at.top - height - 6)}px`;
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-tip]');
    if (!button || !table.contains(button) || table.classList.contains('noting')) return hide();
    if (byTap && shown === button.dataset.tip) return hide();
    show(button);
    byTap = true;
  });
  table.addEventListener('pointerover', (e) => {
    const button = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    if (button && !byTap) show(button);
    else if (!button && !byTap && shown) hide();
  });
  table.addEventListener('pointerleave', () => { if (!byTap) hide(); });
  document.addEventListener('keydown', hide);
  // Scrolling closes it. A late scroll event of an older move does not: the title is still in its place.
  addEventListener('scroll', () => {
    const title = shown && [...table.querySelectorAll('[data-tip]')].find((b) => b.dataset.tip === shown);
    if (!title || Math.abs(title.getBoundingClientRect().top - place) > 8) hide();
  }, { passive: true });
  addEventListener('resize', hide);
}
