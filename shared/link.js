// Direct browser-to-browser link (WebRTC). No server is used.
// Both sides swap one short text code, for example by QR.

const HEX = /^[0-9a-f]{32}$/;
const ICE = /^[A-Za-z0-9+/]{4,256}$/;
const FINGERPRINT = /^[A-Za-z0-9_-]{43}$/;
const MAX_ADDRESSES = 6;

// ---- Codes: only the parts of the SDP that change ----

const toBase64 = (hex) =>
  btoa(String.fromCharCode(...hex.split(':').map((h) => parseInt(h, 16))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const toHex = (b64) =>
  [...atob(b64.replace(/-/g, '+').replace(/_/g, '/'))]
    .map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');

function packAddress(ip, port) {
  const uuid = ip.replace(/\.local$/, '').replaceAll('-', '');
  if (ip.endsWith('.local')) return HEX.test(uuid) ? `${port}-m${uuid}` : null;
  return `${port}-${ip}`;
}

function unpackAddress(text) {
  const [, port, ip] = text.match(/^(\d{1,5})-([0-9a-fA-F:.]+|m[0-9a-f]{32})$/) ?? [];
  if (!port) throw new Error('Bad address in code');
  if (ip[0] !== 'm') return { ip, port };
  const uuid = ip.slice(1).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
  return { ip: `${uuid}.local`, port };
}

export function packSdp(sdp) {
  const get = (re) => sdp.match(re)[1];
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

// Wraps a connection. Set `onmessage` and `onstate` on the result.
function wrap(pc, channel) {
  const peer = {
    onmessage: null,
    onstate: null, // called with 'online', 'offline' or 'closed'
    send(data) {
      if (channel.readyState === 'open') channel.send(JSON.stringify(data));
    },
    close() {
      channel.close();
      pc.close();
    },
  };
  channel.addEventListener('message', (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch { return; }
    if (data && typeof data === 'object') peer.onmessage?.(data);
  });
  channel.addEventListener('close', () => { pc.close(); peer.onstate?.('closed'); });
  pc.addEventListener('connectionstatechange', () => {
    const state = pc.connectionState;
    if (state === 'connected') peer.onstate?.('online');
    if (state === 'disconnected') peer.onstate?.('offline');
    if (state === 'failed') { pc.close(); peer.onstate?.('closed'); }
  });
  addEventListener('pagehide', () => pc.close());
  return peer;
}

// Host side. Show `code`, then call `accept` with the reply.
export async function createOffer() {
  const pc = new RTCPeerConnection();
  const channel = pc.createDataChannel('game');
  const peer = wrap(pc, channel);
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const code = packSdp(pc.localDescription.sdp);
  return {
    code,
    id: code.split('~')[0],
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
        await pc.setRemoteDescription({ type: 'answer', sdp: unpackSdp(answer, 'answer') });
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
  let opened = false;
  pc.addEventListener('datachannel', ({ channel }) => {
    const peer = wrap(pc, channel);
    const open = () => { if (!opened) { opened = true; onopen(peer); } };
    if (channel.readyState === 'open') open();
    else channel.addEventListener('open', open);
  });
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' && !opened) { pc.close(); onfail(); }
  });
  await pc.setRemoteDescription({ type: 'offer', sdp: unpackSdp(offer, 'offer') });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { code: `${offer.split('~')[0]}~${packSdp(pc.localDescription.sdp)}` };
}
