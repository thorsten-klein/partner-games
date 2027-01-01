// Extra help that each player turns on for the own device: a signal, a question before a move, big pictures.
import { tr } from './lang.js';
import { el, modal } from './ui.js';

export const setting = (name) => localStorage.getItem(name);

// ---- A signal when it is your turn ----

let audio = null;
// Browsers only allow sound after a tap.
document.addEventListener('pointerdown', () => {
  if (['sound', 'both'].includes(setting('signal'))) { audio ??= new AudioContext(); audio.resume(); }
});

export function signal() {
  const kind = setting('signal');
  if (['buzz', 'both'].includes(kind)) navigator.vibrate?.([120, 60, 120]);
  if (!['sound', 'both'].includes(kind) || audio?.state !== 'running') return;
  for (const [i, tone] of [660, 880].entries()) {
    const [voice, volume, at] = [audio.createOscillator(), audio.createGain(), audio.currentTime + i * 0.14];
    voice.frequency.value = tone;
    volume.gain.setValueAtTime(0.15, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    voice.connect(volume).connect(audio.destination);
    voice.start(at);
    voice.stop(at + 0.3);
  }
}

// ---- A question before a move ----

// `risky` are the actions of a game that cannot be changed later.
export const askFirst = (send, risky = []) => async (action) => {
  if (setting('ask') === 'yes' && risky.includes(action.t)) {
    const yes = await modal({ title: 'Play this?', body: 'Do you really want this move?', actions: [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }] });
    if (!yes) return;
  }
  send(action);
};

// ---- Press long on a picture to see it big ----

const PICTURES = ['.be-card', '.be-picture', '.be-theme', '.pa-back', '.pa-card', '.kp-mission', '.ta-cell', '.gear'].join(); // the others open with a tap, see viewer.js

export function bigPictures(table) {
  let timer = 0;
  let from = null;
  let shown = false; // the tap that opened it must not play
  const stop = () => clearTimeout(timer);
  table.addEventListener('pointerdown', (e) => {
    shown = false;
    const node = setting('big') === 'yes' && e.target.closest(PICTURES);
    if (!node) return;
    from = [e.clientX, e.clientY];
    stop();
    timer = setTimeout(() => {
      const art = node.matches('svg, img') ? node : node.querySelector('svg, img');
      if (!art) return;
      shown = true;
      void modal({ title: tr('Picture'), body: el('div', { className: 'big-picture' }, art.cloneNode(true)), actions: [] });
    }, 450);
  });
  table.addEventListener('pointermove', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) stop(); });
  for (const name of ['pointerup', 'pointercancel']) addEventListener(name, () => { stop(); setTimeout(() => { shown = false; }, 60); });
  table.addEventListener('contextmenu', (e) => { if (setting('big') === 'yes' && e.target.closest(PICTURES)) e.preventDefault(); });
  // The finger goes up after the window is open. That is no tap, not on the table and not next to the window.
  document.addEventListener('click', (e) => { if (shown) { shown = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
