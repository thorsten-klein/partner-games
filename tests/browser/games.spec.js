// Plays each game by touch, upright and sideways, like people would.
import { GAMES } from '../../games.js';
import { step } from './people.js';
import { begin, downloads, expect, holdPictures, inGame, test } from './table.js';

const NAMES = ['Thea', 'Ben', 'Ida', 'Kim', 'Leo', 'Mia'];
const TIME = 15000; // of play for each game
// Harder variants, played with computer players.
const VARIANTS = { thegame: { fire: 'yes' }, hanabi: { rainbow: 1 }, mind: { blind: 1 }, crew: { mission: 16 }, bombbusters: { mission: 12 }, skyteam: { airport: 5 }, gang: { challenges: 1 }, belratti: { mode: 'master' }, adventure: { desert: 'B', fortress: 'B', forest: 'B', cave: 'B', heroes: 'first', specials: 'dragon,phantom,giant' }, bandido: { exits: 6 }, bandida: { mode: 'lovers' }, deepsea: { mission: 17 } };

// Draws some curves with one finger.
async function draw(page) {
  const pad = page.locator('.uv-pad');
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  const client = await page.context().newCDPSession(page);
  const touch = (type, angle) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: angle === null ? [] : [{ x: box.x + box.width * (0.5 + 0.38 * Math.cos(angle)), y: box.y + box.height * (0.5 + 0.38 * Math.sin(2 * angle)) }],
  });
  await touch('touchStart', 0);
  for (let angle = 0.2; angle < 6; angle += 0.2) await touch('touchMove', angle);
  await touch('touchEnd', null);
  await client.detach();
}

// Everyone plays until the time is over or the game ends. Returns the number of steps.
async function play(id, pages) {
  const end = Date.now() + TIME;
  let steps = 0;
  let refreshed = false;
  while (Date.now() < end && !await pages[0].locator('#after').isVisible()) {
    for (const page of pages) {
      const did = await page.evaluate(step, id);
      if (!did) continue;
      steps += 1;
      if (did === 'draw') await draw(page);
      else if (did !== 'type') {
        const target = page.locator('[data-tap]').first();
        // The screen may change while the finger moves. Then the target is gone, and that is fine.
        await target.tap({ timeout: 2500 }).catch(async (error) => {
          if (await target.count()) throw new Error(`cannot tap "${did}": ${error.message}`);
        });
      }
      // The screen can move under the finger, so a tap may open the chat. People just close it.
      const chat = page.locator('dialog.chat-modal');
      if (await chat.count()) {
        await page.keyboard.press('Escape');
        await expect(chat).toHaveCount(0);
      }
      expect(await page.locator('dialog.modal:not(.viewer, .night-result, .clue-modal, .word-modal)').allInnerTexts()).toEqual([]); // no complaint after a normal step
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the page is too wide').toBeLessThanOrEqual(page.viewportSize().width);
    }
    if (steps > 12 && !refreshed) {
      refreshed = true;
      await pages.at(-1).waitForTimeout(900);
      await pages.at(-1).reload();
      await inGame(pages.at(-1));
    }
    await pages[0].waitForTimeout(40);
  }
  return steps;
}

// Other missions with their own buttons. BOMBS=1-42 or FLIGHTS=1-23 plays these missions of
// Bomb Busters or airports of Sky Team.
const range = (text, usual) => {
  const [from, to] = (text ?? '').split('-').map(Number);
  return to ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : usual;
};
const MISSIONS = [
  ...[5, 24, 40].map((mission) => ['crew', { mission }]),
  ['dixit', {}], // with three players, as two play against the ghost rabbit
  ...range(process.env.BOMBS, [18, 20, 31, 35]).map((mission) => ['bombbusters', { mission }]),
  ...range(process.env.FLIGHTS, [18, 22, 23]).map((airport) => ['skyteam', { airport }]),
  ['gang', {}], // with three players, as two also have a secret hand
];
for (const [id, options] of MISSIONS) {
  test(`${id} ${JSON.stringify(options)}`, async ({ table }) => {
    const host = await table.host(NAMES[0], { isMobile: true });
    const pages = [host, await table.join(host, NAMES[1], { isMobile: true })];
    if (id !== 'skyteam') await host.click('#add-bot');
    await table.start(host, id, options);
    expect(await play(id, pages)).toBeGreaterThan(3);
    await expect(host.locator('#table')).not.toContainText('">');
  });
}

for (const { id, min } of GAMES) {
  test(`${id} with people`, async ({ table }) => {
    const host = await table.host(NAMES[0], { isMobile: true });
    const pages = [host];
    for (const name of NAMES.slice(1, Math.max(2, Math.min(4, min)))) pages.push(await table.join(host, name, { isMobile: true }));
    await table.start(host, id);
    await Promise.all(pages.map(inGame));
    // Duet can end with the first wrong word.
    expect(await play(id, pages)).toBeGreaterThan(id === 'duet' ? 1 : 3);
  });
  test(`${id} alone with computer players`, async ({ table }) => {
    const host = await table.host(NAMES[0], { isMobile: true });
    for (let i = 1; i < Math.max(2, min); i++) await host.click('#add-bot');
    await table.start(host, id, VARIANTS[id]);
    expect(await play(id, [host])).toBeGreaterThan(0);
    await expect(host.locator('#table')).not.toContainText('">'); // no broken HTML
  });
}

test('a new chat preview does not take the tap of a player', async ({ table }) => {
  const host = await table.host('Thea');
  const opened = await host.evaluate(async () => {
    const { createChat } = await import('./shared/chat.js');
    const button = document.createElement('button');
    const bubble = document.createElement('button');
    bubble.hidden = true;
    bubble.style.cssText = 'position: fixed; inset: 0; z-index: 99';
    document.body.append(button, bubble);
    const chat = createChat({ button, bubble, send() {} });
    const say = (n) => chat.update({ messages: Array.from({ length: n }, (_, i) => ({ n: i + 1, id: 'b', name: 'Ben', text: 'Hi' })), players: [], me: 'a' });
    const onTop = () => bubble.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2));
    say(1);
    say(2);
    const first = [bubble.hidden, onTop()];
    await new Promise((done) => { setTimeout(done, 1000); });
    return [...first, onTop()];
  });
  expect(opened).toEqual([false, false, true]); // seen at once, tapped a moment later
});

test('Bandido: the board gets bigger, and stays so after a card', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'bandido');
  const size = () => host.evaluate(() => { const box = document.querySelector('.bd-box'); return { card: document.querySelector('.bd-card').offsetWidth, out: box.scrollWidth - box.clientWidth, page: document.querySelector('#table').scrollWidth - document.querySelector('#table').clientWidth }; });
  const before = await size();
  await expect(host.locator('[data-board=fit]')).toBeDisabled();
  for (let i = 0; i < 4; i++) await host.click('[data-board=in]:not([disabled])', { timeout: 1000 }).catch(() => {});
  const big = await size();
  expect(big.card).toBeGreaterThan(before.card * 1.2);
  expect(big.out).toBeGreaterThan(20);
  expect(big.page).toBeLessThanOrEqual(2);
  for (let i = 0; i < 30 && await host.locator('.bd-card').count() < 3; i++) {
    const did = await host.evaluate(step, 'bandido');
    if (did) await host.locator('[data-tap]').first().click({ timeout: 1500 }).catch(() => {});
    await host.waitForTimeout(150);
  }
  expect(await host.locator('.bd-card').count()).toBeGreaterThan(2);
  expect((await size()).card).toBeCloseTo(big.card, -1);
  const seen = await host.evaluate(() => {
    const [box, card] = ['.bd-box', '.bd-card.new'].map((s) => document.querySelector(s).getBoundingClientRect());
    const [x, y] = [card.left + card.width / 2, card.top + card.height / 2];
    return x > box.left && x < box.right && y > box.top && y < box.bottom;
  });
  expect(seen, 'the new card is in sight').toBe(true);
  await host.screenshot({ path: `.local/farm/board-${info.project.name}.png` });
  await host.click('[data-board=fit]');
  expect((await size()).out).toBeLessThanOrEqual(1);
});

test('Bandido: the wheel zooms, the mouse pulls the board, and the picture buttons never shrink it', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'bandido');
  const look = () => host.evaluate(() => { const box = document.querySelector('.bd-box'); return { card: document.querySelector('.bd-card').offsetWidth, left: box.scrollLeft, top: box.scrollTop }; });
  const first = await look();
  await host.click('#pics-in');
  expect((await look()).card).toBeGreaterThan(first.card);
  await host.click('#zoom-fit');
  // The wheel, as if the mouse were over the board. WebKit on phones has no wheel.
  const wheel = (deltaY) => host.evaluate((y) => {
    const box = document.querySelector('.bd-box');
    const { left, top, width, height } = box.getBoundingClientRect();
    box.dispatchEvent(new WheelEvent('wheel', { deltaY: y, clientX: left + width / 2, clientY: top + height / 2, bubbles: true, cancelable: true }));
  }, deltaY);
  for (let i = 0; i < 8; i++) await wheel(-120);
  const big = await look();
  expect(big.card).toBeGreaterThan(first.card * 1.2);
  const box = await host.locator('.bd-box').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + Math.min(box.height / 2, 90)];
  await host.mouse.move(x, y);
  await host.mouse.down();
  await host.mouse.move(x - 20, y - 10, { steps: 3 });
  await host.mouse.move(x - 40, y - 20, { steps: 3 });
  await host.mouse.up();
  const moved = await look();
  expect(Math.abs(moved.left - big.left) + Math.abs(moved.top - big.top)).toBeGreaterThan(10);
  for (let i = 0; i < 12; i++) await wheel(120);
  expect((await look()).card).toBeCloseTo(first.card, 0);
});

test('Bandido: sideways, the own cards lie in one column', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'bandido');
  const cards = await host.locator('.bd-hand').evaluateAll((list) => list.map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.bottom]; }));
  if (info.project.name === 'landscape') {
    expect(new Set(cards.map(([left]) => Math.round(left))).size).toBe(1);
    for (const [, bottom] of cards) expect(bottom).toBeLessThanOrEqual(await host.evaluate(() => innerHeight));
  }
  for (let i = 0; i < 60 && await host.locator('.bd-card.ghost').count() === 0; i++) {
    const did = await host.evaluate(step, 'bandido');
    if (did) await host.locator('[data-tap]').first().click({ timeout: 1500 }).catch(() => {});
    await host.waitForTimeout(100);
  }
  await expect(host.locator('.own .cta .primary')).toBeInViewport();
  for (const card of await host.locator('.bd-hand').all()) await expect(card).toBeInViewport({ ratio: 0.95 });
  await host.screenshot({ path: `.local/farm/column-${info.project.name}.png` });
});

