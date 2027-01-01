// Direct browser-to-browser link (WebRTC). No server is used.
// Both sides swap one short text code, for example by QR.

const HEX = /^[0-9a-f]{32}$/;
const ICE = /^[A-Za-z0-9+/]{4,256}$/;
const FINGERPRINT = /^[A-Za-z0-9_-]{43}$/;
const MAX_ADDRESSES = 6;

// ---- Codes: only the parts of the SDP that change ----

const toBase64 = (hex) =>
  btoa(String.fromCodePoint(...hex.split(':').map((h) => Number.parseInt(h, 16))))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

const toHex = (b64) =>
  [...atob(b64.replaceAll('-', '+').replaceAll('_', '/'))]
    .map((c) => c.codePointAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');

function packAddress(ip, port) {
  const uuid = ip.replace(/\.local$/, '').replaceAll('-', '');
  if (ip.endsWith('.local')) return HEX.test(uuid) ? `${port}-m${uuid}` : null;
  return `${port}-${ip}`;
}

function unpackAddress(text) {
  const [, port, ip] = /^(\d{1,5})-([0-9a-fA-F:.]+|m[0-9a-f]{32})$/.exec(text) ?? [];
  if (!port) throw new Error('Bad address in code');
  if (!ip.startsWith('m')) return { ip, port };
  const uuid = ip.slice(1).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
  return { ip: `${uuid}.local`, port };
}

export function packSdp(sdp) {
  const get = (re) => re.exec(sdp)[1];
  const addresses = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)]
    .filter(([, ip]) => !/^fe80:/i.test(ip))
    .sort((a, b) => a[1].includes(':') - b[1].includes(':')) // IPv4 first
    .map(([, ip, port]) => packAddress(ip, port))
    .filter(Boolean);
  return [
    get(/^a=ice-ufrag:(\S+)/m),
    get(/^a=ice-pwd:(\S+)/m),
    toBase64(get(/^a=fingerprint:sha-256 (\S+)/im)),
    [...new Set(addresses)].slice(0, MAX_ADDRESSES).join(','),
  ].join('~');
}

export function unpackSdp(code, type) {
  const [ufrag, pwd, print, list] = code.split('~');
  // Strict checks: the code comes from outside.
  if (!ICE.test(ufrag) || !ICE.test(pwd) || !FINGERPRINT.test(print)) throw new Error('Bad code');
  const addresses = (list ? list.split(',') : []).slice(0, MAX_ADDRESSES).map(unpackAddress);
  return [
    'v=0',
    'o=- 1 1 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    'a=mid:0',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${toHex(print)}`,
    `a=setup:${type === 'offer' ? 'actpass' : 'active'}`,
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    ...addresses.map(({ ip, port }, i) =>
      `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${ip} ${port} typ host`),
    '',
  ].join('\r\n');
}

// ---- Short codes ----
//
// The login (ICE name and password) is made from the certificate print.
// So the code only needs the print and the packed addresses.

