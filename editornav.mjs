import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('response', async r => { if (r.url().includes('/api/permissions/me')) console.log('permissions/me', r.status()); });
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'mona@enhance.local');
await page.fill('#password-input', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
for (const wait of [1500, 3000]) {
  await page.waitForTimeout(wait);
  console.log(`after ${wait}ms nav:`, JSON.stringify(await page.$$eval('#admin-nav a', as => as.map(a => a.textContent.trim()))));
}
const token = await page.evaluate(() => JSON.parse(localStorage.getItem('enhance.session') ?? '{}')?.token ?? Object.keys(localStorage));
console.log('session keys', JSON.stringify(token).slice(0, 80));
await browser.close();