for (const [width, height] of [[1920, 950], [1366, 650], [820, 1180], [844, 390], [390, 760]]) {
  test(`Bandido: no zoom step makes anything smaller, ${width} x ${height}`, async ({ table }, info) => {
    const host = await table.host('Thea');
    await host.setViewportSize({ width, height });
    await host.click('#add-bot');
    await table.start(host, 'bandido');
    // Some games are over after a few cards. Then the next one starts. At the end it is the own turn, so nothing moves.
    const ready = async () => await host.locator('.bd-card').count() >= 6 && await host.locator('.bd-hand:enabled').count() > 0;
    for (let i = 0; i < 150 && !await ready(); i++) {
      const again = host.locator('#after button', { hasText: /Play again|Now with/ });
      if (await again.isVisible()) { await again.click(); await inGame(host); }
      const did = await host.evaluate(step, 'bandido');
      if (did) await host.locator('[data-tap]').first().click({ timeout: 1500 }).catch(() => {});
      await host.waitForTimeout(100);
    }
    // The real size on the screen: a card on the table, a card in the hand, and the text.
    const look = () => host.evaluate(() => {
      const long = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return Math.round(Math.max(r.width, r.height)); };
      return [long('.bd-card'), long('.bd-hand'), Math.round(parseFloat(getComputedStyle(document.querySelector('.bd-table .stat')).fontSize) * document.querySelector('#table').style.zoom)];
    });
    for (const button of ['#zoom-in', '#pics-in', '[data-board=in]', 'wheel']) {
      let before = await look();
      const rows = [before.join()];
      for (let i = 0; i < 3; i++) {
        if (button === 'wheel') {
          await host.evaluate(() => {
            const box = document.querySelector('.bd-box');
            const { left, top, width: w, height: h } = box.getBoundingClientRect();
            box.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: left + w / 2, clientY: top + h / 2, bubbles: true, cancelable: true }));
          });
        } else if (await host.locator(button).isEnabled()) await host.click(button);
        await host.waitForTimeout(250);
        const now = await look();
        rows.push(now.join());
        now.forEach((size, k) => expect(size, `${button}, step ${i + 1}, ${['table', 'hand', 'text'][k]}: ${rows.join(' ')}`).toBeGreaterThanOrEqual(before[k] - 1));
        if (!i) expect(now[0], `${button}: ${rows.join(' ')}`).toBeGreaterThan(before[0]);
        before = now;
      }
      if (button === 'wheel') await host.screenshot({ path: `.local/farm/steps-${width}-${info.project.name}.png` });
      if (await host.locator('[data-board=fit]').isEnabled()) await host.click('[data-board=fit]');
      if (await host.locator('#zoom-fit').isVisible()) await host.click('#zoom-fit');
      await host.waitForTimeout(250);
    }
  });
}

test('the host turns the chat off and on for all', async ({ table }, info) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await table.start(host, 'hanabi');
  await guest.click('#chat');
  await expect(guest.locator('dialog.chat-modal')).toBeVisible();
  await expect(guest.locator('.chat-power')).toHaveCount(0); // only the host has the switch
  await host.click('#chat');
  const power = host.getByRole('switch', { name: 'Chat for all' });
  await expect(power).toBeChecked();
  await host.locator('.chat .send input').fill('Hello Ben');
  await host.keyboard.press('Enter');
  // Each message shows when it was written.
  for (const page of [host, guest]) await expect(page.locator('.chat-list li', { hasText: 'Hello Ben' }).locator('time')).toHaveText(/^\d\d:\d\d$/);
  await host.screenshot({ path: `.local/farm/chat-on-${info.project.name}.png` });
  await power.click();
  await expect(power).not.toBeChecked();
  await expect(guest.locator('dialog.chat-modal')).toHaveCount(0);
  await expect(guest.locator('#chat')).toBeHidden();
  await expect(host.locator('.chat-is-off')).toBeVisible();
  await expect(host.locator('.chat .send')).toBeHidden();
  await host.screenshot({ path: `.local/farm/chat-off-${info.project.name}.png` });

  // It stays off after a refresh. The host still has the button, and can turn it on again.
  await host.reload();
  await host.click('#chat');
  await expect(power).not.toBeChecked();
  await expect(guest.locator('#chat')).toBeHidden();
  await power.click();
  await expect(host.locator('.chat .send')).toBeVisible();
  await expect(guest.locator('#chat')).toBeVisible();
});

test('The Mind counts down, then the pile shows who played what', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'mind');
  await host.click('text=I am ready');
  await expect(host.locator('.big-count')).toBeVisible();
  await expect(host.locator('.mind-play')).toBeDisabled();
  await host.click('.mind-play:not([disabled])');
  await host.click('.mind-pile:not([disabled])');
  await expect(host.locator('dialog .mind-log')).toContainText('Thea');
});

test('Hanabi: private notes stay after a refresh, the history opens', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'hanabi');
  await expect(host.locator('.held-own').first()).toBeVisible();
  await host.click('#notes');
  await host.locator('.held-own .card').nth(1).click({ force: true }); // the card itself does not take taps now
  await host.click('dialog [data-color=blue]');
  await host.fill('dialog input', 'Keep this');
  await host.click('dialog footer .primary');
  await expect(host.locator('.held-own .note-flag')).toHaveText('Keep this');
  await host.click('#notes');
  await host.reload();
  await expect(host.locator('.held-own .note-flag')).toHaveText('Keep this');
  await host.click('header .mini:not([disabled])');
  await host.locator('.clue-row button').first().click();
  await host.click('#story');
  await expect(host.locator('dialog .happened li').last()).toContainText('You to');
});

test('Hanabi: the chosen size of the cards stays after the turns of others, and A is the newest card', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'hanabi');
  await expect(host.locator('.held-own .card-letter')).toHaveText(['A newest', 'B', 'C', 'D', 'E']);
  // With all tokens there, a card can still be thrown away.
  await host.locator('.held-own .card').nth(2).click();
  await host.getByRole('button', { name: 'Throw away' }).click();
  await host.locator('.trash summary').click();
  await expect(host.locator('.trash')).toHaveAttribute('open');
  const mine = host.locator('.own header', { hasText: 'Your turn' });
  await mine.waitFor();
  await expect(host.locator('.trash')).toHaveAttribute('open'); // it stays open after the turn of another player
  const size = () => host.evaluate(() => Math.round(document.querySelector('.held-own .card').getBoundingClientRect().width));
  const before = await size();
  await host.click('#pics-in');
  await host.click('#pics-in');
  const chosen = await size();
  expect(chosen).toBeGreaterThan(before);
  for (let i = 0; i < 2; i++) {
    await host.locator('header .mini:not([disabled])').first().click();
    await host.locator('.clue-row button').first().click();
    await mine.waitFor();
    expect(await size()).toBe(chosen);
  }
});

test('Hanabi: the cards never change their size by themselves', async ({ table }) => {
  const host = await table.host('Thea', { viewport: { width: 1280, height: 800 } });
  await host.click('#add-bot');
  await table.start(host, 'hanabi');
  await host.evaluate(() => {
    window.sizes = new Set();
    const wide = (name) => Math.round(document.querySelector(name).getBoundingClientRect().width);
    const look = () => { window.sizes.add(['.held-own .card', '.held .card', '.fire .card'].map(wide).join(' ')); requestAnimationFrame(look); };
    look();
  });
  for (let i = 0; i < 3; i++) {
    await host.locator('.own header', { hasText: 'Your turn' }).waitFor();
    await host.locator('.held-own .card').nth(1).click();
    await host.locator('header .mini:not([disabled])').first().click();
    await host.locator('.clue-row button').first().click();
  }
  await host.setViewportSize({ width: 1280, height: 740 }); // like the bar of a phone
  await host.waitForTimeout(300);
  expect(await host.evaluate(() => [...window.sizes])).toHaveLength(1);
  // All cards on the table have the same size.
  const widths = await host.evaluate(() => [...document.querySelectorAll('.held-own .card, .held .card, .fire .card')].map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(new Set(widths).size, widths.join(' ')).toBe(1);
  // More fireworks do not move the cards.
  const places = () => host.evaluate(() => [...document.querySelectorAll('.fire .card')].map((node) => { const { x, y } = node.getBoundingClientRect(); return [Math.round(x), Math.round(y)]; }));
  const before = await places();
  await host.evaluate(() => document.querySelectorAll('.burst').forEach((sky, i) => { sky.innerHTML = document.querySelector('.fire .card .art').outerHTML.repeat(i + 1); }));
  expect(await places()).toEqual(before);
});

test('the chat button does not cover the button at the bottom', async ({ table }) => {
  const host = await table.host('Thea');
  for (let i = 0; i < 2; i++) await host.click('#add-bot');
  const apart = async (button) => {
    await expect(host.locator('#chat')).toBeVisible();
    await expect(host.locator(button)).toBeVisible();
    for (const at of [0, 1e5]) {
      await host.evaluate((y) => scrollTo(0, y), at);
      const [a, b] = [await host.locator('#chat').boundingBox(), await host.locator(button).boundingBox()];
      const free = a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height;
      expect(free, `${button} ${at} ${JSON.stringify([a, b])}`).toBe(true);
    }
  };
  await host.click('#to-menu');
  await host.click('.game-card.landmarks');
  await apart('#start');
  await host.click('#start');
  await apart('#start-roles');
});

test('windows with a text field move up when the keyboard of a phone opens', async ({ table }) => {
  const host = await table.host('Thea');
  await host.emulateMedia({ reducedMotion: 'reduce' });
  await host.click('#add-bot');
  await table.start(host, 'sokleever');
  // A test has no real keyboard. So it only tells the page that the lower part is covered.
  const keyboard = (high) => host.evaluate((cover) => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - cover });
    visualViewport.dispatchEvent(new Event('resize'));
  }, high);
  const high = host.viewportSize().height;
  const free = Math.round(high * 0.55);
  const windows = {
    clue: () => host.locator('.clue-list button').first().click(),
    chat: () => host.click('#chat'),
    settings: () => host.click('#settings'),
  };
  for (const [name, open] of Object.entries(windows)) {
    await open();
    const dialog = host.locator('dialog.modal');
    const field = dialog.locator('input:not([type=radio], [type=checkbox], [type=range])').first();
    await field.focus();
    const before = await dialog.boundingBox();
    await keyboard(high - free);
    const box = await dialog.boundingBox();
    expect(box.y, name).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, name).toBeLessThanOrEqual(free);
    // Nothing covers the field, also not the head or the foot of the window.
    expect(await field.evaluate((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [y + 2, y + height - 2].every((at) => document.elementFromPoint(x + width / 2, at) === node);
    }), `${name}: the field is free`).toBe(true);
    await keyboard(0);
    expect(await dialog.boundingBox(), name).toEqual(before);
    await host.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('The Game: open cards, new settings in a running game, and a move back', async ({ table }) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await table.start(host, 'thegame');
  await expect(host.locator('#extras')).toBeHidden();
  // The host turns on two kinds of extra help.
  await host.click('#settings');
  for (const name of ['x_rest', 'x_undo', 'x_clock']) await host.locator(`dialog [data-rule=${name}] label`).nth(1).click();
  await host.click('dialog footer .primary');
  await host.click('[data-extra=rest]');
  await expect(host.locator('dialog .x-numbers span:not(.gone)')).toHaveCount(98);
  await host.click('dialog header .icon-button');
  await expect(guest.locator('[data-extra=rest]')).toBeVisible();
  await expect(guest.locator('.x-clock')).toContainText('0:');
  // Others see the rules, but cannot change them.
  await guest.click('#settings');
  await expect(guest.locator('dialog [data-rule=least] input').first()).toBeDisabled();
  await guest.click('dialog footer .primary');
  // Play a card and take it back.
  const player = await host.locator('.tg-pile.up').count() && await host.locator('.sheet.my-turn').count() ? host : guest;
  const before = await player.locator('.sheet.own .card').allTextContents();
  await player.locator('.sheet.own .card').first().click();
  await player.locator('.tg-pile.target').first().click();
  await expect(player.locator('.sheet.own .card')).toHaveCount(before.length - 1);
  await player.click('#take-back');
  await expect(player.locator('.sheet.own .card')).toHaveText(before);
  await expect(player.locator('#take-back')).toHaveCount(0);
});

