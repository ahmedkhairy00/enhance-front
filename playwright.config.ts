import { defineConfig, devices } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';

/**
 * The browser checks drive the app as it actually runs: a static build of this repository against a local API, so
 * nothing here reaches the deployed site or writes into a real workspace's data.
 *
 * The two projects are the two widths every screen has to hold: a desk at 1440 and a phone at 390. A screen that
 * only passes at one of them is a screen with an overflow.
 */
export default defineConfig({
  testDir: './e2e',
  // e2e/live drives the deployed pair and needs a real sign-in; it has its own config (playwright.live.config.ts)
  // and must never be picked up by the local run, which would try to reach it at localhost.
  testIgnore: ['live/**'],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'e2e/report.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200',
    launchOptions: { executablePath: chromeBinary(), args: ['--no-sandbox', '--disable-gpu'] },
    screenshot: 'off',
    trace: 'off'
  },
  projects: [
    { name: 'desk-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, isMobile: true } }
  ]
});
