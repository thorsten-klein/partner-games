// Browser tests. Run them with: npm run test:browser
import { defineConfig, devices } from '@playwright/test';

// The players are all on one computer, so devices must find each other on it.
// Without a network, Chrome finds no address of its own. With camera rights it also uses 127.0.0.1.
const rights = process.env.NO_NETWORK ? { permissions: ['camera', 'microphone'] } : {};
const chromium = { ...rights, launchOptions: { args: ['--allow-loopback-in-peer-connection', '--no-sandbox', '--disable-dev-shm-usage'] } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-US' };

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60000,
  workers: process.env.WORKERS ? Number(process.env.WORKERS) : '50%',
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: { ...phone, actionTimeout: 12000, trace: 'retain-on-failure' },
  projects: [
    { name: 'portrait', use: { ...chromium } },
    { name: 'landscape', testMatch: 'games.spec.js', use: { ...chromium, viewport: { width: 844, height: 390 } } },
    // Safari and Firefox: connecting and refreshing is what differs there.
    { name: 'firefox', testMatch: ['room.spec.js', 'lobby.spec.js'], use: { browserName: 'firefox', viewport: devices['Desktop Firefox'].viewport } },
    { name: 'webkit', testMatch: ['room.spec.js', 'lobby.spec.js'], use: { browserName: 'webkit' } },
  ],
});