test('a rule that is fixed in a running game is grey', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'hanabi');
  await host.click('#settings');
  await expect(host.locator('dialog [data-rule=fuses]')).toHaveClass(/locked/);
  await expect(host.locator('dialog [data-rule=fuses] input').first()).toBeDisabled();
  await expect(host.locator('.memory')).toHaveCount(0); // at first only what the clues said
  await host.locator('dialog [data-rule=memory] label').nth(1).click();
  await host.click('dialog footer .primary');
  await expect(host.locator('.memory').first()).toBeVisible();
});

test('Mysterium: look at the pictures in full size and select them there', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'mysterium');
  const cards = host.locator('.dream-card');
  const viewer = host.locator('dialog.viewer');
  const [select, apply, next] = ['footer button:not(.primary, .viewer-step)', '.primary', '.viewer-step >> nth=1'].map((name) => viewer.locator(name));
  await cards.first().tap(); // a tap on the table still selects
  await expect(cards.first()).toHaveClass(/chosen/);
  await host.click('[data-details]');
  const size = await viewer.locator('.viewer-picture').boundingBox();
  const view = host.viewportSize();
  expect(size.width * size.height).toBeGreaterThan(view.width * view.height * 0.65);
  // The header and the footer are on the screen, and nothing scrolls.
  for (const part of ['header', 'footer']) await expect(viewer.locator(part)).toBeInViewport({ ratio: 1 });
  expect(await viewer.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
  await expect(select).toHaveText('Deselect (1)');
  // The frame is around the picture only, and a badge is on it.
  await expect(viewer.locator('.viewer-badge')).toHaveText('Selected');
  const frame = await viewer.locator('.viewer-frame.chosen').boundingBox();
  expect(frame.width / frame.height).toBeCloseTo(2 / 3, 1);
  await next.tap();
  await expect(viewer.locator('img')).toHaveAttribute('src', await cards.nth(1).locator('img').getAttribute('src'));
  // A tap on the black area goes back and on, a tap on the picture selects it.
  const name = viewer.locator('header small');
  const dark = (x) => viewer.locator('.viewer-picture').tap({ position: { x: size.width * x, y: 12 } });
  await dark(0.05);
  await expect(name).toHaveText('1 / 7');
  await expect(viewer.locator('.viewer-badge')).toBeVisible();
  await dark(0.95);
  await expect(name).toHaveText('2 / 7');
  await viewer.locator('.viewer-frame').tap();
  await expect(name).toHaveText('2 / 7');
  await expect(select).toHaveText('Deselect (2)');
  await viewer.locator('.icon-button').tap(); // closing changes nothing
  await expect(host.locator('.dream-card.chosen')).toHaveCount(1);
  await host.click('[data-details]');
  await next.tap();
  await select.tap();
  await apply.tap();
  await expect(viewer).toHaveCount(0);
  await expect(host.locator('.dream-card.chosen')).toHaveCount(2);
  // The ghost cannot select the person, the place and the item. One click opens them, a double click, too.
  for (const kind of ['character', 'location', 'object']) {
    for (const way of ['click', 'dblclick']) {
      const face = host.locator(`.part img[src*="/${kind}/"]`).first();
      await face[way]();
      await expect(viewer.locator('img')).toHaveAttribute('src', await face.getAttribute('src'));
      await host.waitForTimeout(400);
      await expect(viewer.locator('img')).toHaveAttribute('src', await face.getAttribute('src')); // still the same one
      await viewer.locator('.icon-button').click();
      await expect(viewer).toHaveCount(0);
    }
  }
  await host.locator('.part .photo').first().click();
  await host.waitForTimeout(400);
  const [number, cross] = [await viewer.locator('header small').boundingBox(), await viewer.locator('.icon-button').boundingBox()];
  expect(number.x + number.width <= cross.x + 1 || number.y >= cross.y + cross.height, 'the number is on the cross').toBe(true);
  await expect(apply).toHaveCount(0);
  await viewer.locator('.icon-button').tap();
  await expect(viewer).toHaveCount(0);
});

test('zooming in wraps the game, nobody scrolls to the side', async ({ table }) => {
  test.slow();
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  for (const id of ['mysterium', 'hanabi', 'crew', 'bombbusters', 'paleo', 'sokleever', 'landmarks']) {
    await table.start(host, id);
    const size = () => host.evaluate(() => ({
      zoom: Number(document.querySelector('#table').style.zoom),
      wide: Math.max(...['html', '#stage', '#table'].map((name) => { const node = document.querySelector(name); return node.scrollWidth - node.clientWidth; })),
    }));
    const before = await size();
    for (let i = 0; i < 3; i++) {
      const bigger = host.locator('#zoom-in');
      if (await bigger.isEnabled()) await bigger.click();
      expect((await size()).wide, `${id} is too wide`).toBeLessThanOrEqual(2);
    }
    expect((await size()).zoom, id).toBeGreaterThanOrEqual(before.zoom * (id === 'mysterium' || id === 'hanabi' ? 1.1 : 1));
    await host.click('#back');
    await host.locator('dialog footer button').last().click();
    await host.locator('#setup').waitFor();
  }
});

test('the button "Fit to screen" comes last, the other zoom buttons stay in place', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'hanabi');
  const box = (id) => host.locator(id).boundingBox();
  const before = [await box('#zoom-in'), await box('#zoom-out')];
  await host.click('#zoom-out');
  expect([await box('#zoom-in'), await box('#zoom-out')]).toEqual(before);
  const fit = await box('#zoom-fit');
  const view = host.viewportSize();
  if (view.width > view.height) expect(fit.y).toBeGreaterThanOrEqual(before[1].y + before[1].height - 1); // below
  else expect(fit.x).toBeGreaterThanOrEqual(before[0].x + before[0].width - 1); // at the end of the bar
  expect(fit.y + fit.height).toBeLessThanOrEqual(view.height);
  await host.click('#zoom-fit');
  await expect(host.locator('#zoom-fit')).toBeHidden();
});

test('the round buttons never overlap, and the pictures have their own size', async ({ table }) => {
  test.slow();
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  const apart = async (id) => {
    const bad = await host.evaluate(() => {
      const shown = [...document.querySelectorAll('#rail button, #crew .chip')].filter((node) => node.offsetWidth && node.checkVisibility());
      const crew = document.querySelector('#crew').getBoundingClientRect(); // it can scroll, so parts are cut off
      const boxes = shown.map((node) => {
        const { left, right, top, bottom } = node.getBoundingClientRect();
        return node.id ? [node.id, { left, right, top, bottom }] : ['player', { left: Math.max(left, crew.left), right: Math.min(right, crew.right), top, bottom }];
      }).filter(([, x]) => x.right > x.left);
      const chat = document.querySelector('#chat').getBoundingClientRect();
      if (innerWidth - chat.right > 20 || innerHeight - chat.bottom > 20) return ['the chat is not in the corner'];
      const hits = boxes.flatMap(([a, x], i) => boxes.slice(i + 1).filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([b]) => `${a} on ${b}`));
      return [...hits, ...boxes.filter(([, x]) => x.left < 0 || x.top < 40 || x.right > innerWidth || x.bottom > innerHeight).map(([a]) => `${a} is outside`)];
    });
    expect(bad, id).toEqual([]);
  };
  const upright = host.viewportSize().height > host.viewportSize().width;
  for (const id of ['mysterium', 'hanabi', 'dixit', 'belratti']) {
    await table.start(host, id);
    await host.evaluate(() => { for (const name of ['story', 'notes']) document.getElementById(name).hidden = false; }); // all of them at once
    await apart(id);
    await host.click('#zoom-in');
    await expect(host.locator('#zoom-fit')).toBeVisible();
    await apart(`${id}, zoomed`);
    const [width, height] = upright ? [360, 640] : [667, 331]; // a small phone
    const view = host.viewportSize();
    await host.setViewportSize({ width, height });
    await apart(`${id} on a small phone`);
    await host.setViewportSize(view);
    await host.click('#zoom-fit');
    if (id !== 'hanabi') {
      const sizes = () => host.evaluate(() => [document.querySelector('#table :is(.dream-card, .be-card, .be-theme)').getBoundingClientRect().width, document.querySelector('#table').style.zoom, document.querySelector('#table').scrollWidth - document.querySelector('#table').clientWidth]);
      const before = await sizes();
      // The first click makes each group of pictures bigger, never smaller. Also on a wide screen.
      const widths = () => host.evaluate(() => ['.dreams .dream-card', '.part', '.my-row button', '.be-themes', '.be-hand > *'].map((name) => document.querySelector(`#table ${name}`)?.getBoundingClientRect().width ?? 0));
      for (const wide of [view, { width: 1400, height: 900 }]) {
        await host.setViewportSize(wide);
        await host.waitForTimeout(250); // the page takes its new size
        const start = await widths();
        await host.click('#pics-in');
        (await widths()).forEach((now, i) => { if (start[i]) expect(now, `${id} at ${wide.width}, group ${i}`).toBeGreaterThan(start[i] * 1.05); }); // one step is 10%
        await host.click('#pics-out');
      }
      await host.setViewportSize(view);
      await host.waitForTimeout(250);
      const photo = () => host.locator('.part .photo img').first().evaluate((node) => node.getBoundingClientRect().width);
      const small = id === 'mysterium' ? await photo() : 0;
      for (let i = 0; i < 3; i++) await host.click('#pics-in');
      if (small) expect(await photo()).toBeGreaterThan(small * 1.25);
      const after = await sizes();
      expect(after[0], id).toBeGreaterThan(before[0] * 1.2);
      expect(after[1], 'the text keeps its size').toBe(before[1]);
      expect(after[2]).toBeLessThanOrEqual(2);
      await host.click('#zoom-in');
      await host.click('#zoom-fit'); // resets the text and the pictures
      await expect(host.locator('#zoom-fit')).toBeHidden();
      await expect(host.locator('#table')).not.toHaveClass(/pics|zoomed/);
      expect((await sizes())[0], id).toBeCloseTo(before[0], 0);
    }
    await host.click('#back');
    await host.locator('dialog footer button').last().click();
    await host.locator('#setup').waitFor();
  }
});

