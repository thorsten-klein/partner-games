// A lasting link to one player. It survives a page refresh on either side.
// See "Coming back after a refresh" in link.js.
import { LISTEN_LATE, createSpare, ownPrint, redeem } from './link.js';
import { pause } from './room.js';

const QUICK = LISTEN_LATE ? 4000 : 2000; // ms for the first tries, Firefox needs about 3000
const SPARES = 2; // the second one helps if someone refreshes twice
const lanPause = (i) => (i < 4 ? 100 : 2000); // ms between two tries without a room code

export class Lifeline {
  onmessage = () => {};
  onstate = () => {}; // called with true (online) or false
  onsave = () => {}; // called when the tickets change

  #peer = null;
  #spares = [];
  #print = null; // certificate print of the other side
  #ended = false;
  #trying = false;
  #calls; // true: this side looks for the other one by itself
  #dial; // makes a new link by the room code, see room.js

  constructor({ tickets = [], calls = false, dial = null } = {}) {
    this.tickets = tickets;
    this.#calls = calls;
    this.#dial = dial;
  }

  attach(peer) {
    if (this.#ended) return peer.close();
    const old = this.#peer;
    this.#peer = peer;
    old?.close();
    peer.onmessage = (msg) => this.#receive(peer, msg);
    peer.onstate = (state) => {
      if (this.#peer !== peer) return;
      if (state !== 'closed') return this.onstate(state === 'online');
      this.#peer = null;
      this.onstate(false);
      this.#listen();
      if (this.#calls) void this.call();
    };
    this.onstate(true);
    if (peer.room) return;
    ownPrint().then((print) => peer.send({ t: '~print', print })).catch(() => {}); // no spares then
  }

  send(msg) { this.#peer?.send(msg); }

  // Tries the room or the tickets, again and again, until the link is back.
  async call() {
    if (this.#trying) return;
    this.#trying = true;
    let i = 0;
    while (!this.#ended && !this.#peer && (this.#dial || this.tickets.length)) {
      try {
        const peer = await (this.#dial?.() ?? redeem(this.tickets[i % this.tickets.length], i < 4 ? QUICK : 6000));
        if (this.#peer || this.#ended) peer.close();
        else this.attach(peer);
      } catch {
        await new Promise((done) => setTimeout(done, this.#dial ? pause(i) : lanPause(i)));
      }
      i++;
    }
    this.#trying = false;
  }

  end() {
    this.#ended = true;
    this.#spares.forEach((spare) => spare.cancel());
    const peer = this.#peer;
    this.#peer = null;
    setTimeout(() => peer?.close(), 300); // let the last message leave first
  }

  #receive(peer, msg) {
    if (this.#peer !== peer) return;
    if (msg.t === '~print') void this.#refill(String(msg.print));
    else if (msg.t === '~tickets') {
      if (!Array.isArray(msg.list)) return;
      this.tickets = msg.list.filter((t) => typeof t === 'string').slice(0, SPARES);
      this.onsave();
    } else this.onmessage(msg);
  }

  async #refill(print) {
    if (this.#print !== print) this.#spares.forEach((spare) => spare.cancel());
    this.#print = print;
    this.#spares = this.#spares.filter((spare) => !spare.dead);
    try {
      while (this.#spares.length < SPARES && !this.#ended) {
        this.#spares.push(await createSpare(print, {
          onopen: (peer) => this.attach(peer),
          onfail: () => this.#listen(),
        }));
      }
    } catch { /* this browser cannot do it */ }
    if (this.#ended) return this.#spares.forEach((spare) => spare.cancel());
    this.send({ t: '~tickets', list: this.#spares.map((spare) => spare.ticket) });
  }

  // Wakes the next spare. Only Firefox needs this.
  #listen() {
    if (!this.#peer) this.#spares.find((spare) => !spare.dead)?.listen();
  }
}
