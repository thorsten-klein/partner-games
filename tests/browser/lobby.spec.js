// What people do around the games: join, refresh, leave, come back, save a game.
import { begin, copied, expect, inGame, isIn, test } from './table.js';

const everyoneBack = (page, count) => page.waitForFunction((n) => !document.querySelector('#crew .away')
  && document.querySelectorAll('#crew .chip').length === n && !document.querySelector('#game').hidden, count, { timeout: 30000 });
const button = (page, text) => page.locator(`dialog button:text-is("${text}")`);

test('a refresh throws nobody out', async ({ table }) => {
  test.slow(); // Firefox needs a few seconds each time
  const host = await table.host();
  const guests = [await table.join(host, 'Ben'), await table.join(host, 'Ida')];
  await table.start(host, 'landmarks');
  await Promise.all(guests.map(inGame));
  for (const page of [guests[0], host, guests[1]]) {
    await page.waitForTimeout(1000); // people are not that fast
    await page.reload();
    await everyoneBack(page, 3);
    await everyoneBack(host, 3);
  }
  for (const page of [host, ...guests]) await expect(page.locator('#game')).toBeVisible();
});

test('a wrong clue opens a modal, dark mode works', async ({ table }) => {
  const host = await table.host();
  await table.join(host, 'Ben');
  await table.start(host, 'landmarks');
  await host.click('#give-clue');
  await host.fill('#clue', 'two words');
  await host.click('#clue-form button');
  await expect(host.locator('#clue-problem')).toHaveText('Use one single word.');
  // The guide can look at the map again. The word stays.
  await host.click('dialog header button');
  await host.click('#give-clue');
  await expect(host.locator('#clue')).toHaveValue('two words');
  await host.screenshot({ path: '.local/farm/clue.png' });
  await host.click('dialog header button');
  await host.click('#settings');
  await host.click('dialog label:has-text("Dark")');
  await button(host, 'Done').click();
  await expect(host.locator('html')).toHaveAttribute('data-look', 'dark');
});

test('remove a player, replace one who left', async ({ table }) => {
  const host = await table.host();
  const ben = await table.join(host, 'Ben');
  const ida = await table.join(host, 'Ida');
  await table.start(host, 'landmarks');
  await host.click('#show-players');
  await host.click('dialog [aria-label="Remove Ida"]');
  await button(host, 'Remove').click();
  await host.click('dialog button:has-text("Go on without Ida")');
  await expect(ida.locator('#join-title')).toHaveText('You are out');

  await inGame(ben);
  await ben.click('#back');
  await button(ben, 'Leave').click();
  await host.click('dialog:has-text("Ben left") button:has-text("Find a new player")');
  await host.locator('dialog .pairing .qr svg').first().waitFor();
  const kim = await table.join(host, 'Kim');
  await inGame(kim);
  await expect(host.locator('#crew')).toContainText('Kim');
});

test('export a game, import it and go on', async ({ table }) => {
  const host = await table.host();
  const ben = await table.join(host, 'Ben');
  await table.start(host, 'landmarks');
  await inGame(ben);
  const end = async () => { await host.click('#back'); await button(host, 'End game').click(); await host.waitForSelector('#setup:not([hidden])'); await host.click('#back'); await host.waitForSelector('#menu:not([hidden])'); };
  await end();
  await host.click('#history');
  const [download] = await Promise.all([host.waitForEvent('download'), host.click('.history button:text-is("Export")')]);
  const file = await download.path();
  await host.click('dialog [aria-label="Close"]');
  const [chooser] = await Promise.all([host.waitForEvent('filechooser'), host.click('#import')]);
  await chooser.setFiles({ name: 'game.json', mimeType: 'application/json', buffer: await (await import('node:fs/promises')).readFile(file) });
  await host.waitForSelector('dialog:has-text("Who plays now?")');
  await host.click('dialog footer button.primary');
  await Promise.all([inGame(host), inGame(ben)]);
  for (const page of [host, ben]) await expect(page.locator('#game')).toBeVisible();
});