test('Mysterium: all pictures can get a private note', async ({ table }) => {
  const seer = await table.host('Thea');
  await seer.click('#add-bot');
  const mark = async (place, words) => {
    await seer.locator('#notes').tap();
    await expect(seer.locator('#noting-bar')).toBeVisible();
    // New pictures may come at any time. So stay with this one.
    const key = await seer.locator(place).first().evaluate((it) => it.dataset.note);
    const node = seer.locator(`#table [data-note="${key}"]`).first();
    await node.evaluate((it) => it.scrollIntoView({ block: 'center' }));
    const box = await node.boundingBox();
    await seer.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); // a real finger on this place
    await expect(seer.locator('dialog.viewer')).toHaveCount(0);
    await seer.fill('dialog input', words);
    await seer.click('dialog footer .primary');
    await expect(node.locator('.note-flag')).toHaveText(words);
    await seer.click('#noting-bar button');
  };
  // The ghost marks an own picture and a person.
  await table.start(seer, 'mysterium');
  const shape = (kind) => seer.locator(`.part img[src*="/${kind}/"]`).first().evaluate((node) => { const box = node.getBoundingClientRect(); return box.width / box.height; });
  expect(await shape('object')).toBeCloseTo(2 / 3, 1); // the whole picture, not cut
  expect(await shape('character')).toBeCloseTo(3 / 2, 1);
  const high = (kind) => seer.locator(`.part img[src*="/${kind}/"]`).first().evaluate((node) => node.getBoundingClientRect().height);
  const even = async () => expect(Math.abs(await high('object') - await high('character'))).toBeLessThan(2.5);
  await even();
  await seer.click('#pics-in');
  await even();
  await seer.click('#zoom-fit');
  await mark('.hand-strip .dream-card', 'For later');
  await mark('.part [data-note]', 'Is hard');
  await expect(seer.locator('.dream-card.chosen')).toHaveCount(0);
  // A seer marks a card to guess and a vision.
  await seer.click('#back');
  await seer.locator('dialog footer button').last().click();
  await begin(seer, 1);
  await seer.locator('.my-row + .row [data-details]').first().waitFor({ timeout: 20000 });
  await mark('.my-row [data-note]', 'Not this one');
  await mark('.vision', 'Blue');
});

test('a double click on a picture opens it, and selects nothing', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  const viewer = host.locator('dialog.viewer');
  await table.start(host, 'mysterium');
  const card = host.locator('.hand-strip .dream-card').nth(1);
  // Not even for a moment.
  await host.evaluate(() => { window.seen = 0; new MutationObserver(() => { window.seen += document.querySelectorAll('.dream-card.chosen').length; }).observe(document.querySelector('#table'), { subtree: true, childList: true, attributes: true }); });
  await card.dblclick();
  await expect(viewer.locator('img')).toHaveAttribute('src', await card.locator('img').getAttribute('src'));
  await expect(viewer.locator('footer button')).toHaveCount(4); // here people can select it, too
  await viewer.locator('.icon-button').click();
  await expect(host.locator('.dream-card.chosen')).toHaveCount(0);
  expect(await host.evaluate(() => window.seen), 'the card was selected for a moment').toBe(0);
  // Fast single clicks on two cards select both.
  await host.waitForTimeout(500);
  await host.locator('.hand-strip .dream-card').nth(0).click();
  await card.click();
  await expect(host.locator('.dream-card.chosen')).toHaveCount(2);
  const leave = async () => { await host.click('#back'); await host.locator('dialog footer button').last().click(); };
  await leave();
  // A seer: one click selects, two clicks only look. A button decides.
  await begin(host, 1);
  await host.locator('.my-row + .row [data-details]').first().waitFor({ timeout: 20000 });
  const face = host.locator('.my-row:has(button:enabled) button').first();
  await face.dblclick();
  await expect(viewer).toBeVisible();
  await viewer.locator('.icon-button').click();
  await host.waitForTimeout(500);
  await expect(host.locator('.seat.turn .my-row .chosen')).toHaveCount(0); // only the own cases
  const take = host.locator('.seat.turn').getByRole('button', { name: 'Take this card' });
  await expect(take).toBeDisabled();
  await face.click();
  await expect(host.locator('.seat.turn .my-row .chosen')).toHaveCount(1);
  await host.locator('.seat.turn .my-row + .row [data-details]').click(); // all cards in full size
  await expect(viewer.locator('.viewer-badge')).toBeVisible();
  await viewer.locator('.icon-button').click();
  await host.locator('.seat.turn .visions + .row [data-details]').click(); // the dream pictures, only to look
  await expect(viewer.locator('.primary')).toHaveCount(0);
  await viewer.locator('.icon-button').click();
  await take.click();
  await expect(host.locator('.seat.turn')).toHaveCount(0);
});

test('the picture window zooms with buttons, two fingers and the wheel', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'mysterium');
  await host.click('[data-details]');
  const viewer = host.locator('dialog.viewer');
  const frame = viewer.locator('.viewer-frame');
  const wide = async () => (await frame.boundingBox()).width;
  // Until the picture is loaded, the window does not know its shape.
  await expect.poll(() => frame.locator('img').evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect.poll(wide).toBeGreaterThan(100);
  const normal = await wide();
  const [smaller, bigger] = [0, 1].map((i) => viewer.locator('.viewer-zoom button').nth(i));
  await expect(smaller).toBeDisabled();
  await bigger.tap();
  await bigger.tap();
  expect(await wide()).toBeCloseTo(normal * 2.25, 0);
  // One finger moves the big picture. It selects nothing and does not go to the next one.
  const stage = await viewer.locator('.viewer-picture').boundingBox();
  const [x, y] = [stage.x + stage.width / 2, stage.y + stage.height / 2];
  const client = await host.context().newCDPSession(host);
  const touch = (type, ...points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) });
  const before = await frame.boundingBox();
  await touch('touchStart', [x, y]);
  for (let i = 1; i < 6; i++) await touch('touchMove', [x, y - i * 12]);
  await touch('touchEnd');
  expect((await frame.boundingBox()).y).toBeLessThan(before.y - 20);
  await expect(viewer.locator('header small')).toHaveText('1 / 7');
  await expect(viewer.locator('.viewer-badge')).toBeHidden();
  // In a zoomed picture, a tap does nothing. The buttons below still work.
  await host.waitForTimeout(400);
  for (const part of [0.05, 0.5, 0.95]) await host.touchscreen.tap(stage.x + stage.width * part, y);
  await expect(viewer.locator('header small')).toHaveText('1 / 7');
  await expect(viewer.locator('.viewer-badge')).toBeHidden();
  const select = viewer.locator('footer button:not(.primary, .viewer-step)');
  await select.tap();
  await expect(viewer.locator('.viewer-badge')).toBeInViewport({ ratio: 1 });
  await select.tap();
  await expect(viewer.locator('.viewer-badge')).toBeHidden();
  await viewer.locator('.viewer-step').last().tap();
  await expect(viewer.locator('header small')).toHaveText('2 / 7');
  await viewer.locator('.viewer-step').first().tap();
  await expect(viewer.locator('header small')).toHaveText('1 / 7');
  await bigger.tap();
  await bigger.tap();
  // Two fingers.
  await host.waitForTimeout(400); // the browser still looks for a fling
  await smaller.tap();
  await expect.poll(wide).toBeCloseTo(normal * 1.5, 0);
  await smaller.tap();
  await expect.poll(wide).toBeCloseTo(normal, 0);
  await touch('touchStart', [x - 30, y], [x + 30, y]);
  for (let i = 1; i < 6; i++) await touch('touchMove', [x - 30 - i * 10, y], [x + 30 + i * 10, y]);
  await touch('touchEnd');
  expect(await wide()).toBeGreaterThan(normal * 2);
  await expect(viewer.locator('.viewer-badge')).toBeHidden();
  expect(await host.evaluate(() => visualViewport.scale), 'the page itself does not zoom').toBe(1);
  // The next picture starts in its normal size. Then the wheel.
  await host.waitForTimeout(400);
  await viewer.locator('.viewer-step').last().tap();
  expect(await wide()).toBeCloseTo(normal, 0);
  await host.mouse.move(x, y);
  await host.mouse.wheel(0, -300);
  await expect.poll(wide).toBeGreaterThan(normal * 1.5);
});

test('Sky Team: each part has a short help, and flaps show their order', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'skyteam');
  const box = host.locator('#tip-box');
  const titles = host.locator('.cockpit .tip, .flight-plan .tip');
  expect(await titles.count()).toBeGreaterThanOrEqual(9);
  for (const title of await titles.all()) {
    // The page may be drawn again when the computer player acts. Then people tap once more.
    await expect(async () => {
      await title.scrollIntoViewIfNeeded({ timeout: 1500 });
      await title.click({ timeout: 1500 });
      await expect(box).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 12000 });
    await host.evaluate(() => dispatchEvent(new Event('scroll'))); // a late one does no harm
    await expect(box).toBeVisible();
    await expect(box).toHaveText(/\w.{20}/);
    await expect(box).toBeInViewport({ ratio: 1 });
  }
  await host.locator('.stats').first().click({ position: { x: 2, y: 2 } });
  await expect(box).toBeHidden();
  await expect(host.locator('.gauge', { hasText: 'Flaps' }).locator('.later')).toHaveCount(3);
  await expect(host.locator('.gauge', { hasText: 'Gear' }).locator('.later')).toHaveCount(0);
});

test('old files in the browser: the page gets the new ones by itself', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  let old = true;
  await host.route('**/skyteam/rules.js', async (route) => {
    if (!old) return route.continue();
    old = false; // an old file without a part that the new game needs
    const answer = await route.fetch();
    return route.fulfill({ response: answer, body: (await answer.text()).replace('export function flightPlan', 'function flightPlan') });
  });
  await host.click('#to-menu');
  const again = host.waitForEvent('load');
  await host.click('.game-card.skyteam');
  await again;
  await host.click('.game-card.skyteam');
  await expect(host.locator('#start')).toBeVisible();
  await expect(host.locator('dialog')).toHaveCount(0);
});

test('selecting text does not close a modal, a click next to it does', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#settings');
  const modal = host.locator('dialog.modal');
  const middle = async (part) => { const box = await modal.locator(part).first().boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
  const box = await modal.boundingBox();
  const body = await middle('.modal-body label');
  const title = await middle('header h2');
  // From the text to the title, back, and out of the modal.
  for (const [from, to] of [[body, title], [title, body], [title, [box.x + box.width / 2, 2]], [body, [1, 1]]]) {
    await host.mouse.move(...from);
    await host.mouse.down();
    await host.mouse.move(...to, { steps: 5 });
    await host.mouse.up();
    await expect(modal).toBeVisible();
  }
  await host.mouse.click(1, 1);
  await expect(modal).toHaveCount(0);
});

test('The Crew: the own cards have a title, and the robot is explained', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'crew');
  await expect(host.locator('.seat.mine > header b').first()).toHaveText('Your cards');
  await expect(host.locator('.seat.mine .count')).toHaveText(/^\(1[34] cards\)$/);
  await expect(host.locator('.seat.mine .to-do')).not.toBeEmpty();
  await expect(host.locator('.crew-seat > .third')).toContainText('The robot is the third player');
  // The own cards are at the bottom, in sight, and as wide as the table.
  const own = host.locator('.seat.mine');
  await expect(own).toBeInViewport({ ratio: 0.99 });
  const [cards, all] = [await own.boundingBox(), await host.locator('#table').boundingBox()];
  expect(cards.width).toBeGreaterThan(all.width * 0.9);
  expect(cards.y).toBeGreaterThan(host.viewportSize().height * 0.4);
});

