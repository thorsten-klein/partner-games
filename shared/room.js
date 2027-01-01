// The second way to connect: all scan one code. The PeerJS server helps the
// devices to find each other. The game data does not go through that server.

import { mailbox } from './link.js';

const PREFIX = 'partner-games-';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE = /^[a-z0-9]{12}$/;

export const newRoomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => LETTERS[n % LETTERS.length]).join('');

// The link of the room carries its code after "#r=".
export const roomFromUrl = () => {
  const code = /^#r=(.+)$/.exec(location.hash)?.[1];
  return CODE.test(code) ? code : null;
};

// Waits longer after each try, up to 30 seconds. So the free server is not flooded.
export const pause = (tries) => Math.min(2000 * 1.5 ** tries, 30000);

let library = null;
function loadLibrary() {
  library ??= new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/peerjs.min.js', import.meta.url);
    script.onload = () => done(window.Peer);
    script.onerror = () => { library = null; script.remove(); fail(new Error('PeerJS did not load')); };
    document.head.append(script);
  });
  return library;
}

// Same shape as the links in link.js. PeerJS cuts long texts into parts.
function wrap(conn, onclose = () => {}) {
  let closed = false;
  const peer = {
    room: true, // it comes back with the room code, so it needs no tickets
    onstate: null,
    send(data) { if (conn.open) conn.send(JSON.stringify(data)); },
    close() { conn.close(); end(); },
  };
  const deliver = mailbox(peer);
  const end = () => {
    if (closed) return;
    closed = true;
    onclose();
    peer.onstate?.('closed');
  };
  conn.on('data', (text) => {
    let data;
    try { data = JSON.parse(text); } catch { return; }
    if (data && typeof data === 'object') deliver(data);
  });
  conn.on('close', end);
  conn.on('error', () => {});
  conn.peerConnection.addEventListener('connectionstatechange', () => {
    const state = conn.peerConnection?.connectionState;
    if (state === 'connected') peer.onstate?.('online');
    if (state === 'disconnected') peer.onstate?.('offline');
    if (state === 'failed' || state === 'closed') peer.close();
  });
  return peer;
}

// Host side. The room stays open until `close`. `onstate` gets true or false.
export function openRoom(code, { onPeer, onstate }) {
  let ended = false;
  let server = null;
  let timer = null;
  let tries = 0;

  function retry(next) {
    if (ended) return;
    onstate(false);
    clearTimeout(timer);
    timer = setTimeout(next, pause(tries++));
  }

  async function start() {
    let Peer;
    try { Peer = await loadLibrary(); } catch { return retry(start); }
    if (ended) return;
    const own = new Peer(PREFIX + code, { debug: 0 });
    server = own;
    own.on('open', () => { tries = 0; if (!ended) onstate(true); });
    own.on('connection', (conn) => conn.on('open', () => onPeer(wrap(conn))));
    // After a refresh the server may keep the old name for a moment.
    const again = () => {
      if (own !== server) return;
      retry(() => {
        if (own.destroyed) void void start();
        else if (own.disconnected) own.reconnect();
      });
    };
    own.on('disconnected', again);
    own.on('close', again);
    own.on('error', () => { if (own.destroyed || own.disconnected) again(); });
  }
  void start();

  const close = () => { ended = true; clearTimeout(timer); server?.destroy(); };
  addEventListener('pagehide', close);
  return { close };
}

// Guest side. Gives the link to the host, or fails after `ms`.
export async function joinRoom(code, ms = 15000) {
  const Peer = await loadLibrary();
  const own = new Peer(PREFIX + newRoomCode(), { debug: 0 });
  const leave = () => own.destroy();
  addEventListener('pagehide', leave);
  const stop = () => { removeEventListener('pagehide', leave); leave(); };
  try {
    return await new Promise((done, fail) => {
      setTimeout(() => fail(new Error('No connection')), ms);
      let linked = false;
      own.on('error', (error) => { if (!linked) fail(error); });
      own.on('open', () => {
        if (linked) return;
        const conn = own.connect(PREFIX + code, { reliable: true });
        conn.on('open', () => { linked = true; done(wrap(conn, stop)); });
      });
    });
  } catch (error) {
    stop();
    throw error;
  }
}
