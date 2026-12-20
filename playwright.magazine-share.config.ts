import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const loopbackURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = loopbackURL ?? 'http://127.0.0.1:55980';
if (new URL(baseURL).hostname !== '127.0.0.1') throw new Error('Magazine checks require a loopback server.');

export default defineConfig({
  ...base,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  testMatch: 'magazine-share-recovery.spec.ts',
  projects: [{ name: 'iPhone 13 Mini WebKit', use: { ...devices['iPhone 13 Mini'] } }],
  use: { ...base.use, baseURL },
  webServer: loopbackURL ? undefined : {
    command: 'node_modules/.bin/vite --mode test --host 127.0.0.1 --port 55980 --strictPort',
    env: { VITE_API_URL: baseURL },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