test('the own player has "(You)" behind the name, on each device', async ({ table }) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await expect(host.locator('.player-list').first()).toContainText('Thea (You)');
  await table.start(host, 'mind');
  for (const [page, me, other] of [[host, 'Thea', 'Ben'], [guest, 'Ben', 'Thea']]) {
    await expect(page.locator('#crew .you')).toHaveCount(1);
    // A phone on its side has no footer.
    if (await page.locator('#footer').isVisible()) await expect(page.locator('#crew .you')).toBeVisible();
    await expect(page.locator('#crew .chip', { has: page.locator('.you') })).toContainText(me);
    await expect(page.locator('#crew')).not.toContainText(`${other} (You)`);
    await expect(page.locator('#table')).not.toContainText(`${other} (You)`);
  }
});

test('The Crew: the robot keeps its cards after the first trick', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'crew');
  const robot = host.locator('.crew-seat', { has: host.locator('.robot') });
  await expect(robot).toContainText('7 open, 7 hidden');
  const go = host.locator('button.task:not(:disabled), .hand button:not(:disabled), .robot button:not(:disabled)').first();
  await expect.poll(async () => {
    await go.click({ timeout: 300 }).catch(() => {});
    return host.locator('.stats').textContent();
  }, { timeout: 25000 }).toMatch(/Tricks left\s*12/);
  await expect(robot).toContainText('7 open, 6 hidden');
  await expect(robot.locator('.robot .card')).toHaveCount(7);
  await expect(robot.locator('.third')).toHaveCount(0);
});

test('The Crew: won tasks have a big tick, for all players', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'crew');
  // Draw a game where some tasks are won. Real play would need luck for it.
  await host.evaluate(async () => {
    const at = (path) => import(new URL(path, document.baseURI).href);
    const [{ mount }, { newGame, viewFor }] = [await at('crew/game.js'), await at('crew/rules.js')];
    const game = newGame({ players: ['a', 'b', 'c'], mission: 4 });
    Object.assign(game, { phase: 'play', question: null, turn: 'a' });
    game.tasks.forEach((task, i) => Object.assign(task, { owner: i < 2 ? 'a' : 'b', done: i !== 1 }));
    const players = ['a', 'b', 'c'].map((id) => ({ id, name: `Player ${id}`, online: true }));
    document.querySelector('#table').innerHTML = '<div id="look"></div>';
    mount(document.querySelector('#look'), { send() {} }).update({ game: viewFor(game, 'a'), me: 'a', players, extras: {} });
  });
  await expect(host.locator('.mine .task')).toHaveCount(2);
  await expect(host.locator('.mine .task .tick')).toHaveCount(1);
  await expect(host.locator('.mine .must-win')).toHaveText('You must win');
  const other = host.locator('.crew-seat', { hasText: 'Player b' });
  await expect(other.locator('.task .tick')).toHaveCount(1);
  await expect(other.locator('.must-win')).toHaveText('all won');
  expect((await other.locator('.tick').boundingBox()).width).toBeGreaterThan(25);
});

test('The Crew: big cards with a border in the color of the suit', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'crew');
  const cards = host.locator('.crew .hand .card');
  await expect(cards.first()).toBeVisible();
  const looks = await cards.evaluateAll((all) => all.map((card) => {
    const { width, borderTopWidth, borderTopColor } = getComputedStyle(card);
    return { suit: ['pink', 'blue', 'green', 'yellow', 'rocket'].find((suit) => card.classList.contains(suit)), width: parseFloat(width), border: parseFloat(borderTopWidth) / parseFloat(width), color: borderTopColor };
  }));
  for (const { width, border } of looks) {
    expect(width).toBeGreaterThan(44);
    expect(border).toBeGreaterThan(0.07); // about 10%, browsers cut it to whole pixels
    expect(border).toBeLessThan(0.11);
  }
  const suits = new Set(looks.map(({ suit }) => suit));
  expect(new Set(looks.map(({ color }) => color)).size).toBe(suits.size);
  expect(new Set(looks.map(({ suit, color }) => suit + color)).size).toBe(suits.size);
});

test('Paleo: card packs can be mixed freely', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#to-menu');
  await host.click('.game-card.paleo');
  const pack = (name) => host.locator('#options .many label', { hasText: name });
  const on = host.locator('#options .many input:checked');
  await expect(on).toHaveCount(2); // the first story
  await pack('The wolf pack').click();
  await pack('The great hut').click();
  await expect(on).toHaveCount(1); // the last one stays on
  for (const name of ['The fever', 'The wild coast']) await pack(name).click();
  await pack('The great hut').click();
  await expect(on).toHaveCount(2);
  await host.click('#start');
  const stories = host.locator('.pa-stories');
  await expect(stories).toContainText('The fever');
  await expect(stories).toContainText('The wild coast');
  await expect(stories.locator('li')).toHaveCount(2);
});

test('old cards with a new game: the page gets the new ones, and the game goes on', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  let old = false;
  await host.route('**/paleo/cards.js', async (route) => {
    if (!old) return route.continue();
    old = false;
    const answer = await route.fetch();
    return route.fulfill({ response: answer, body: (await answer.text()).replaceAll('picture:', 'icon:') });
  });
  await table.start(host, 'paleo');
  await expect(host.locator('.pa-stories li')).toHaveCount(2);
  old = true;
  await host.evaluate(() => sessionStorage.setItem('new-files', '1767260000000')); // from an older version
  const twice = new Promise((done) => { let n = 0; host.on('load', () => { n += 1; if (n === 2) done(); }); });
  await host.reload();
  await twice; // once by us, once by the page
  await expect(host.locator('.pa-stories li')).toHaveCount(2);
  await expect(host.locator('.pa-back').first()).toBeVisible();
});

test('Dixit: the big view only shows pictures, and selects nothing', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  await table.start(host, 'dixit');
  const viewer = host.locator('dialog.viewer');
  const open = host.locator('[data-details]');
  await open.waitFor({ timeout: 30000 });
  const cards = host.locator('#table .dreams .dream-card');
  for (const show of [() => open.click(), () => cards.nth(1).dblclick()]) {
    await show();
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('footer button')).toHaveCount(2); // back and on
    await viewer.locator('.viewer-frame').click();
    await expect(viewer.locator('.viewer-badge')).toBeHidden();
    await viewer.locator('.icon-button').click();
    await expect(viewer).toHaveCount(0);
  }
  await expect(host.locator('.dream-card.chosen')).toHaveCount(0);
  await cards.nth(1).click(); // one tap on the table selects
  await expect(cards.nth(1)).toHaveClass(/chosen/);
});

test('Paleo: the special packs show their rules, and a raft leads to the river deck', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'paleo');
  await host.evaluate(async () => {
    const at = (path) => import(new URL(path, document.baseURI).href);
    const [{ mount }, rules, { CARDS }] = [await at('paleo/game.js'), await at('paleo/rules.js'), await at('paleo/cards.js')];
    const game = rules.newGame({ players: ['a', 'b'], packs: ['wideriver', 'whitehands', 'beast', 'jungle', 'heroes'] });
    game.tools.a.raft = 1;
    // A new, empty table: the real game cannot draw over it.
    document.querySelector('#table').replaceWith(document.querySelector('#table').cloneNode(false));
    const root = document.querySelector('#table');
    root.innerHTML = '<div id="look"></div>';
    const show = () => ui.update({ game: rules.viewFor(game, 'a'), me: 'a', players: ['a', 'b'].map((id) => ({ id, name: id, online: true })), extras: {} });
    const ui = mount(document.querySelector('#look'), { send(action) { window.error = rules.act(game, 'a', action); show(); } });
    window.show = (name) => {
      const card = CARDS.findIndex((c) => c.name === name);
      Object.assign(game, { phase: 'face', table: Object.fromEntries(['a', 'b'].map((id) => [id, { card, done: false, help: null, used: {}, hurt: 0, heal: 0, craft: 0 }])) });
      show();
    };
    window.game = game;
    show();
  });
  await expect(host.locator('.pa-stories li')).toHaveCount(5);
  await host.getByRole('button', { name: /Take the raft/ }).click();
  expect(await host.evaluate(() => [window.error, window.game.table.a.from])).toEqual([null, 'river']);
  // A tap on a pack tells what it wants each night.
  await host.locator('.pa-stories button').filter({ hasText: 'The beast' }).click();
  const pack = host.locator('dialog.modal');
  await expect(pack).toContainText('Each night');
  await expect(pack).toContainText('Keep a fire');
  await expect(pack).toContainText('Still to do: 4');
  await host.waitForTimeout(400);
  await host.screenshot({ path: `.local/farm/paleo-pack-${info.project.name}.png` });
  await pack.getByRole('button', { name: 'OK' }).click();
  // The Info button explains a line, also one that does not work now.
  await host.evaluate(() => { window.game.camp.food = 1; window.show('Stranger'); });
  await host.locator('.own .pa-info').first().click();
  const about = host.locator('dialog.modal');
  await expect(about).toContainText('The camp pays this. It has 1.');
  await expect(about).toContainText('A new person joins your group.');
  await expect(about).toContainText('Not possible now: The camp does not have enough.');
  await host.screenshot({ path: `.local/farm/paleo-info-${info.project.name}.png` });
  await about.getByRole('button', { name: 'OK' }).click();
  await host.evaluate(() => { window.game.camp.food = 9; window.show('Ambush'); });
  await host.locator('.pa-option').nth(1).click();
  await host.getByRole('button', { name: /A warrior takes it/ }).click();
  expect(await host.evaluate(() => [window.game.guards, window.game.table.a.hurt])).toEqual([5, 1]);
  await host.evaluate(() => window.show('Temple in the jungle'));
  await host.locator('.pa-option').nth(1).click();
  expect(await host.evaluate(() => window.game.mood)).toBe('angry');
  await host.evaluate(() => window.show('The wish of Bru'));
  await host.locator('.own .pa-option').first().click();
  expect(await host.evaluate(() => window.game.groups.a.length)).toBe(3);
});

test('So Kleever: the words are typed in a window, one after the other', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'sokleever');
  const sheet = host.locator('.clue-list');
  const box = host.locator('dialog.word-modal');
  await expect(host.locator('#table input')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Done' })).toBeDisabled();
  await sheet.locator('[data-clue]').first().click();
  await expect(box.locator('input')).toBeFocused();
  await box.locator('input').fill('two words');
  await box.locator('.primary').click();
  await expect(box).toContainText('Use one single word per leaf.');
  for (const [i, word] of ['Qxzaa', 'Qxzbb', 'Qxzcc', 'Qxzdd'].entries()) {
    await expect(box.locator('.word-pair b')).toHaveText(String(i + 1));
    await box.locator('input').fill(word);
    if (i === 1) await host.screenshot({ path: `.local/farm/kleever-word-${info.project.name}.png` });
    await box.locator('input').press('Enter');
  }
  await expect(box).toHaveCount(0);
  await expect(sheet.locator('strong')).toHaveText(['Qxzaa', 'Qxzbb', 'Qxzcc', 'Qxzdd']);
  await host.screenshot({ path: `.local/farm/kleever-list-${info.project.name}.png` });
  // A word can be changed.
  await sheet.locator('[data-clue]').nth(2).click();
  await box.locator('input').fill('Qxzee');
  await box.locator('input').press('Enter');
  await expect(sheet.locator('strong').nth(2)).toHaveText('Qxzee');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toHaveCount(0);
});

