// The public chat: a floating button, a short preview, and a modal with all messages.
import { withArt } from './art.js';
import { lang, tr } from './lang.js';
import { badge, el, iconSvg, modal } from './ui.js';

export const MAX_TEXT = 200;
export const MAX_LIST = 80;
const GUARD = 700; // ms in which a new preview cannot be tapped

// Computer players send [text, ...values]. The text has {0}, {1} ... as gaps, so each
// device can show it in its own language. A value { is } is a word that stays as it is.
export const fill = (say) => (Array.isArray(say)
  ? String(tr(say[0])).replace(/\{(\d)\}/g, (_, i) => { const value = say[Number(i) + 1] ?? ''; return value.is ?? tr(value); }) : String(say));

const safe = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

const PHRASES = ['Well done!', 'Oh no!', 'One moment, please.', 'Your turn!', 'I am ready.', 'One more game?'];

export function createChat({ button, bubble, send }) {
  let messages = []; // { n, id, name, text }
  let players = [];
  let me = null;
  let seen = null; // number of the last message that was read
  let list = null; // the open list
  let timer = 0;
  let guard = 0;
  let quick = false; // show buttons with short messages
  let power = null; // the host can turn the chat off: { on, toggle }

  button.innerHTML = `${iconSvg('chat')}<b hidden></b>`;
  const count = button.querySelector('b');

  // When it was written, in the time of this device. Messages from another day also show the day.
  const timeOf = (at) => {
    const day = new Date(at).toDateString() === new Date().toDateString() ? {} : { day: 'numeric', month: 'short' };
    return new Date(at).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { ...day, hour: '2-digit', minute: '2-digit' });
  };
  const line = (m) => {
    const player = players.find((p) => p.id === m.id) ?? { id: m.id, name: m.name };
    const text = el('p', {});
    text.innerHTML = withArt(safe(fill(m.text)));
    return el('li', { className: m.id === me ? 'mine' : '' }, badge(players, player),
      el('div', {}, el('small', { textContent: player.name }), ...(m.at ? [el('time', { dateTime: new Date(m.at).toISOString(), textContent: timeOf(m.at) })] : []), text));
  };
  const last = () => messages.at(-1)?.n ?? 0;

  function draw() {
    const unread = messages.filter((m) => m.n > (seen ?? 0) && m.id !== me).length;
    count.hidden = !unread;
    count.textContent = unread > 9 ? '9+' : unread;
    if (!list) return;
    list.replaceChildren(...(messages.length ? messages.map(line)
      : [el('li', { className: 'none', textContent: 'No messages yet. Everyone can read what you write here.' })]));
    list.scrollTop = list.scrollHeight;
  }

  // The switch next to the title. Only the host has it.
  function drawPower() {
    const dialog = list?.closest('dialog');
    if (!dialog || !power) return;
    let node = dialog.querySelector('.chat-power');
    if (!node) {
      node = el('input', { type: 'checkbox', className: 'chat-power', title: 'Chat for all', onchange: () => power.toggle() });
      node.setAttribute('role', 'switch');
      node.setAttribute('aria-label', node.title);
      dialog.querySelector('h2').after(node);
    }
    node.checked = power.on;
    dialog.querySelector('.chat').classList.toggle('off', !power.on);
  }

  async function open() {
    list = el('ul', { className: 'chat-list' });
    list.setAttribute('aria-live', 'polite');
    const field = el('input', { maxLength: MAX_TEXT, autocomplete: 'off', placeholder: 'Message to all', enterKeyHint: 'send' });
    field.setAttribute('aria-label', tr('Message to all'));
    const form = el('form', { className: 'send' }, field, el('button', { className: 'primary', textContent: 'Send' }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = field.value.trim();
      if (text) send({ t: 'chat', text });
      field.value = '';
    });
    const phrases = el('div', { className: 'phrases' }, ...PHRASES.map((text) =>
      el('button', { type: 'button', textContent: text, onclick: () => send({ t: 'chat', text: tr(text) }) })));
    phrases.hidden = !quick;
    bubble.hidden = true;
    seen = last();
    const closed = modal({ title: 'Chat', body: el('div', { className: 'chat' }, list, el('p', { className: 'chat-is-off', textContent: 'The chat is off.' }), phrases, form), actions: [], className: 'chat-modal' });
    draw();
    drawPower();
    await closed;
    list = null;
    seen = last();
    draw();
  }
  button.addEventListener('click', open);
  bubble.addEventListener('click', open);

  return {
    update(next) {
      const before = last();
      ({ messages, players, me } = next);
      if (seen === null) seen = last(); // old messages after a refresh
      if (list) seen = last();
      const fresh = messages.at(-1);
      if (fresh && fresh.n > before && before && fresh.id !== me && !list) {
        bubble.replaceChildren(line(fresh));
        if (bubble.hidden) {
          // It may pop up right under a finger. Then the tap is meant for the game below.
          bubble.style.pointerEvents = 'none';
          clearTimeout(guard);
          guard = setTimeout(() => { bubble.style.pointerEvents = ''; }, GUARD);
        }
        bubble.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => { bubble.hidden = true; }, 5000);
      }
      draw();
    },
    quick(on) { quick = on; },
    show(on) {
      button.hidden = !on;
      if (on) return;
      bubble.hidden = true;
      if (!power) list?.closest('dialog')?.close(); // the host can turn it on again there
    },
    // The host keeps the button, also without a chat. So the host can turn it on again.
    power(next) {
      power = next;
      button.querySelector('svg').outerHTML = iconSvg(power.on ? 'chat' : 'chat-off');
      if (!power.on) bubble.hidden = true;
      drawPower();
    },
  };
}
