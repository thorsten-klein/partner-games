import test from 'node:test';
import assert from 'node:assert/strict';
import { packSdp, unpackSdp } from './link.js';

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