test('So Kleever: a card is not selected after it was placed', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'sokleever');
  for (const [i, word] of ['Qxzaa', 'Qxzbb', 'Qxzcc', 'Qxzdd'].entries()) {
    if (!i) await host.locator('[data-clue]').first().click();
    await host.locator('dialog.word-modal input').fill(word);
    await host.locator('dialog.word-modal input').press('Enter');
  }
  await host.locator('.clue-list').getByRole('button', { name: 'Done' }).click();
  // The own clover comes sooner or later. Then the other one is for us.
  const tray = host.locator('.tray .kcard:enabled');
  while (!await tray.count()) {
    await expect(host.locator('.tray .kcard:enabled, button:has-text("Next clover")').first()).toBeVisible({ timeout: 60000 });
    if (!await tray.count()) await host.getByRole('button', { name: 'Next clover' }).click();
  }
  const chosen = host.locator('.kcard.chosen');
  await tray.first().click();
  await expect(chosen).toHaveCount(1);
  await expect(host.locator('.clover .kcard.target')).toHaveCount(4);
  await host.screenshot({ path: '.local/farm/kleever-chosen.png' });
  await host.locator('.clover .kcard').nth(0).click();
  await expect(host.locator('.clover .kcard.empty')).toHaveCount(3);
  await expect(chosen).toHaveCount(0);
  // A tap selects it, so it can be turned. It stays selected until the next tap.
  const top = (await tray.first().boundingBox()).y;
  await host.locator('.clover .kcard').nth(0).click();
  await expect(chosen).toHaveCount(1);
  expect((await tray.first().boundingBox()).y, 'the loose cards do not jump').toBeCloseTo(top, 0);
  await host.getByRole('button', { name: 'Turn' }).click();
  await expect(chosen).toHaveCount(1);
  await chosen.click();
  await expect(chosen).toHaveCount(0);
});

test('Ultraviolet: all words of the round can be looked up', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'ultraviolet');
  const words = host.locator('dialog .uv-parts button');
  // While drawing: the lines stay.
  const pad = await host.locator('.uv-pad').boundingBox();
  await host.mouse.move(pad.x + 30, pad.y + 30);
  await host.mouse.down();
  await host.mouse.move(pad.x + 90, pad.y + 90, { steps: 5 });
  await host.mouse.up();
  await host.click('#look-up');
  await expect(words).toHaveCount(24);
  await expect(host.locator('dialog .uv-parts .chosen')).toHaveCount(4);
  await host.keyboard.press('Escape');
  await expect(host.locator('.uv-pad')).toHaveClass(/used/);
  await host.click('[data-uv="done"]');
  // While the others look at my picture, I see all words below it.
  const mine = host.getByText('Stay quiet. The others guess.');
  while (!await mine.isVisible()) {
    const next = host.locator('#table [data-send*="next"]');
    const guess = host.locator('#table .uv-parts button:enabled').first();
    await expect(mine.or(next).or(guess).first()).toBeVisible({ timeout: 60000 });
    if (await next.isVisible()) await next.click();
    else if (await guess.isVisible()) {
      for (const part of [1, 2, 3, 4]) await host.locator(`#table .uv-parts > div:nth-child(${part}) button`).first().click();
      await host.locator('#table .dock .primary').click();
    }
  }
  await expect(host.locator('#table .uv-parts button')).toHaveCount(24);
  await expect(host.locator('#table .uv-parts .chosen')).toHaveCount(4);
});

test('Paleo: I ask for help, and a friend accepts', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'paleo');
  // The same table, seen by two players.
  await host.evaluate(async () => {
    const at = (path) => import(new URL(path, document.baseURI).href);
    const [{ mount }, rules, { CARDS, PEOPLE }] = [await at('paleo/game.js'), await at('paleo/rules.js'), await at('paleo/cards.js')];
    const game = rules.newGame({ players: ['a', 'b'], confirm: true });
    const names = { a: 'Ana', b: 'Ben' };
    const seat = (name) => ({ card: CARDS.findIndex((c) => c.name === name), done: false, help: null, used: {}, hurt: 0, heal: 0, craft: 0 });
    const group = (name) => [{ kind: PEOPLE.findIndex((p) => p.name === name), wounds: 0 }];
    Object.assign(game, { phase: 'face', table: { a: seat('Deer'), b: seat('Berries') }, groups: { a: group('Weaver'), b: group('Fighter') } });
    game.decks.a.fill(seat('Berries').card); // no danger to discard
    // A new, empty table: the real game cannot draw over it.
    document.querySelector('#table').replaceWith(document.querySelector('#table').cloneNode(false));
    const root = document.querySelector('#table');
    root.innerHTML = '<div id="seat-a"></div><div id="seat-b" hidden></div>';
    const uis = Object.keys(names).map((me) => [me, mount(root.querySelector(`#seat-${me}`), { send(action) { rules.act(game, me, action); show(); } })]);
    const show = () => uis.forEach(([me, ui]) => ui.update({ game: rules.viewFor(game, me), me, players: Object.entries(names).map(([id, name]) => ({ id, name, online: true })), extras: {} }));
    window.game = game;
    window.seat = (me) => { for (const id of ['a', 'b']) root.querySelector(`#seat-${id}`).hidden = id !== me; };
    show();
  });
  const shot = (name) => host.screenshot({ path: `.local/farm/paleo-${name}-${info.project.name}.png` });
  await expect(host.locator('#seat-a .own .pa-no').first()).toContainText('You need more skills.');
  const request = async () => {
    await host.locator('#seat-a .pa-option.no .pa-ask').first().click();
    const box = host.locator('dialog.modal');
    await expect(box.locator('.pa-friend')).toContainText('Offers help');
    await expect(box).toContainText('This is enough.'); // Ben is the only one, so he is chosen
    await box.locator('.pa-friend').click();
    await expect(box).toContainText('This is not enough yet.');
    await expect(box.getByRole('button', { name: 'Send request' })).toBeDisabled();
    await box.locator('.pa-friend').click();
    await host.waitForTimeout(400);
    await shot('request');
    await box.getByRole('button', { name: 'Send request' }).click();
    await expect(host.locator('#seat-a .pa-asked')).toContainText('Ben');
  };
  await host.evaluate(() => window.seat('b'));
  await host.locator('#seat-b [data-about]').click();
  await expect(host.locator('dialog.modal')).toContainText('They can request your help.');
  await host.locator('dialog.modal').getByRole('button', { name: 'OK' }).click();
  await host.locator('#seat-b .pa-offer').click();
  await expect(host.locator('#seat-b .pa-offer')).toHaveClass(/on/);
  await host.evaluate(() => window.seat('a'));
  await request();
  // Ben says no first, then yes.
  await host.evaluate(() => window.seat('b'));
  await host.locator('#seat-b .pa-call').getByRole('button', { name: 'Decline' }).click();
  await expect(host.locator('#seat-b .pa-call')).toHaveCount(0);
  await host.evaluate(() => window.seat('a'));
  await request();
  await expect(host.locator('#seat-a .pa-have')).toHaveCount(2); // one for each group
  await shot('ask');
  await host.evaluate(() => window.seat('b'));
  await expect(host.locator('#seat-b .pa-call')).toContainText('Ana asks you for help');
  await shot('call');
  await host.locator('#seat-b .pa-call').getByRole('button', { name: 'Accept' }).click();
  await host.evaluate(() => window.seat('a'));
  await expect(host.locator('#seat-a')).toContainText('Ben helps you.');
  await expect(host.locator('#seat-a .pa-card .pa-have')).toContainText('Together (You, Ben):');
  await host.locator('#seat-a .own .pa-option').first().click();
  // This is only a plan. Ben helps, so he answers below the card in his sheet.
  await expect(host.locator('#seat-a .pa-vote')).toContainText('Waiting for: Ben');
  await host.evaluate(() => window.seat('b'));
  await expect(host.locator('#seat-b .pa-card .did')).toHaveCount(1);
  await shot('vote');
  await host.locator('#seat-b .pa-vote').getByRole('button', { name: 'Decline' }).click();
  await host.evaluate(() => window.seat('a'));
  await expect(host.locator('#seat-a')).toContainText('Ben declined. Choose again.');
  await host.locator('#seat-a .own .pa-option').first().click();
  await host.evaluate(() => window.seat('b'));
  await host.locator('#seat-b .pa-vote').getByRole('button', { name: 'Accept' }).click();
  expect(await host.evaluate(() => [window.game.phase, window.game.camp.fur])).toEqual(['pick', 1]);
});

test('Bomb Busters: my yellow and red wires show their exact numbers', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'bombbusters', { mission: 12 });
  const mine = host.locator('.wire:is(.yellow, .red):not(.cut)');
  await expect(host.locator('.wire.blue').first()).toBeVisible();
  const shown = await mine.locator('span').allInnerTexts();
  for (const text of shown) expect(text).toMatch(/^\d+\.[15]$/);
  await host.evaluate(async () => {
    const at = (path) => import(new URL(path, document.baseURI).href);
    const [{ mount }, { newGame, viewFor }] = [await at('bombbusters/game.js'), await at('bombbusters/rules.js')];
    const game = newGame({ players: ['a', 'b'], mission: 12 });
    const wires = game.stands.find((s) => s.owner === 'a').wires;
    Object.assign(wires[0], { kind: 'yellow', value: 'yellow', size: 10.1 });
    Object.assign(wires[1], { kind: 'red', value: 'red', size: 11.5 });
    document.querySelector('#table').innerHTML = '<div id="look"></div>';
    mount(document.querySelector('#look'), { send() {} }).update({ game: viewFor(game, 'a'), me: 'a', players: ['a', 'b'].map((id) => ({ id, name: id, online: true })), extras: {} });
  });
  for (const text of ['10.1', '11.5']) {
    const span = host.locator('.wire:is(.yellow, .red) > span', { hasText: text }).first();
    await expect(span).toBeVisible();
    expect(await span.evaluate((node) => node.offsetWidth <= node.parentElement.clientWidth), `${text} fits`).toBe(true);
  }
  await host.screenshot({ path: `.local/farm/v-bomb-${test.info().project.name}.png`, fullPage: true });
});

