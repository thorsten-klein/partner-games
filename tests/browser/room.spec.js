// "Via Internet": all players use one code. The server is a local one.
import { copied, expect, inGame, isIn, test } from './table.js';

test('three players join at once, refresh, and one comes late', async ({ table }) => {
  const host = await table.host('Thea', { way: 'room' });
  await expect(host.locator('body')).toContainText('The room is open.');
  const link = await copied(host, 'Copy link');
  const enter = async (name) => {
    const guest = await table.device(name, { way: 'room' });
    await guest.goto(link);
    await guest.fill('#guest-name', name);
    await guest.click('#join-form .primary');
    await isIn(guest);
    return guest;
  };
  const guests = await Promise.all(['Ben', 'Ida', 'Kim'].map(enter));
  await expect(host.locator('.player-list').first().locator('li:not(.away)')).toHaveCount(4);
  await guests[0].reload();
  await isIn(guests[0]);

  await table.start(host, 'justone');
  await Promise.all(guests.map(inGame));
  await guests[1].reload();
  await inGame(guests[1]);
  await host.reload();
  await inGame(host);
  await Promise.all(guests.map(inGame));
  await expect(host.locator('#crew .away')).toHaveCount(0, { timeout: 30000 });
  await enter('Mia');
});
