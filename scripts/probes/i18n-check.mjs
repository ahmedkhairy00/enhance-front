import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['es', 'fr', 'de']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  for (const path of ['/admin/contracts', '/admin/contract-template', '/admin/contracts/new']) {
    await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1300);
    const main = await p.locator('main, .admin-content, body').first().innerText();
    console.log(lang, path, '|', main.replace(/\s+/g, ' ').slice(60, 320));
  }
  await c.close();
}
await b.close();
