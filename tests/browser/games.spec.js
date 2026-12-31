// Plays each game by touch, upright and sideways, like people would.
import { GAMES } from '../../games.js';
import { step } from './people.js';
import { expect, inGame, test } from './table.js';

const NAMES = ['Thea', 'Ben', 'Ida', 'Kim', 'Leo', 'Mia'];
const TIME = 15000; // of play for each game
// Harder variants, played with computer players.
const VARIANTS = { hanabi: { rainbow: 1 }, mind: { blind: 1 }, crew: { mission: 16 }, bombbusters: { mission: 12 }, skyteam: { airport: 5 }, gang: { challenges: 1 }, belratti: { mode: 'master' } };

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
      expect(await page.locator('dialog.modal').allInnerTexts()).toEqual([]); // no complaint after a normal step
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
  ...range(process.env.BOMBS, [18, 20, 31, 35]).map((mission) => ['bombbusters', { mission }]),
  ...range(process.env.FLIGHTS, [18, 22, 23]).map((airport) => ['skyteam', { airport }]),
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
