import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const loopbackURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = loopbackURL ?? 'http://127.0.0.1:55979';
if (new URL(baseURL).hostname !== '127.0.0.1') throw new Error('Magazine checks require a loopback server.');
const phone = process.env.MAGAZINE_HISTORY_WEBKIT === '1'
  ? { name: 'iPhone 13 Mini WebKit', use: devices['iPhone 13 Mini'] }
  : { name: 'Mobile Chrome', use: devices['Pixel 5'] };

export default defineConfig({
  ...base,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  testMatch: ['magazine-conversation-history.spec.ts', 'magazine-quote-links.spec.ts', 'magazine-reading-return.spec.ts'],
  projects: [phone],
  use: { ...base.use, baseURL },
  webServer: loopbackURL ? undefined : {
    // Test mode disables proxying. The reader fixtures fulfill every API request.
    command: 'node_modules/.bin/vite --mode test --host 127.0.0.1 --port 55979 --strictPort',
    env: { VITE_API_URL: baseURL },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