const toUrl64 = (bytes) => btoa(String.fromCodePoint(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromUrl64 = (text) => [...atob(text.replaceAll('-', '+').replaceAll('_', '/'))].map((c) => c.codePointAt(0));
const loginOf = (print) => {
  const text = print.replaceAll('-', '+').replaceAll('_', '/');
  return [text.slice(0, 8), text.slice(8, 40)];
};
const setLogin = (sdp, [ufrag, pwd]) => sdp
  .replace(/^a=ice-ufrag:.*$/gm, `a=ice-ufrag:${ufrag}`)
  .replace(/^a=ice-pwd:.*$/gm, `a=ice-pwd:${pwd}`);

// Falls back to the long code if something does not fit.
export function shortCode(sdp) {
  const long = packSdp(sdp);
  const [ufrag, pwd, print, list] = long.split('~');
  const login = loginOf(print);
  if (ufrag !== login[0] || pwd !== login[1]) return long;
  const bytes = [];
  let count = 0;
  for (const text of list ? list.split(',') : []) {
    const [port, ip] = [Number(text.slice(0, text.indexOf('-'))), text.slice(text.indexOf('-') + 1)];
    const name = ip.startsWith('m');
    if ((!name && !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) || count === 4) continue;
    count += 1;
    bytes.push(name ? 1 : 0, port >> 8, port & 255,
      ...(name ? ip.slice(1).match(/../g).map((h) => Number.parseInt(h, 16)) : ip.split('.').map(Number)));
  }
  if (list && !count) return long; // only IPv6
  return print + toUrl64(bytes);
}

function addressPart(ip) {
  return `m${ip.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

// Turns a short code into a long one.
export function longCode(code) {
  if (code.includes('~')) return code;
  const print = code.slice(0, 43);
  if (!FINGERPRINT.test(print) || !/^[A-Za-z0-9_-]*$/.test(code)) throw new Error('Bad code');
  const bytes = fromUrl64(code.slice(43));
  const list = [];
  while (bytes.length) {
    const [name, high, low] = bytes.splice(0, 3);
    const size = name ? 16 : 4;
    const ip = bytes.splice(0, size);
    if (name > 1 || ip.length < size) throw new Error('Bad address in code');
    list.push(`${high * 256 + low}-${name ? addressPart(ip) : ip.join('.')}`);
  }
  return [...loginOf(print), print, list.join(',')].join('~');
}

const ID = 4; // a reply starts with this much of the offer
export const splitReply = (reply) => [reply.slice(0, ID), reply.slice(ID)];

async function setShortLogin(pc, { type, sdp }) {
  const print = toBase64(/^a=fingerprint:sha-256 (\S+)/im.exec(sdp)[1]);
  try {
    await pc.setLocalDescription({ type, sdp: setLogin(sdp, loginOf(print)) });
  } catch {
    // This browser wants its own login. The code gets longer then.
    await pc.setLocalDescription({ type, sdp });
  }
}

// ---- Connection ----

function gathered(pc, ms = 2000) {
  return new Promise((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    setTimeout(done, ms);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') done();
    });
  });
}

// Keeps messages until somebody listens. The first one can be very fast.
export function mailbox(peer) {
  const waiting = [];
  let listener = null;
  const deliver = (data) => {
    if (listener) listener(data);
    else if (waiting.length < 20) waiting.push(data);
  };
  Object.defineProperty(peer, 'onmessage', {
    get: () => listener,
    set(next) {
      listener = next;
      waiting.splice(0).forEach(deliver);
    },
  });
  return deliver;
}

// Both sides make the same channel before they connect. If only one side made it,
// the other one would have to wait for a notice, and browsers can lose that.
const openChannel = (pc) => pc.createDataChannel('game', { negotiated: true, id: 0 });

// Wraps a connection. Set `onmessage` and `onstate` on the result.
function wrap(pc, channel) {
  const peer = {
    onstate: null, // called with 'online', 'offline' or 'closed'
    send(data) {
      if (channel.readyState === 'open') channel.send(JSON.stringify(data));
    },
    close() {
      channel.close();
      pc.close();
    },
  };
  const deliver = mailbox(peer);
  channel.addEventListener('message', (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch { return; }
    if (data && typeof data === 'object') deliver(data);
  });
  channel.addEventListener('close', () => { pc.close(); peer.onstate?.('closed'); });
  pc.addEventListener('connectionstatechange', () => {
    const state = pc.connectionState;
    if (state === 'connected') peer.onstate?.('online');
    if (state === 'disconnected') peer.onstate?.('offline');
    // Later, so that other listeners still see "failed".
    if (state === 'failed') setTimeout(() => { pc.close(); peer.onstate?.('closed'); });
  });
  addEventListener('pagehide', () => pc.close());
  return peer;
}

// Host side. Show `code`, then call `accept` with the reply.
export async function createOffer() {
  const pc = new RTCPeerConnection();
  const channel = openChannel(pc);
  const peer = wrap(pc, channel);
  await setShortLogin(pc, await pc.createOffer());
  await gathered(pc);
  const code = shortCode(pc.localDescription.sdp);
  return {
    code,
    id: splitReply(code)[0],
    cancel: () => pc.close(),
    async accept(answer, ms = 20000) {
      const open = new Promise((done, fail) => {
        channel.addEventListener('open', () => done(peer));
        pc.addEventListener('connectionstatechange', () => {
          if (pc.connectionState === 'failed') fail(new Error('No connection'));
        });
        setTimeout(() => fail(new Error('No connection')), ms);
      });
      open.catch(() => {});
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: unpackSdp(longCode(answer), 'answer') });
        return await open;
      } catch (error) {
        pc.close();
        throw error;
      }
    },
  };
}

// Guest side. Show `code` to the host. `onopen` gets the peer.
export async function createAnswer(offer, { onopen, onfail }) {
  const pc = new RTCPeerConnection();
  const channel = openChannel(pc);
  const peer = wrap(pc, channel);
  let opened = false;
  channel.addEventListener('open', () => { opened = true; onopen(peer); });
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' && !opened) { pc.close(); onfail(); }
  });
  // The guest waits for the host's call. If two guests called with the same
  // code, they would block each other.
  const sdp = unpackSdp(longCode(offer), 'offer');
  await pc.setRemoteDescription({ type: 'offer', sdp: sdp.replace(/^a=candidate:.*\r\n/gm, '') });
  await setShortLogin(pc, await pc.createAnswer());
  await gathered(pc);
  return { code: splitReply(offer)[0] + shortCode(pc.localDescription.sdp) };
}

// ---- Coming back after a refresh, without a new scan ----
//
// A refresh ends the link. So while two devices are linked, each one keeps
// spare connections open and sends the other a ticket for each.
// After a refresh, a device uses a ticket to reach the spare on the other side.
// For this, the spare must know the answer in advance: the ticket sets the
// ICE name and password, and the certificate is kept in the browser.

let certificate; // promise, one per browser

function openStore() {
  return new Promise((done, fail) => {
    const request = indexedDB.open('partner-games', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
}

const asPromise = (request) => new Promise((done, fail) => {
  request.onsuccess = () => done(request.result);
  request.onerror = () => fail(request.error);
});

async function loadCertificate() {
  const db = await openStore();
  const saved = await asPromise(db.transaction('keys').objectStore('keys').get('certificate'));
  const day = 24 * 60 * 60 * 1000;
  if (saved && saved.expires > Date.now() + day) return saved;
  const fresh = await RTCPeerConnection.generateCertificate({
    name: 'ECDSA', namedCurve: 'P-256', expires: 90 * day,
  });
  await asPromise(db.transaction('keys', 'readwrite').objectStore('keys').put(fresh, 'certificate'));
  return fresh;
}

const getCertificate = () => (certificate ??= loadCertificate());

// The short print of our certificate. The other side needs it for its spares.
export async function ownPrint() {
  const pc = new RTCPeerConnection({ certificates: [await getCertificate()] });
  pc.createDataChannel('x');
  const { sdp } = await pc.createOffer();
  pc.close();
  return toBase64(/^a=fingerprint:sha-256 (\S+)/im.exec(sdp)[1]);
}

const randomText = (length) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => (n % 36).toString(36)).join('');

// Firefox drops a spare that hears nothing for 5 seconds.
// So there a spare only starts to listen when the link is lost.
export const LISTEN_LATE = /Firefox/.test(globalThis.navigator?.userAgent ?? '');

// Keeps a connection open for the device with this print.
export async function createSpare(print, { onopen, onfail }) {
  const pc = new RTCPeerConnection();
  const channel = openChannel(pc);
  const peer = wrap(pc, channel);
  const login = `${randomText(8)}~${randomText(24)}`;
  let listening = false;
  const spare = {
    ticket: null,
    dead: false,
    cancel() { spare.dead = true; pc.close(); },
    async listen() {
      if (listening || spare.dead) return;
      listening = true;
      await pc.setRemoteDescription({ type: 'answer', sdp: unpackSdp(`${login}~${print}~`, 'answer') });
    },
  };
  channel.addEventListener('open', () => { spare.dead = true; onopen(peer); });
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' && !spare.dead) { spare.dead = true; onfail(); }
  });
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  if (!LISTEN_LATE) await spare.listen();
  spare.ticket = `${login}~${packSdp(pc.localDescription.sdp)}`;
  return spare;
}

// Uses a ticket. Gives the peer, or fails after `ms`.
export async function redeem(ticket, ms = 6000) {
  const [ufrag, pwd, ...offer] = ticket.split('~');
  if (!ICE.test(ufrag) || !ICE.test(pwd)) throw new Error('Bad ticket');
  const pc = new RTCPeerConnection({ certificates: [await getCertificate()] });
  try {
    const opened = new Promise((done, fail) => {
      const channel = openChannel(pc);
      const peer = wrap(pc, channel);
      channel.addEventListener('open', () => done(peer));
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed') fail(new Error('No connection'));
      });
      setTimeout(() => fail(new Error('No connection')), ms);
    });
    opened.catch(() => {});
    await pc.setRemoteDescription({ type: 'offer', sdp: unpackSdp(offer.join('~'), 'offer') });
    const answer = await pc.createAnswer();
    const sdp = setLogin(answer.sdp, [ufrag, pwd]);
    await pc.setLocalDescription({ type: 'answer', sdp });
    return await opened;
  } catch (error) {
    pc.close();
    throw error;
  }
}
