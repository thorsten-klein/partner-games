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
  await expect(host.locator('.memory').first()).toBeVisible();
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
  await expect(host.locator('.memory').first()).toBeVisible();
  await host.locator('dialog [data-rule=memory] label').nth(1).click();
  await host.click('dialog footer .primary');
  await expect(host.locator('.memory')).toHaveCount(0);
});