test('two people scan the same code', async ({ table }) => {
  const host = await table.host();
  const link = await copied(host, 'Copy link');
  const guests = [];
  for (const name of ['Ben', 'Ida']) {
    const guest = await table.device(name);
    await guest.goto(link);
    await guest.fill('#guest-name', name);
    await guest.click('#join-form .primary');
    await guest.locator('#join-pairing .qr svg').waitFor();
    guests.push({ guest, code: await copied(guest, 'Copy response') });
  }
  const enter = async (code) => {
    await host.click('text=No camera?');
    await host.fill('#reply-code', code);
    await host.click('dialog footer button:text("Connect")');
  };
  await enter(guests[0].code);
  await isIn(guests[0].guest);
  await enter(guests[1].code);
  await expect(host.locator('dialog')).toContainText('already used');
});

test('the name stays, and an empty name becomes a funny one', async ({ table }) => {
  const host = await table.device('Thea');
  await host.goto(table.url);
  await host.locator('#lobby .qr svg').first().waitFor();
  const name = await host.inputValue('#host-name');
  expect(name).toMatch(/^\S+ \S+$/);
  await host.reload();
  await host.locator('#lobby .qr svg').first().waitFor();
  expect(await host.inputValue('#host-name')).toBe(name);
  await host.fill('#host-name', '');
  await host.keyboard.press('Tab');
  await expect(host.locator('#host-name')).not.toHaveValue('');
});

test('a German host and an English guest', async ({ table }) => {
  // The name is also a word of the game. It must stay as it is.
  const host = await table.host('Hunter');
  const guest = await table.join(host, 'Stone');
  await host.click('#settings');
  await host.click('dialog label:has-text("Deutsch")');
  await expect(host.locator('html')).toHaveAttribute('lang', 'de');
  await expect(host.locator('#lobby')).toContainText('Wer spielt mit?');
  await expect(host.locator('.player-list').first()).toContainText('Hunter (Du)');
  await isIn(guest);
  await table.start(host, 'paleo');
  await inGame(guest);
  await expect(host.locator('#game')).toContainText('Wohin geht deine Gruppe?');
  await expect(guest.locator('#game')).toContainText('Where does your group go?');
  await expect(guest.locator('#game')).toContainText('Hunter');
  await expect(host.locator('#game')).toContainText('Stone');
});

test('a slow host still hears a new player', async ({ table }) => {
  const host = await table.device('Thea');
  // The line is open long before the host's page goes on.
  await host.addInitScript(() => {
    const real = RTCPeerConnection.prototype.setRemoteDescription;
    RTCPeerConnection.prototype.setRemoteDescription = async function slow(...args) {
      await real.apply(this, args);
      await new Promise((done) => { setTimeout(done, 1500); });
    };
  });
  await host.goto(table.url);
  const guest = await table.join(host, 'Ben');
  await expect(guest.locator('#join-title')).toHaveText('You are in!');
});

test('the code to join is big and uses the whole width', async ({ table }) => {
  const host = await table.host();
  const size = await host.evaluate(() => {
    const width = (name) => document.querySelector(name).getBoundingClientRect().width;
    return { qr: width('.pairing:not([hidden]) .qr'), part: width('.pairing:not([hidden])') / width('.ways') };
  });
  expect(size.qr).toBeGreaterThan(200);
  expect(size.part).toBeGreaterThan(0.95);
});

test('back in a game opens the page of this game first, then the list', async ({ table }) => {
  const host = await table.host();
  const ben = await table.join(host, 'Ben');
  await table.start(host, 'landmarks');
  await inGame(ben);
  await host.click('#back');
  await button(host, 'End game').click();
  await expect(host.locator('#setup')).toBeVisible();
  await expect(host.locator('#setup-head')).toContainText('Landmarks');
  // Play it again from here.
  await begin(host);
  await Promise.all([inGame(host), inGame(ben)]);
  await host.evaluate(() => { history.back(); }); // the button of the phone does the same
  await button(host, 'End game').click();
  await expect(host.locator('#setup-head')).toContainText('Landmarks');
  await host.click('#back');
  await expect(host.locator('#menu')).toBeVisible();
});

