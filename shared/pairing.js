// Pairing screens for host and guest.
import { tr } from './lang.js';
import { createAnswer, createOffer, splitReply } from './link.js';
import { qrSvg, startScanner } from './qr.js';
import { newRoomCode, openRoom } from './room.js';
import { choice, copyText, el, modal } from './ui.js';

const MAX_PENDING = 3; // old codes that still work

const button = (className, textContent, onclick) => el('button', { type: 'button', className, textContent, onclick });

const step = (number, text) => el('p', { className: 'step' },
  el('b', { textContent: number }), el('span', { textContent: text }));

// Opens the share menu of the phone. Not all browsers have one.
const shareButton = (label, data) => (navigator.share
  ? [button('', label, () => navigator.share(data()).catch(() => {}))] : []);

// A QR code. A click shows it as big as possible, a second click copies its text.
function qrView(label, copied) {
  let text = '';
  const root = el('button', { type: 'button', className: 'qr' });
  root.setAttribute('aria-label', tr(`${label}. Make it bigger.`));
  root.onclick = () => {
    const big = el('button', { type: 'button', className: 'qr-big', onclick: () => copyText(text, copied) }, qrSvg(text, label));
    big.setAttribute('aria-label', tr('Copy'));
    void modal({ title: label, body: big, actions: [], className: 'qr-modal' });
  };
  return {
    root,
    text: () => text,
    copy: () => copyText(text, copied),
    show(next) { text = next; root.replaceChildren(qrSvg(text, label)); },
  };
}

// The guest's link carries the host's code after "#j=".
export const offerFromUrl = () => /^#j=(.+)$/.exec(location.hash)?.[1] ?? null;

