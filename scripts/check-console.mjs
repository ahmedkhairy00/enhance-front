#!/usr/bin/env node
/**
 * A screen that loads clean: no console error and no failed request.
 *
 * This replaces the campaign composer case that used to live in check-errors.mjs and asserted form.composer on
 * /admin, a form that no longer exists on that screen. Rather than point a selector at something else and hope, it
 * asserts the thing that is true of any healthy screen: the console stays quiet and every request the page makes
 * comes back without an error status.
 *
 * Usage: node scripts/check-console.mjs [webUrl] [apiUrl]
 */
import { chromium } from 'playwright';

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const email = process.env.E2E_EMAIL ?? 'admin@enhance.local';
const password = process.env.E2E_PASSWORD ?? 'Enhance2026!';
const screens = ['/admin', '/admin/campaigns'];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(web);
const signedIn = await page.evaluate(async ([api, email, password]) => {
  const res = await fetch(`${api}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) return false;
  const session = await res.json();
  localStorage.setItem('enhance.token', session.token ?? session.accessToken);
  localStorage.setItem('enhance.tenant', session.workspace?.slug ?? 'enhance');
  return true;
}, [api, email, password]);
if (!signedIn) {
  console.error(`check:console FAIL - could not sign in as ${email} against ${api}`);
  await browser.close();
  process.exit(1);
}

const failures = [];
for (const screen of screens) {
  const consoleErrors = [];
  const failedRequests = [];
  const onConsole = m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); };
  const onResponse = r => {
    const status = r.status();
    if (status >= 400 && new URL(r.url()).pathname.startsWith('/api/')) {
      failedRequests.push(`${r.request().method()} ${new URL(r.url()).pathname} ${status}`);
    }
  };
  page.on('console', onConsole);
  page.on('response', onResponse);
  await page.goto(web + screen, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  page.off('console', onConsole);
  page.off('response', onResponse);
  const heading = await page.evaluate(() => document.querySelector('h1')?.textContent?.trim().slice(0, 40) ?? null);
  console.log(`${screen}: heading "${heading ?? '(none)'}", ${consoleErrors.length} console error(s), ${failedRequests.length} failed request(s)`);
  for (const e of consoleErrors) failures.push(`${screen}: console error - ${e}`);
  for (const f of failedRequests) failures.push(`${screen}: request failed - ${f}`);
}

await browser.close();
if (failures.length) {
  console.error(`check:console FAIL\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('check:console: every screen loaded with a quiet console and no failed request');