test('the games stand in a shelf, and each box can be opened', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#all-games');
  const covers = host.locator('dialog .covers li');
  const count = await covers.count();
  expect(count).toBeGreaterThan(20);
  await host.waitForTimeout(500);
  await host.screenshot({ path: `.local/farm/shelf-list-${info.project.name}.png` });
  await host.fill('dialog .game-search', 'hanabi');
  await expect(host.locator('dialog .covers li:visible')).toHaveCount(1);
  await host.locator('dialog header button').last().click();
  await host.click('#add-bot');
  await host.click('#to-menu');
  const cards = host.locator('#games .game-card');
  await expect(cards).toHaveCount(count);
  await expect(host.locator('.game-card.belratti')).toBeDisabled(); // needs 3 players
  await expect(host.locator('.game-card.belratti small')).toHaveText('3–7 players');
  // From A to Z, and the search finds names and words of the text.
  const names = await cards.locator('b').allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  await host.fill('#menu .game-search', 'CREW');
  await expect(host.locator('#games .game-card:visible b')).toHaveText(['The Crew', 'The Crew: Mission Deep Sea']);
  await host.fill('#menu .game-search', 'fireworks');
  await expect(host.locator('#games .game-card:visible b')).toHaveText(['Hanabi']);
  // One more player: the shelf is drawn again, and the search stays.
  await host.click('#show-players');
  await host.click('dialog .add-bot');
  await host.locator('dialog header button').last().click();
  await expect(host.locator('#games .game-card:visible')).toHaveCount(1);
  await host.fill('#menu .game-search', 'belratti');
  await expect(host.locator('.game-card.belratti')).toBeEnabled();
  await host.fill('#menu .game-search', 'zzz');
  await expect(host.locator('#menu .shelf-none')).toBeVisible();
  await host.fill('#menu .game-search', '');
  await expect(host.locator('#games .game-card:visible')).toHaveCount(count);
  await host.waitForLoadState('networkidle');
  for (const [width, height] of [[390, 760], [320, 600], [844, 390], [820, 1180], [1600, 900]]) {
    await host.setViewportSize({ width, height });
    await host.screenshot({ path: `.local/farm/shelf-${width}.png`, fullPage: true });
    // Nothing is cut off or wider than the screen, and all covers are there.
    const bad = await host.evaluate((width) => [...document.querySelectorAll('#games .game-card')].filter((card) => {
      const text = card.querySelector('.shelf-text');
      const [cover, info] = ['.cover', '.info'].map((s) => card.querySelector(s).getBoundingClientRect());
      if (info.left < cover.right || info.width <= cover.width * (width < 360 ? 1 : 1.3)) return true; // a wider box, next to the cover
      return card.getBoundingClientRect().right > innerWidth || text.scrollWidth > text.clientWidth + 1 || !card.querySelector('img').naturalWidth;
    }).map((card) => card.className), width);
    expect(bad, `${width} wide`).toEqual([]);
    expect(await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await host.click('.game-card.hanabi');
  await expect(host.locator('#setup')).toBeVisible();
});

test('the host renames players, and the name stays after a refresh', async ({ table }) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await host.click('#add-bot');
  const rename = async (place, name) => {
    await host.locator('#lobby .player-list li').nth(place).getByRole('button', { name: /^Rename/ }).click();
    await host.locator('dialog.rename input').fill(name);
    await host.keyboard.press('Enter');
    await expect(host.locator('dialog.rename')).toHaveCount(0);
    await expect(host.locator('#lobby .player-list li').nth(place)).toContainText(name);
  };
  await rename(1, 'Benno');
  await rename(2, 'Robot');
  await host.locator('#lobby .player-list').screenshot({ path: '.local/farm/names.png' });
  await rename(0, 'Theodora');
  await expect(host.locator('#host-name')).toHaveValue('Theodora');
  await expect(guest.locator('#crew')).toContainText('Benno');
  for (const page of [guest, host]) {
    await page.waitForTimeout(1500); // people are not that fast
    await page.reload();
    await isIn(guest);
  }
  for (const name of ['Theodora', 'Benno', 'Robot']) await expect(host.locator('#lobby .player-list')).toContainText(name);
  await expect(guest.locator('#crew')).toContainText('Benno');
  await expect(host.locator('#lobby .player-list .away')).toHaveCount(0, { timeout: 30000 });
  // The guest can still pick another name.
  await guest.click('#settings');
  await guest.locator('dialog').getByLabel('Your name').fill('Benjamin');
  await guest.keyboard.press('Escape');
  await expect(host.locator('#lobby .player-list')).toContainText('Benjamin');
});

