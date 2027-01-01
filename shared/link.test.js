import test from 'node:test';
import assert from 'node:assert/strict';
import { longCode, mailbox, packSdp, shortCode, unpackSdp } from './link.js';

const print = Array.from({ length: 32 }, (_, i) => (i * 7).toString(16).padStart(2, '0').toUpperCase()).join(':');
const sdp = [
  'a=candidate:1 1 udp 2113937151 0b7e8a4c-1111-2222-3333-444455556666.local 50000 typ host generation 0',
  'a=candidate:2 1 udp 2113937150 192.168.1.5 50001 typ host',
  'a=candidate:3 1 tcp 1518280447 192.168.1.5 9 typ host tcptype active',
  'a=ice-ufrag:ab+/',
  'a=ice-pwd:abcdefghijklmnopqrstuvwx',
  `a=fingerprint:sha-256 ${print}`,
].join('\r\n');

test('a code keeps all needed parts', () => {
  const code = packSdp(sdp);
  assert.ok(code.length < 200);
  const full = unpackSdp(code, 'offer');
  assert.equal(packSdp(full), code);
  assert.ok(full.includes(print));
  assert.ok(full.includes('0b7e8a4c-1111-2222-3333-444455556666.local 50000'));
  assert.ok(!full.includes(' tcp '));
});

test('broken codes are refused', () => {
  const [ufrag, pwd, fp] = packSdp(sdp).split('~');
  for (const code of ['', 'a~b~c~d', `${ufrag}~${pwd}\r\na=x~${fp}~`, `${ufrag}~${pwd}~${fp}~1-evil host`]) {
    assert.throws(() => unpackSdp(code, 'offer'), undefined, code);
  }
});

test('short codes give the same connection data', () => {
  const [, , fp] = packSdp(sdp).split('~');
  const text = fp.replace(/-/g, '+').replace(/_/g, '/');
  const own = sdp.replace('ab+/', text.slice(0, 8)).replace('abcdefghijklmnopqrstuvwx', text.slice(8, 40));
  const code = shortCode(own);
  assert.ok(!code.includes('~') && code.length <= 43 + 35, code);
  assert.equal(longCode(code), packSdp(own));
  const wifi = own.replace(/^.*\.local.*\r\n/m, '');
  assert.equal(shortCode(wifi).length, 43 + 10);
  assert.equal(longCode(shortCode(wifi)), packSdp(wifi));
});

test('a browser with its own login gets the long code', () => {
  assert.equal(shortCode(sdp), packSdp(sdp));
  assert.equal(longCode(packSdp(sdp)), packSdp(sdp));
});

test('broken short codes are refused', () => {
  for (const code of ['abc', 'x'.repeat(60), `${'a'.repeat(43)}AMNQ`, `${'a'.repeat(43)}<b>`]) {
    assert.throws(() => unpackSdp(longCode(code), 'offer'), undefined, code);
  }
});

test('a message that comes before somebody listens is not lost', () => {
  const peer = {};
  const deliver = mailbox(peer);
  const heard = [];
  deliver('hello');
  deliver('again');
  peer.onmessage = (data) => heard.push(data);
  deliver('later');
  assert.deepEqual(heard, ['hello', 'again', 'later']);
});