for (const ids of [['landmarks', 'mind', 'bombbusters', 'hanabi', 'duet', 'kompromat'], ['sokleever', 'thegame', 'tippitoppi', 'skyteam', 'targi', 'paleo'], ['crew', 'gang', 'justone', 'ultraviolet', 'darkcards', 'adventure', 'bandido', 'bandida', 'deepsea']]) {
  test(`the picture buttons change only the cards: ${ids.join(', ')}`, async ({ table }, info) => {
    test.slow();
    const host = await table.host('Thea');
    await host.click('#add-bot');
    if (ids.includes('darkcards')) await host.click('#add-bot');
    for (const id of ids) {
      await table.start(host, id);
      await host.waitForTimeout(600);
      const look = () => host.evaluate(() => {
        const cards = [...document.querySelectorAll('#table :is(.card, .wire, .chip-face, .word-card, .clover, .tg-pile, .kp-mission, .ta-board, #board, .pa-back, .pa-avatar, .answer, .prompt, .sky, .uv-frame, .ad-board, .bd-board)')].filter((n) => n.offsetWidth || n.getBoundingClientRect().width);
        const t = document.querySelector('#table');
        return { card: Math.max(0, ...cards.map((n) => n.getBoundingClientRect().height)), text: parseFloat(getComputedStyle(document.querySelector('#table :is(.stat, .stats, #steps)')).fontSize), zoom: t.style.zoom, wide: t.scrollWidth - t.clientWidth, content: t.textContent };
      });
      await expect(host.locator('#pics-in')).toBeVisible();
      const before = await look();
      for (let i = 0; i < 3 && await host.locator('#pics-in').isEnabled(); i++) await host.click('#pics-in');
      const after = await look();
      await host.screenshot({ path: `.local/farm/pics-${id}-${info.project.name}.png` });
      if (before.card && id !== 'ultraviolet') expect(after.card, id).toBeGreaterThan(before.card * 1.15);
      // Computer players may move in the meantime. Then there is more or less to show, and the page fits itself again.
      if (after.content === before.content) expect([after.text, after.zoom], `${id}: the text stays`).toEqual([before.text, before.zoom]);
      expect(after.wide, `${id}: nobody scrolls to the side`).toBeLessThanOrEqual(2);
      await host.click('#zoom-fit');
      const again = await look();
      if (again.content === before.content) expect(again.card, id).toBeCloseTo(before.card, 0);
      await host.click('#pics-out');
      const less = await look();
      if (before.card && less.content === again.content) expect(less.card, `${id}, smaller`).toBeLessThan(again.card);
      await host.click('#zoom-fit');
      await host.click('#back');
      await host.locator('dialog footer button').last().click();
      await host.locator('#setup').waitFor();
    }
  });
}

test('"Force reload" in the settings gets all files again, and the game goes on', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'landmarks');
  await expect(host.locator('.cell.far').first()).toBeVisible();
  const words = await host.locator('.cell .word').allTextContents();
  await host.click('#settings');
  const button = host.locator('#force-reload');
  await button.scrollIntoViewIfNeeded();
  await host.screenshot({ path: `.local/farm/reload-${info.project.name}.png` });

  // Without a connection, nothing is lost.
  await host.evaluate(() => { const old = window.fetch; window.fetch = () => { window.fetch = old; return Promise.reject(new TypeError('offline')); }; });
  await button.click();
  await expect(button).toBeEnabled();
  await expect(host.locator('dialog.modal')).toBeVisible();

  const asked = new Set();
  host.on('request', (request) => asked.add(new URL(request.url()).pathname));
  const loaded = host.waitForEvent('load');
  await button.click();
  await loaded;
  for (const file of ['/main.js', '/style.css', '/shared/ui.js', '/shared/de/page.js', '/targi/game.js', '/paleo/packs.js', '/mysterium/bot.js']) {
    expect([...asked].some((path) => path.endsWith(file)), file).toBe(true);
  }
  await expect(host.locator('.cell.far').first()).toBeVisible();
  expect(await host.locator('.cell .word').allTextContents()).toEqual(words);
});

test('a picture is loaded only once, also after "Force reload" and a hard refresh', async ({ table }) => {
  const host = await table.host('Thea');
  for (let i = 0; i < 3; i++) await host.click('#add-bot');
  const start = downloads.length;
  const loaded = () => downloads.slice(start).filter((url) => url.includes('/dreamland/card/'));
  await table.start(host, 'dixit');
  const shown = () => host.evaluate(() => [...document.querySelectorAll('#table img.own-picture')].filter((img) => img.complete && img.naturalWidth > 0).length);
  const kept = () => host.evaluate(async () => (await (await caches.open('pictures')).keys()).length);
  await expect.poll(shown).toBeGreaterThan(3);
  await expect.poll(async () => await kept() >= new Set(loaded()).size).toBe(true);
  const again = async (refresh) => {
    const done = host.waitForEvent('load');
    await refresh();
    await done;
    await expect.poll(shown).toBeGreaterThan(3);
    expect(loaded().length, 'no picture twice').toBe(new Set(loaded()).size);
  };
  await again(() => host.reload());
  await host.click('#settings');
  await again(() => host.click('#force-reload'));
  const browser = await host.context().newCDPSession(host);
  await again(() => browser.send('Page.reload', { ignoreCache: true }));
  // A picture that does not fit its mark is shown, but not kept.
  const before = await kept();
  await host.evaluate(() => fetch('./dixit/themes/dreamland/card/001.webp?0000000000').then((answer) => answer.blob()));
  await host.waitForTimeout(300);
  expect(await kept()).toBe(before);
});

test('a half picture is hidden, and a text and a bar show that it loads', async ({ table }, info) => {
  const host = await table.host('Thea');
  for (let i = 0; i < 3; i++) await host.click('#add-bot');
  await host.waitForFunction(() => navigator.serviceWorker.controller);
  const goOn = holdPictures();
  try {
    await table.start(host, 'dixit');
    const loading = host.locator('#table img.own-picture.loading');
    await expect.poll(() => loading.count()).toBeGreaterThan(3);
    // The server stops in the middle. So the bars stop there, too.
    await expect.poll(() => loading.evaluateAll((all) => all.filter((img) => Math.abs(img.style.getPropertyValue('--part') - 0.5) < 0.01).length)).toBeGreaterThan(3);
    const lookOf = () => loading.first().evaluate((img) => { const { objectPosition, backgroundImage, backgroundPosition } = getComputedStyle(img); return { objectPosition, backgroundImage, backgroundPosition, high: img.clientHeight }; });
    const look = await lookOf();
    expect(look.objectPosition).toMatch(/^-\d{3,}/); // the half picture is out of sight
    expect(decodeURIComponent(look.backgroundImage)).toContain('>Loading …<');
    expect(look.high).toBeGreaterThan(50); // the place has its size already
    await host.screenshot({ path: `.local/farm/loading-${info.project.name}.png` });
    // Without news from the worker, the bar moves.
    await loading.first().evaluate((img) => img.classList.remove('counted'));
    const before = await lookOf();
    await expect.poll(async () => (await lookOf()).backgroundPosition).not.toBe(before.backgroundPosition);
  } finally { goOn(); }
  await expect(host.locator('img.loading')).toHaveCount(0);
  const pictures = host.locator('#table img.own-picture');
  expect(await pictures.evaluateAll((all) => all.every((img) => img.naturalWidth > 0 && getComputedStyle(img).objectPosition === '50% 50%'))).toBe(true);
});

test('The Gang with two players: both give chips to the secret hand', async ({ table }, info) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await table.start(host, 'gang');
  await inGame(guest);
  const secret = (page) => page.locator('#table .secret-hand');
  await expect(secret(host).locator('.card')).toHaveCount(2);
  await expect(secret(host).locator('.card.back')).toHaveCount(1);
  await host.locator('#table .pool .chip-button').last().click();
  await guest.locator('#table .pool .chip-button').first().click();
  await secret(host).locator('.chip-button').nth(1).click();
  await expect(secret(guest).locator('.has')).toHaveText('2');
  await host.screenshot({ path: `.local/farm/secret-${info.project.name}.png`, fullPage: true });
  await expect(host.locator('#table .own .primary')).toBeEnabled();
  await secret(guest).locator('.has').click(); // a second tap takes it back
  await expect(secret(host).locator('.has')).toHaveCount(0);
  await expect(host.locator('#table .own .primary')).toBeDisabled();
  await secret(host).locator('.chip-button').nth(1).click();
  for (const page of [host, guest]) await page.locator('#table .own .primary').click();
  await expect(secret(host).locator('.past')).toHaveText('2');
  expect(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a green check mark shows the missions that are done', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'crew', { mission: 2 });
  const back = async () => { await host.click('#back'); await host.locator('dialog footer button').last().click(); await host.locator('#setup').waitFor(); };
  await back();
  await expect(host.locator('[data-rule=mission] .done')).toHaveCount(0); // only started
  // The same game, but won.
  await host.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('saved-game:'));
    const entry = JSON.parse(localStorage.getItem(key));
    Object.assign(entry.game, { won: true, phase: 'over' });
    localStorage.setItem(key, JSON.stringify(entry));
  });
  await host.click('#back');
  await host.click('.game-card.crew');
  await expect(host.locator('[data-rule=mission] .done')).toHaveCount(1);
  await expect(host.locator('[data-rule=mission] label:has(input[value="2"]) .done')).toBeVisible();
  await host.locator('[data-rule=mission]').scrollIntoViewIfNeeded();
  await host.screenshot({ path: `.local/farm/done-${info.project.name}.png` });
});

test('Dixit with two players: both vote, and the ghost rabbit joins in', async ({ table }, info) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await table.start(host, 'dixit');
  await inGame(guest);
  // A tap waits a moment, as a second one would open the big view.
  const pick = async (page, card) => { await card.click(); await expect(page.locator('#table .dream-card.chosen')).toHaveCount(1); };
  await pick(host, host.locator('#table .dream-card').first());
  await host.fill('[name=clue]', 'Home');
  await host.click('#table form .primary');
  await expect(host.locator('#table')).toContainText('Ben looks for a picture.');
  await pick(guest, guest.locator('#table .dream-card').first());
  await guest.click('#table .sheet .primary');
  for (const [page, name] of [[host, 'Ben'], [guest, 'Thea']]) {
    await expect(page.locator('#table .dream-card')).toHaveCount(6);
    await expect(page.locator('#table')).toContainText(`Which picture is from ${name}?`);
    await expect(page.locator('#table .dream-card:disabled')).toHaveCount(1); // the own one
    await pick(page, page.locator('#table .dream-card:enabled').first());
    await page.screenshot({ path: `.local/farm/ghost-vote-${info.project.name}.png` });
    await page.click('#table .dock .primary');
    if (page === host) await expect(host.locator('#table')).toContainText('Waiting for Ben.');
  }
  await expect(host.locator('#table .dream-card.right')).toHaveCount(2);
  await expect(host.locator('#table .dream-card .rabbit')).toHaveCount(4);
  await expect(host.locator('#table .race > div')).toHaveText([/^Your team/, /Ghost rabbit/]);
  await host.screenshot({ path: `.local/farm/ghost-show-${info.project.name}.png`, fullPage: true });
});

test('Mysterium has no own pictures to choose, Dixit has', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  await host.evaluate(() => localStorage.setItem('options-mysterium', '{"pictures":"own"}')); // chosen in the past
  await table.start(host, 'mysterium');
  await expect(host.locator('#table .dream-card img, #table .part img').first()).toBeVisible();
  await host.click('#back');
  await host.locator('dialog footer button').last().click();
  await expect(host.locator('#setup')).toBeVisible();
  await expect(host.locator('#options input[value=own]')).toHaveCount(0);
  await expect(host.locator('#pack')).toBeHidden();
  await host.click('#back');
  await host.click('.game-card.dixit');
  await expect(host.locator('#options input[value=own]')).toHaveCount(1);
});