test('a button writes another random name', async ({ table }) => {
  const host = await table.host('Thea');
  const generate = (page) => page.getByRole('button', { name: 'Generate' });
  await generate(host).click();
  const name = await host.inputValue('#host-name');
  expect(name).toMatch(/^\S+ \S+$/);
  await expect(host.locator('#lobby .player-list')).toContainText(name);
  await host.screenshot({ path: '.local/farm/generate.png' });
  // Somebody who joins has it, too, and later also in the settings.
  const guest = await table.device('Ben');
  await host.locator('.pairing:not([hidden]) .qr svg').first().waitFor();
  await guest.goto(await copied(host, 'Copy link'));
  const first = await guest.inputValue('#guest-name');
  await generate(guest).click();
  await expect(guest.locator('#guest-name')).not.toHaveValue(first);
  await guest.click('#settings');
  const field = guest.locator('dialog').getByLabel('Your name');
  const before = await field.inputValue();
  await generate(guest.locator('dialog')).click();
  await expect(field).not.toHaveValue(before);
});

test('the host sets how long computer players think', async ({ table }) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await host.click('#settings');
  const slider = host.getByLabel('Time for each computer move');
  await expect(slider).toHaveValue('1.3'); // the normal time
  await slider.fill('4.5');
  await expect(host.locator('dialog .slider output')).toHaveText('4.5 s');
  await host.screenshot({ path: '.local/farm/slider.png' });
  await host.reload();
  await host.locator('#lobby .qr svg').first().waitFor();
  await host.click('#settings');
  await expect(slider).toHaveValue('4.5');
  // Only the host has it: the computer players run there.
  await guest.click('#settings');
  await expect(guest.locator('dialog')).toContainText('Keep the screen on');
  await expect(guest.locator('dialog .slider')).toHaveCount(0);
});

test('without a clipboard, the link is shown to copy it by hand', async ({ table }) => {
  const host = await table.host('Thea');
  await host.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await host.locator('.pairing:not([hidden]) button:text-is("Copy link")').click();
  const field = host.locator('dialog textarea');
  await expect(field).toHaveValue(/^http.*#/);
  expect(await field.evaluate((node) => node.selectionEnd - node.selectionStart === node.value.length)).toBe(true);
});

test('the page starts in English, also in a German browser', async ({ table }) => {
  const host = await table.host('Thea', { locale: 'de-DE' });
  expect(await host.evaluate(() => navigator.language)).toBe('de-DE');
  await expect(host.locator('html')).toHaveAttribute('lang', 'en');
  await expect(host.locator('#lobby')).toContainText('Who is playing?');
  await host.click('#settings');
  await host.click('dialog label:has-text("Deutsch")');
  await expect(host.locator('#lobby')).toContainText('Wer spielt mit?');
  await host.reload();
  await expect(host.locator('#lobby')).toContainText('Wer spielt mit?');
});

test('the host renames a computer player in the menu and in a game', async ({ table }) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  const rename = async (name) => {
    await host.click('#show-players');
    const robot = host.locator('dialog .player-list li').nth(1);
    await robot.getByRole('button', { name: /^Rename/ }).click();
    await host.locator('dialog.rename input').fill(name);
    await host.keyboard.press('Enter');
    await expect(robot).toContainText(name);
    await host.keyboard.press('Escape');
  };
  await host.click('#to-menu');
  await rename('Robo');
  await table.start(host, 'bombbusters');
  await expect(host.locator('#game')).toContainText('Robo');
  await rename('Blechi');
  await expect(host.locator('#game')).toContainText('Blechi');
  await host.reload();
  await expect(host.locator('#game')).toContainText('Blechi');
});

