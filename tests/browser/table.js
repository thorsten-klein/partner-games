// Shared parts of the browser tests: servers, devices, and joining a table.
import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { PeerServer } from 'peer';

// Firefox writes the first one when a spare link is not needed any more.
// Safari writes the second one when the other side reloads its page while a message leaves.
const NORMAL = /WebRTC: ICE failed|Error sending string through RTCDataChannel/;
const HARMLESS = /ResizeObserver loop/; // the page got a new size twice in a row
const ROOT = new URL('../../', import.meta.url).pathname;
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };

export const downloads = []; // all addresses that the server was asked for

// Cards of a theme stop in the middle, until the test calls the function that it gets.
let gate = null;
export function holdPictures() {
  let open;
  gate = new Promise((done) => { open = done; });
  return () => { gate = null; open(); };
}

async function answer(request, response) {
  downloads.push(request.url);
  let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  try {
    if (path.includes('..')) throw new Error('outside');
    const file = await readFile(ROOT + path);
    response.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] ?? 'application/octet-stream', 'content-length': file.length });
    if (gate && path.includes('/themes/') && path.endsWith('.webp')) {
      response.write(file.subarray(0, file.length / 2));
      await gate;
      response.end(file.subarray(file.length / 2));
    } else response.end(file);
  } catch {
    response.writeHead(404);
    response.end();
  }
}

// Text that a button would copy. Works without rights for the clipboard.
export const copied = (page, label) => page.evaluate((text) => new Promise((done) => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => done(value) } });
  [...document.querySelectorAll('.pairing:not([hidden]) button')].find((button) => button.textContent === text).click();
}), label);

export const inGame = (page) => page.waitForFunction(() => !document.querySelector('#game').hidden
  && !document.body.classList.contains('offline') && document.querySelector('#table .felt, #board .cell'));
export const isIn = (page) => page.waitForFunction(() => /You are in/.test(document.querySelector('#join-title').textContent)
  || !document.querySelector('#game').hidden);

// Starts the game from the page of its rules. Some games ask for the roles first:
// there the host takes one, normally the first, like the pilot or the ghost.
export async function begin(host, role = 0) {
  await host.click('#start');
  await host.waitForSelector('#start-roles:visible, #game:not([hidden])');
  if (!await host.locator('#start-roles').isVisible()) return;
  await host.locator('.role').nth(role).click();
  await expect(host.locator('.role.chosen')).toHaveCount(1);
  await host.click('#start-roles');
}

export const test = base.extend({
  // Each worker has its own servers on free ports.
  servers: [async ({}, use) => {
    const web = http.createServer(answer);
    await new Promise((done) => { web.listen(0, '127.0.0.1', done); });
    let peer;
    const peerPort = await new Promise((done) => { PeerServer({ port: 0, host: '127.0.0.1', path: '/' }, (server) => { peer = server; done(server.address().port); }); });
    await use({ url: `http://localhost:${web.address().port}/`, peerPort });
    web.closeAllConnections();
    web.close();
    peer.closeAllConnections?.();
    peer.close();
  }, { scope: 'worker' }],

  // Opens devices. After the test it checks that no page had an error.
  table: async ({ browser, contextOptions, viewport, hasTouch, locale, servers }, use) => {
    const errors = [];
    const contexts = [];
    const used = new Set(); // links
    const device = async (name, { way = 'scan', lang = 'en', ...options } = {}) => {
      const context = await browser.newContext({ ...contextOptions, viewport, hasTouch, locale, ...options });
      contexts.push(context);
      // Never use the public PeerJS server in tests.
      await context.route(/peerjs\.com/, (route) => { errors.push(`${name}: public PeerJS server`); route.abort(); });
      await context.routeWebSocket(/peerjs\.com/, () => { errors.push(`${name}: public PeerJS socket`); });
      await context.addInitScript(({ port, start }) => {
        for (const [key, value] of Object.entries(start)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
        let Local;
        Object.defineProperty(window, 'Peer', {
          configurable: true,
          get: () => Local,
          set(Peer) {
            Local = class extends Peer {
              constructor(id, more) { super(id, { ...more, host: 'localhost', port, path: '/', secure: false, config: { iceServers: [] } }); }
            };
          },
        });
      }, { port: servers.peerPort, start: { 'join-way': way, lang } });
      const page = await context.newPage();
      page.on('pageerror', (error) => { if (!HARMLESS.test(error.message)) errors.push(`${name}: ${error.message}`); });
      page.on('console', (message) => { if (message.type() === 'error' && !NORMAL.test(message.text())) errors.push(`${name}: ${message.text()}`); });
      page.on('dialog', (dialog) => { errors.push(`${name}: native dialog`); dialog.accept(); });
      return page;
    };
    const table = {
      device,
      url: servers.url,
      async host(name = 'Thea', options = {}) {
        const page = await device(name, options);
        await page.goto(servers.url);
        await page.locator('#lobby .qr svg').first().waitFor();
        await page.fill('#host-name', name);
        return page;
      },
      // Offline: the guest opens the link, the host enters the answer.
      async join(host, name, options) {
        const guest = await device(name, options);
        await host.locator('.pairing:not([hidden]) .qr svg').first().waitFor();
        // Each code is for one player. Wait for the new one.
        let link;
        await expect.poll(async () => { link = await copied(host, 'Copy link'); return used.has(link); }).toBe(false);
        used.add(link);
        await guest.goto(link);
        await guest.fill('#guest-name', name);
        await guest.click('#join-form .primary');
        await guest.locator('#join-pairing .qr svg').waitFor();
        const code = await copied(guest, 'Copy response');
        await host.click('text=No camera?');
        await host.fill('#reply-code', code);
        await host.click('dialog footer button:text("Connect")');
        await isIn(guest);
        // Both sides still swap the keys for coming back after a refresh. People are never that fast.
        await host.waitForFunction(() => {
          const saved = JSON.parse(sessionStorage.getItem('host-session') ?? localStorage.getItem('host-session'));
          return Object.values(saved.tickets).every((list) => list.length > 0);
        });
        return guest;
      },
      // Opens a game. `options` are the settings to pick, like { mission: 2 }.
      async start(host, id, options = {}) {
        if (await host.locator('#lobby').isVisible()) await host.click('#to-menu:not([disabled])');
        if (await host.locator('#setup').isVisible()) await host.click('#back'); // from the page of the last game
        await host.click(`.game-card.${id}`);
        await host.waitForSelector('#setup:not([hidden]) #start:not([disabled])');
        for (const [name, value] of Object.entries(options)) await host.locator(`#options label:has(input[name="${name}"][value="${value}"])`).click();
        await begin(host);
        await inGame(host);
      },
    };
    await use(table);
    await Promise.all(contexts.map((context) => context.close()));
    expect(errors).toEqual([]);
  },
});
export { expect };
