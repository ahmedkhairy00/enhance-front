import { defineConfig, devices } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';

/**
 * The live workspace-admin run.
 *
 * This is the second of the repo's two browser configurations and it answers a different question from
 * `playwright.config.ts`: that one drives a local build against a local API, so nothing it does reaches a real
 * workspace. This one measures the deployed pair, because the defect it exists to catch - a screen that arrives
 * late, or wider than the phone it is on - only shows up where the real session, the real data and the real
 * network are.
 *
 * It is read-only: no form is submitted and no record is created. The session is a real sign-in, supplied at run
 * time (see e2e/live/README.md); nothing about the account lives in the repository.
 *
 * Two widths, because a screen that only holds at one of them is a screen with an overflow: a desk at 1440 and a
 * phone at 390, the two the product has been reviewed at.
 */
export default defineConfig({
  testDir: './e2e/live',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'artifacts/report.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://enhance-front.vercel.app',
    launchOptions: {
      executablePath: chromeBinary(),
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    },
    screenshot: 'off',
    trace: 'off'
  },
  projects: [
    { name: 'desk-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, isMobile: true } }
  ]
});