test('Mysterium: the ghost sees all cards, and a wrong guess is crossed out', async ({ table }, info) => {
  const host = await table.host('Thea');
  const seer = await table.join(host, 'Ben');
  await table.start(host, 'mysterium');
  // The ghost sees the same cards as the seer, and which one is right.
  const row = (page) => page.locator('.my-row[data-case="0"]');
  const cards = (page) => row(page).locator('button').evaluateAll((list) => list.map((node) => node.dataset.note));
  await expect(row(seer)).toBeVisible();
  expect(await cards(host)).toEqual(await cards(seer));
  await expect(row(host).locator('.answer-card')).toHaveCount(1);
  await expect(row(seer).locator('.answer-card')).toHaveCount(0);
  const right = await row(host).locator('.answer-card').getAttribute('data-note');
  await host.screenshot({ path: `.local/farm/ghost-${info.project.name}.png` });
  for (const i of [0, 1]) {
    await host.locator('.hand-strip .dream-card').first().click();
    await host.locator('#table .cta .primary:enabled').first().click();
    await expect(seer.locator(`.my-row[data-case="${i}"] button:enabled`).first()).toBeVisible();
  }
  const wrong = (await cards(seer)).find((note) => note !== right);
  for (const i of [0, 1]) {
    const mine = seer.locator('.seat', { has: seer.locator(`.my-row[data-case="${i}"]`) });
    await mine.locator(i ? '.my-row button' : `[data-note="${wrong}"]`).first().click();
    await mine.getByRole('button', { name: 'Take this card' }).click();
  }
  // A window shows the result to both, and the seer goes on there. Then it closes for the ghost, too.
  const result = (page) => page.locator('dialog.night-result');
  await expect(result(seer).locator('.crossed').first()).toBeInViewport();
  await expect(result(seer).locator('.result').first()).toHaveText('Wrong');
  await expect(result(host).locator('section')).toHaveCount(2);
  await expect(result(seer).getByRole('button', { name: 'Next hour' })).toBeInViewport({ ratio: 1 }); // without scrolling
  await seer.screenshot({ path: `.local/farm/result-${info.project.name}.png` });
  await result(seer).getByRole('button', { name: 'Next hour' }).click();
  for (const page of [host, seer]) await expect(result(page)).toHaveCount(0);
  for (const page of [host, seer]) {
    await expect(row(page).locator('.crossed')).toHaveCount(1);
    await expect(row(page).locator('.crossed')).toHaveAttribute('data-note', wrong);
  }
  await host.locator('.hand-strip .dream-card').first().click();
  await host.locator('#table .cta .primary:enabled').first().click();
  await expect(row(seer).locator('button:enabled').first()).toBeVisible();
  await expect(row(seer).locator('.crossed')).toBeDisabled();
  await seer.screenshot({ path: `.local/farm/seer-${info.project.name}.png`, fullPage: true });
});

for (const vote of [0, 1]) {
  test(`Mysterium: a window tells at the end if the vote was right, case ${vote}`, async ({ table }, info) => {
    const host = await table.host('Thea');
    const seer = await table.join(host, 'Ben');
    await table.start(host, 'mysterium');
    await expect(seer.locator('.my-row').first()).toBeVisible();
    // Jump to the last vote.
    await host.evaluate(() => {
      const store = [localStorage, sessionStorage].find((s) => s.getItem('host-session'));
      const saved = JSON.parse(store.getItem('host-session'));
      for (const c of saved.game.cases) Object.assign(c, { step: 3, visions: [], given: false, guess: null });
      Object.assign(saved.game, { phase: 'vote', culprit: { case: 0, visions: saved.game.hand.splice(0, 3) } });
      store.setItem('host-session', JSON.stringify(saved));
    });
    await host.reload();
    await inGame(host);
    await seer.getByRole('button', { name: 'Vote', exact: true }).nth(vote).click();
    for (const page of [host, seer]) {
      const end = page.locator('dialog.night-result');
      await expect(end.locator('.result')).toHaveText(vote ? 'Too few of you found the real case.' : 'You found the real case!');
      await expect(end.locator('.real-case > *')).toHaveCount(3);
      await expect(end.locator('footer button')).toBeInViewport({ ratio: 1 });
    }
    await expect(seer.locator('dialog.night-result')).toContainText(vote ? 'You voted for a wrong case.' : 'You voted for the real case.');
    await seer.screenshot({ path: `.local/farm/end-${vote}-${info.project.name}.png` });
    await seer.locator('dialog.night-result footer button').click();
    await expect(seer.locator('dialog.night-result')).toHaveCount(0);
  });
}

test('the size of the page, the pictures and the board stays after a refresh', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'bandido');
  const size = () => host.locator('.bd-board').evaluate((node) => Math.round(node.getBoundingClientRect().width / 10));
  const start = await size();
  for (const button of ['#pics-in', '[data-board=in]', '[data-board=in]']) await host.click(button);
  const big = await size();
  expect(big).toBeGreaterThan(start);
  await host.reload();
  await inGame(host);
  await expect.poll(size).toBeGreaterThan(big * 0.8); // the page around it may fit a little differently
  await host.click('[data-board=fit]');
  await host.reload();
  await inGame(host);
  expect(await size()).toBeLessThan(big * 0.7);
});

test('Deep Sea: each card of the robot can be reached, also with the own hand in front', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'deepsea');
  const cards = host.locator('.robot button');
  await expect(cards).toHaveCount(7);
  // Later in the game the page is longer. Here some room below does the same.
  await host.evaluate(() => { document.querySelector('#stage').style.paddingBottom = '600px'; });
  const covered = await cards.evaluateAll((list) => list.filter((card) => {
    card.scrollIntoView({ block: 'start' });
    const box = card.getBoundingClientRect();
    return !card.contains(document.elementFromPoint(box.left + 8, box.top + box.height / 2));
  }).length);
  expect(covered).toBe(0);
});

test('The Game: the own cards lie below the piles and never cover them', async ({ table }, info) => {
  const host = await table.host('Thea');
  for (let i = 0; i < 4; i++) await host.click('#add-bot');
  await table.start(host, 'thegame');
  const hand = host.locator('#table .own');
  await expect(hand.locator('.card').first()).toBeVisible();
  const check = async (when) => {
    const sizes = await host.locator('#table :is(.tg-pile, .own .card)').evaluateAll((list) => [...new Set(list.map((node) => { const box = node.getBoundingClientRect(); return `${Math.round(box.width)} x ${Math.round(box.height)}`; }))]);
    expect(sizes, `${when}, cards and piles`).toHaveLength(1);
    for (const top of [0, 99999]) {
      await host.evaluate((y) => scrollTo(0, y), top);
      const gap = await hand.evaluate((node) => node.getBoundingClientRect().top - document.querySelector('#table .tg-piles').getBoundingClientRect().bottom);
      expect(gap, `${when}, below the piles`).toBeGreaterThanOrEqual(0);
    }
  };
  await check('at the start');
  await host.screenshot({ path: `.local/farm/hand-${info.project.name}.png` });
  for (let i = 0; i < 2 && await host.locator('#zoom-in').isEnabled(); i++) await host.click('#zoom-in');
  await expect(host.locator('#zoom-fit')).toBeVisible();
  await check('bigger');
  await host.screenshot({ path: `.local/farm/hand-big-${info.project.name}.png` });
  await host.click('#zoom-fit');
  await host.click('#pics-in');
  await check('bigger pictures');
});

test('the row of players also shows me, and the active one is green', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await host.click('#add-bot');
  for (const id of ['thegame', 'tippitoppi', 'mind', 'belratti']) {
    await table.start(host, id);
    const row = host.locator('#table .people');
    await expect(row, id).toContainText('Players:');
    await expect(row.locator('.who'), id).toHaveCount(3);
    await expect(row, id).toContainText('Thea (You)');
    if (id !== 'mind') await expect(row.locator('.active').first(), id).toHaveCSS('background-color', 'rgb(43, 167, 116)');
    await host.click('#back');
    await host.locator('dialog footer button').last().click();
    await host.locator('#setup').waitFor();
  }
});

test('The Game: "I can save!" shows a sign to the others, and the host can turn it off', async ({ table }) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await table.start(host, 'thegame');
  const buttons = guest.getByRole('button', { name: 'I can save!', exact: true });
  await expect(buttons).toHaveCount(4);
  await buttons.nth(2).click();
  await expect(buttons.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(host.locator('.tg-stack').nth(2).locator('.tg-tag.save')).toHaveText('Save!');
  await host.locator('.tg-sign.save').nth(2).click(); // also on the own turn
  await expect(guest.locator('.tg-stack').nth(2).locator('.tg-tag.save')).toBeVisible();
  await buttons.nth(2).click();
  await expect(host.locator('.tg-tag.save')).toHaveCount(0);
  const stop = guest.getByRole('button', { name: 'Please stop here!', exact: true });
  await stop.nth(1).click();
  const tag = host.locator('.tg-stack').nth(1).locator('.tg-tag.stop');
  await expect(tag).toHaveText('Stop!');
  await tag.click();
  const about = host.locator('dialog.modal');
  await expect(about).toContainText('Please stop here!');
  await expect(about).toContainText('Ben tapped this at number 1.');
  await about.getByRole('button', { name: 'OK' }).click();
  await expect(about).toHaveCount(0);
  await host.click('#settings');
  await host.locator('dialog [data-rule=save] label', { hasText: 'Off' }).click();
  await expect(buttons).toHaveCount(0);
  await expect(stop).toHaveCount(0);
  await expect(guest.locator('.tg-tag')).toHaveCount(0);
  await expect(host.locator('.tg-tag')).toHaveCount(0);
});

test('The Game: fire cards look hot, and must be covered', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  await table.start(host, 'thegame', { fire: 'yes' });
  await host.evaluate(async () => {
    const at = (path) => import(new URL(path, document.baseURI).href);
    const [{ mount }, { newGame, viewFor }] = [await at('thegame/game.js'), await at('thegame/rules.js')];
    const game = newGame({ players: ['a', 'b', 'c'], fire: true });
    Object.assign(game, { piles: [33, 41, 77, 60], due: [0], saves: { b: [2], c: [1] }, stops: { b: { 3: 60 }, c: { 2: 77, 3: 71 } } });
    game.hands.a = [22, 44, 45, 50, 66, 81];
    document.querySelector('#table').innerHTML = '<div id="look"></div>';
    document.querySelector('#look').addEventListener('click', (e) => e.stopPropagation()); // the real game must not hear it
    mount(document.querySelector('#look'), { send() {} }).update({ game: viewFor(game, 'a'), me: 'a', players: [['a', 'Thea'], ['b', 'Ben'], ['c', 'Spicy Llama']].map(([id, name]) => ({ id, name, online: true })), extras: {} });
  });
  await expect(host.locator('.tg-pile.fire')).toHaveCount(2);
  await expect(host.locator('.own .card.fire')).toHaveCount(3);
  await expect(host.locator('.own')).toContainText('Cover the fire!');
  await expect(host.locator('.tg-pile').first()).toContainText('Cover it now!');
  await expect(host.locator('.own .cta button')).toBeDisabled();
  await host.waitForTimeout(500);
  await host.screenshot({ path: `.local/farm/fire-${info.project.name}.png` });
  await host.locator('.tg-stack').nth(3).locator('.tg-tag.stop').click();
  await expect(host.locator('dialog.modal')).toContainText('Spicy Llama tapped this at number 71.');
  await expect(host.locator('dialog.modal')).toContainText('The pile shows 60 now.');
  await host.screenshot({ path: `.local/farm/about-${info.project.name}.png` });
});
