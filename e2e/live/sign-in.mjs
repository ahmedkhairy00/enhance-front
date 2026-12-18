/**
 * Signs in as the demo workspace's admin and leaves the session where the suite expects it.
 *
 * A token is a live sign-in, not a password, so nothing about the account belongs in the repository. This step
 * reads the two values at run time, signs in through the real login form - the same one a person uses - and
 * writes only the token to artifacts/ (ignored by git, like every other run artifact).
 *
 *   E2E_EMAIL, E2E_PASSWORD   the demo workspace admin, from the vault entry
 *                             "Enhance demo tenant (Palm Court Realty)"
 *   E2E_BASE_URL              where to sign in (default the deployed front)
 *   E2E_TOKEN_FILE            where to leave the token (default artifacts/e2e-token.txt)
 *
 * If E2E_TOKEN or E2E_TOKEN_FILE is already set there is nothing to do, and the script says so and exits.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { chromeBinary } from '../../scripts/lib/chrome.mjs';

const BASE_URL = process.env.E2E_BASE_URL ?? 'https://enhance-front.vercel.app';
const OUT = process.env.E2E_TOKEN_FILE ?? path.resolve('artifacts/e2e-token.txt');
const VAULT_ENTRY = 'Enhance demo tenant (Palm Court Realty)';

if ((process.env.E2E_TOKEN ?? '').trim()) {
  console.log('E2E_TOKEN is set; nothing to sign in for.');
  process.exit(0);
}
if (process.env.E2E_TOKEN_FILE) {
  console.log(`E2E_TOKEN_FILE is set (${process.env.E2E_TOKEN_FILE}); nothing to sign in for.`);
  process.exit(0);
}

const email = (process.env.E2E_EMAIL ?? '').trim();
const password = process.env.E2E_PASSWORD ?? '';
if (!email || !password) {
  console.error(
    [
      'Signing in needs E2E_EMAIL and E2E_PASSWORD.',
      '',
      `They are the demo workspace admin, kept in the vault entry "${VAULT_ENTRY}".`,
      'A person: read them from the vault and export them for this run only, never into a file in the repo:',
      '',
      '    E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e:live',
      '',
      'An agent: sign in once with the vault entry and leave the token in the file instead (E2E_TOKEN_FILE),',
      'or set E2E_TOKEN. See e2e/live/README.md.'
    ].join('\n')
  );
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: chromeBinary(),
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'load', timeout: 60_000 });

  await page.locator('input[type="email"], #email').first().fill(email);
  await page.locator('input[type="password"], #password').first().fill(password);
  await page.locator('button[type="submit"]').first().click();

  await page
    .waitForFunction(() => !location.pathname.startsWith('/admin/login'), undefined, { timeout: 45_000 })
    .catch(() => {});
  if (new URL(page.url()).pathname.startsWith('/admin/login')) {
    const said = await page
      .locator('[role="alert"], .failure')
      .first()
      .textContent()
      .catch(() => null);
    throw new Error(`still on the login page after signing in${said ? `: ${said.trim()}` : ''}`);
  }

  const session = await page.evaluate(() => ({
    token: localStorage.getItem('enhance.token'),
    tenant: localStorage.getItem('enhance.tenant')
  }));
  if (!session.token) throw new Error('signed in, but no enhance.token was stored');

  const claims = JSON.parse(Buffer.from(session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  const role = claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ?? claims.role ?? null;

  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, session.token + '\n', { mode: 0o600 });

  console.log(`signed in at ${BASE_URL}`);
  console.log(`  account : ${email}`);
  console.log(`  role    : ${role}`);
  console.log(`  tenant  : ${session.tenant ?? claims.tenant ?? '(none)'}`);
  console.log(`  token   : written to ${OUT} (mode 600, not printed)`);
  if (role !== 'Admin') {
    console.error('  warning : the suite is written for a workspace Admin; this session is not one, and some checks will not apply.');
  }
} finally {
  await browser.close();
}
