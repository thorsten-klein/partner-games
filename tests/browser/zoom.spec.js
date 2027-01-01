// The size of the page must come to rest. These browsers show scrollbars, like on a computer.
import { expect, test } from './table.js';

test.use({ hasTouch: false, launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--allow-loopback-in-peer-connection', '--no-sandbox', '--disable-dev-shm-usage'] } });

// Counts how often the table gets another size while nobody does anything.
const watchSize = (page) => page.evaluate(() => {
  const table = document.querySelector('#table');
  let old = '';
  window.sizes = [];
  const look = () => {
    const size = `${table.style.width} ${table.style.zoom} ${table.offsetHeight}`;
    if (size !== old) window.sizes.push(size);
    old = size;
    requestAnimationFrame(look);
  };
  look();
});

for (const [id, button] of [['ultraviolet', '#pics-out'], ['ultraviolet', '#pics-in'], ['mysterium', '#pics-in'], ['bandido', '#pics-in']]) {
  test(`${id}: the page does not blink after ${button}`, async ({ table }) => {
    const host = await table.host('Thea', { viewport: { width: 1024, height: 760 } });
    await host.click('#add-bot');
    await table.start(host, id);
    await watchSize(host);
    await host.click(button);
    for (let height = 760; height >= 480; height -= 7) {
      await host.setViewportSize({ width: 1024, height });
      await host.waitForTimeout(120);
      await host.evaluate(() => { window.sizes = []; });
      await host.waitForTimeout(150);
      const sizes = await host.evaluate(() => window.sizes);
      expect(sizes.length, `at a height of ${height}: ${sizes.slice(0, 2).join(' <-> ')}`).toBeLessThan(5);
    }
  });
}
