import test from 'node:test';
import assert from 'node:assert/strict';
import { Lifeline } from './lifeline.js';

const fakePeer = () => ({ room: true, sent: [], closed: false, send(m) { this.sent.push(m); }, close() { this.closed = true; } });

test('a room player dials again until the link is back', async () => {
  const peers = [fakePeer(), fakePeer()];
  let dials = 0;
  const line = new Lifeline({ calls: true, dial: async () => peers[dials++] });
  const states = [];
  line.onstate = (on) => states.push(on);
  await line.call();
  line.send({ t: 'hi' });
  assert.deepEqual(peers[0].sent, [{ t: 'hi' }], 'no tickets are made in a room');
  peers[0].onstate('closed');
  await new Promise((done) => setTimeout(done, 10));
  assert.deepEqual([dials, states], [2, [true, false, true]]);
});

test('a player who left does not dial again', async () => {
  const peer = fakePeer();
  let dials = 0;
  const line = new Lifeline({ calls: true, dial: async () => { dials++; return peer; } });
  await line.call();
  line.end();
  peer.onstate('closed');
  assert.equal(dials, 1);
});
