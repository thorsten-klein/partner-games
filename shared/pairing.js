// Pairing screens for host and guest. Any game can use them.
import { createOffer, createAnswer } from './link.js';
import { qrSvg, startScanner } from './qr.js';

const MAX_PENDING = 3; // old codes that still work

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function textField(label, value) {
  const input = el('input', { value, readOnly: true });
  input.addEventListener('focus', () => input.select());
  return { input, row: el('label', { className: 'field' }, label, input) };
}

// The guest's link carries the host's code after "#j=".
export const offerFromUrl = () => location.hash.match(/^#j=(.+)$/)?.[1] ?? null;

const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export function hostPanel({ onPeer }) {
  const pending = new Map();
  let current = null;
  let stopCamera = null;
  let isOpen = false;
  let cameraWanted = false;
  let lastCode = '';

  const qrBox = el('div', { className: 'qr' });
  const video = el('video', { muted: true, playsInline: true, hidden: true });
  video.setAttribute('playsinline', '');
  const cameraButton = el('button', { type: 'button', textContent: 'Turn on camera' });
  const status = el('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const link = textField('Link for them', '');
  const reply = el('input', { autocomplete: 'off', spellcheck: false });
  const replyForm = el('form', {},
    el('label', { className: 'field' }, 'Their reply', reply),
    el('button', { textContent: 'Connect' }));
  const address = el('input', {
    type: 'url',
    placeholder: `http://192.168.1.20:${location.port || 80}`,
    value: localStorage.getItem('guest-address') ?? '',
  });

  const root = el('div', { className: 'pairing' },
    el('div', { className: 'step' },
      el('p', { textContent: '1. They scan this code with their phone camera.' }), qrBox),
    el('div', { className: 'step' },
      el('p', { textContent: '2. Their phone shows a code. Point this camera at it.' }),
      cameraButton, video),
    status);

  if (isLocal()) {
    root.prepend(el('label', { className: 'field warning' },
      'Phones cannot open “localhost”. Enter an address of this computer that they can open.',
      address));
  }
  root.append(el('details', {},
    el('summary', { textContent: 'No camera? Send the codes as text' }), link.row, replyForm));

  const say = (text) => { status.textContent = text; };

  function showCode() {
    if (!current) return;
    let base = location.origin;
    try { if (isLocal() && address.value) base = new URL(address.value).origin; } catch { /* still typing */ }
    const url = `${base}${location.pathname}#j=${current.code}`;
    qrBox.replaceChildren(qrSvg(url, 'QR code to join'));
    link.input.value = url;
  }

  async function newCode() {
    const offer = await createOffer();
    pending.set(offer.id, offer);
    current = offer;
    for (const [id, old] of pending) {
      if (pending.size <= MAX_PENDING) break;
      old.cancel();
      pending.delete(id);
    }
    showCode();
  }

  async function accept(text) {
    const code = text.trim();
    const cut = code.indexOf('~');
    const offer = pending.get(code.slice(0, cut));
    if (cut < 0 || code.includes('#j=')) return say('That is not a reply code.');
    if (!offer) return say('That code is old. Ask them to scan the code above again.');
    pending.delete(offer.id);
    say('Connecting…');
    if (offer === current) newCode();
    try {
      onPeer(await offer.accept(code.slice(cut + 1)));
      say('Connected. The next player can scan now.');
      reply.value = '';
    } catch {
      say('No connection. Are both devices in the same wifi? Scan the new code to try again.');
    }
  }

  async function startCamera() {
    if (stopCamera) return;
    if (!navigator.mediaDevices) {
      say('The camera needs an https address. You can send the codes as text.');
      return;
    }
    try {
      const stop = await startScanner(video, (text) => {
        if (text === lastCode) return; // the same code stays in view
        lastCode = text;
        accept(text);
      });
      if (!isOpen) return stop();
      stopCamera = stop;
      cameraWanted = true;
      video.hidden = false;
      cameraButton.hidden = true;
    } catch {
      say('The camera did not start. Allow it in the browser, or send the codes as text.');
    }
  }

  cameraButton.addEventListener('click', async () => {
    await startCamera();
    // With camera access the browser shares its real wifi address.
    // A new code then connects more easily.
    if (stopCamera) await newCode();
  });
  replyForm.addEventListener('submit', (e) => { e.preventDefault(); accept(reply.value); });
  address.addEventListener('input', () => {
    localStorage.setItem('guest-address', address.value);
    showCode();
  });

  return {
    root,
    async open() {
      if (isOpen) return;
      isOpen = true;
      say('');
      const allowed = await navigator.permissions?.query({ name: 'camera' })
        .then((p) => p.state === 'granted', () => false);
      if (cameraWanted || allowed) await startCamera();
      if (isOpen) await newCode();
    },
    close() {
      isOpen = false;
      stopCamera?.();
      stopCamera = null;
      video.hidden = true;
      cameraButton.hidden = false;
    },
  };
}

export function guestPanel({ offer, onPeer }) {
  const qrBox = el('div', { className: 'qr' });
  const reply = textField('Reply', '');
  const root = el('div', { className: 'pairing' },
    el('div', { className: 'step' },
      el('p', { textContent: 'Show this code to the host’s camera. Keep this page open.' }), qrBox),
    el('p', { className: 'hint', textContent: 'Nothing happens? Scan the host’s code again.' }),
    el('details', {}, el('summary', { textContent: 'Send the reply as text' }), reply.row));

  async function answer() {
    try {
      // The browser may give up while it waits. Then make a new reply.
      const { code } = await createAnswer(offer, { onopen: onPeer, onfail: answer });
      qrBox.replaceChildren(qrSvg(code, 'QR code with your reply'));
      reply.input.value = code;
    } catch {
      root.replaceChildren(el('p', { textContent: 'This link does not work. Scan the host’s code again.' }));
    }
  }
  return { root, open: answer };
}