// `room` is the code of a room that was open before a refresh.
export function hostPanel({ onPeer, room = null }) {
  const pending = new Map();
  const used = new Set(); // codes that already brought a player
  let current = null;
  let isOpen = false;

  const qr = qrView('QR code to join', 'Link copied');
  const status = el('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const byScan = el('div', { className: 'pairing' },
    el('section', {}, step(1, 'Scan this QR code with another phone'), qr.root,
      el('p', { className: 'one-player' }, el('b', { textContent: 'This code is for one player only.' }),
        el('span', { textContent: 'The next player waits until this one has joined. Then a new code shows up here.' })),
      el('div', { className: 'pairing-buttons' }, button('', 'Copy link', qr.copy),
        ...shareButton('Share link', () => ({ title: 'Partner Games', url: qr.text() })))),
    el('section', {}, step(2, 'Scan back the response QR code'),
      el('div', { className: 'pairing-buttons' }, button('primary', 'Scan QR code', scan),
        button('quiet', 'No camera? Enter response code manually', enterCode)),
      status));

  // ---- One code for all, with PeerJS ----

  const roomQr = qrView('QR code for all players', 'Link copied');
  const roomStatus = el('p', { className: 'status' });
  roomStatus.setAttribute('role', 'status');
  const byRoom = el('div', { className: 'pairing' },
    el('p', { className: 'step', textContent: 'Everyone scans this QR code. That is all.' }), roomQr.root,
    el('div', { className: 'pairing-buttons' }, button('', 'Copy link', roomQr.copy),
      ...shareButton('Share link', () => ({ title: 'Partner Games', url: roomQr.text() }))),
    el('p', { className: 'hint', textContent: 'All players can use the same code, also at the same time.' }),
    roomStatus);
  let openedRoom = null;
  let roomUsed = Boolean(room);

  function startRoom() {
    if (openedRoom) return;
    room ??= newRoomCode();
    roomQr.show(`${location.origin}${location.pathname}#r=${room}`);
    roomStatus.textContent = tr('Opening the room…');
    openedRoom = openRoom(room, {
      onPeer(peer) { roomUsed = true; onPeer(peer); },
      onstate(ok) { roomStatus.textContent = tr(ok ? 'The room is open.' : 'No internet connection. Trying again…'); },
    });
  }

  // ---- Which way? ----

  let way = localStorage.getItem('join-way') === 'scan' ? 'scan' : 'room';
  const ways = choice('join-way', [['room', 'Via Internet'], ['scan', 'Offline Pairing']], way);
  ways.setAttribute('aria-label', tr('How to connect'));
  const root = el('div', { className: 'ways' },
    el('p', { className: 'same-wifi', textContent: 'All players must be in the same wifi.' }), ways, byScan, byRoom);
  ways.addEventListener('change', (e) => {
    way = e.target.value;
    localStorage.setItem('join-way', way);
    // Players who came through the room need it to come back.
    if (way === 'scan' && !roomUsed) { openedRoom?.close(); openedRoom = null; room = null; }
    void showWay();
  });

  async function showWay() {
    byScan.hidden = way !== 'scan';
    byRoom.hidden = way !== 'room';
    if (way === 'room') startRoom();
    else if (!current) await newCode();
  }

  const say = (text) => { status.textContent = tr(text); };
  const fail = (title, body) => { say(''); void modal({ title, body }); };

  function showCode() {
    if (!current) return;
    qr.show(`${location.origin}${location.pathname}#j=${current.code}`);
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
    const [id, answer] = splitReply(code);
    const offer = pending.get(id);
    if (code.length < 40 || code.includes('#j=')) return fail('Wrong code', 'This is not a reply code from another player.');
    if (used.has(id)) return fail('Code already used', 'Another player joined with this code. Ask this player to scan the new code.');
    if (!offer) return fail('Old code', 'Ask the player to scan your code again.');
    pending.delete(offer.id);
    used.add(offer.id);
    say('Connecting…');
    if (offer === current) void newCode();
    try {
      onPeer(await offer.accept(answer));
      say('Connected. The next player can scan the new code.');
    } catch {
      fail('No connection', 'Check that both devices are in the same wifi. Then scan the new code.');
    }
  }

  // Opens the camera in a modal. It closes when it sees a reply code.
  async function scan() {
    if (!navigator.mediaDevices) {
      fail('No camera here', 'The camera needs an https address. Enter the response code as text.');
      return;
    }
    const video = el('video', { muted: true, playsInline: true });
    const body = el('div', {},
      el('p', { textContent: 'Point the camera at the code on the other phone.' }),
      el('div', { className: 'viewfinder' }, video));
    let open = true;
    let stop = null;
    const close = () => body.closest('dialog')?.close();
    void modal({ title: 'Scan QR code', body, actions: [], className: 'scan-modal' }).then(() => { open = false; stop?.(); });
    try {
      let seen = false;
      stop = await startScanner(video, (text) => {
        if (seen || !open) return;
        seen = true;
        close();
        void accept(text);
      });
      if (!open) return stop();
      // With camera access the browser shares its real wifi address.
      // A new code then connects more easily.
      await newCode();
    } catch {
      if (!open) return;
      close();
      fail('The camera did not start', 'Allow the camera in your browser. Or enter the response code as text.');
    }
  }

  async function enterCode() {
    const reply = el('input', { autocomplete: 'off', spellcheck: false, id: 'reply-code' });
    const ok = await modal({
      title: 'Enter response code',
      body: el('div', {},
        el('p', { textContent: 'The other player opens your link. Their screen then has a “Copy response” button. Paste that code here.' }),
        el('label', { className: 'field' }, 'Response code', reply)),
      actions: [{ label: 'Connect', value: true, primary: true }],
    });
    if (ok && reply.value) void accept(reply.value);
  }

  if (room) startRoom();

  return {
    root,
    room: () => (roomUsed ? room : null),
    async open() {
      if (isOpen) return;
      isOpen = true;
      say('');
      current = null;
      await void showWay();
    },
    close() { isOpen = false; },
  };
}

export function guestPanel({ offer, onPeer }) {
  const qr = qrView('QR code with your reply', 'Response copied');
  const root = el('div', { className: 'pairing' },
    qr.root,
    el('div', { className: 'pairing-buttons' }, button('', 'Copy response', qr.copy),
      ...shareButton('Share response', () => ({ text: qr.text() }))),
    el('p', { className: 'hint', textContent: 'Nothing happens? Maybe another player used the same code first. Then scan the host’s new code.' }));

  async function answer() {
    try {
      // The browser may give up while it waits. Then make a new reply.
      qr.show((await createAnswer(offer, { onopen: onPeer, onfail: answer })).code);
    } catch {
      void modal({ title: 'This link does not work', body: 'Scan the host’s code again.' });
    }
  }
  return { root, open: answer };
}