test('the bars on the wooden table are solid, so nothing shines through', async ({ table }) => {
  const host = await table.host('Thea', { viewport: { width: 390, height: 844 } });
  await host.click('#add-bot');
  await host.click('#add-bot');
  await table.start(host, 'paleo');
  for (const bar of ['#topbar', '#footer']) {
    await expect(host.locator(bar)).toHaveCSS('background-image', /table-day\.webp/);
    await expect(host.locator(bar)).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
});

test('before a game with roles all pick their role themselves', async ({ table }, info) => {
  const host = await table.host('Thea');
  const guest = await table.join(host, 'Ben');
  await host.click('#add-bot');
  await host.click('#to-menu');
  await host.click('.game-card.adventure');
  await host.click('#start');
  const role = (page, name) => page.locator('.role', { hasText: name });
  await expect(host.locator('#start-roles')).toBeVisible();
  await expect(guest.locator('#start-roles')).toHaveCount(0);
  await expect(guest.locator('.role')).toHaveCount(10);
  await role(guest, 'Healer').click();
  await expect(role(host, 'Healer')).toContainText('Ben');
  await expect(role(host, 'Healer')).toBeDisabled();
  await role(host, 'Warrior').click();
  await role(host, 'Fighter').click(); // a change of mind
  await expect(role(guest, 'Fighter')).toContainText('Thea');
  await expect(role(guest, 'Warrior')).toBeEnabled();
  await host.locator('.role-seats button').nth(1).click(); // the computer player
  await role(host, 'Warrior').click();
  await expect(guest.locator('#roles')).toContainText('Everybody has a role.');
  await host.screenshot({ path: `.local/farm/roles-${info.project.name}.png`, fullPage: true });
  await host.reload();
  await expect(role(host, 'Healer')).toContainText('Ben');
  await host.click('#back');
  await expect(host.locator('#setup')).toBeVisible();
  await host.click('#start');
  await role(guest, 'Healer').click();
  await expect(role(host, 'Healer')).toContainText('Ben');
  await host.click('#start-roles');
  await expect(guest.locator('.ad-hero', { hasText: 'Ben' })).toContainText('Healer');
  await expect(guest.locator('.ad-hero')).toHaveCount(3);
});

test('the other games with roles: the needed role is always given', async ({ table }, info) => {
  const host = await table.host('Thea');
  await host.click('#add-bot');
  for (const [id, name, tag] of [['skyteam', 'Copilot', 'Copilot'], ['landmarks', 'Explorer', null], ['mysterium', 'Ghost', 'Ghost'], ['duet', 'Side B', 'B']]) {
    await host.evaluate(() => scrollTo(0, 0));
    if (await host.locator('#lobby').isVisible()) await host.click('#to-menu');
    await host.click(`.game-card.${id}`);
    await host.click('#start');
    await host.locator('.role', { has: host.getByText(name, { exact: true }) }).click();
    await expect(host.locator('.role.chosen'), id).toContainText('Thea');
    await host.screenshot({ path: `.local/farm/roles-${id}-${info.project.name}.png` });
    await host.click('#start-roles');
    await expect(host.locator('#game'), id).toBeVisible();
    if (tag) await expect(host.locator('#crew .chip').first(), id).toContainText(tag);
    await host.click('#back');
    await host.locator('dialog footer button').last().click();
    await host.locator('#setup').waitFor();
    await host.click('#back');
  }
});
