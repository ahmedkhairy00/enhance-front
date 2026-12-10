import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(3000);
for (const path of ['/admin/projects', '/admin/leads']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  console.log(path, JSON.stringify(await p.evaluate(() => ({
    rows: document.querySelectorAll('tbody tr').length,
    cards: document.querySelectorAll('[class*=row], [class*=card]').length,
    hasProbe: document.body.innerText.includes('probe@example.com'),
    hasProject: document.body.innerText.includes('Project'),
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
  }))));
}
await b.close();
