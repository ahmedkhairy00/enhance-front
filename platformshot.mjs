import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [width, label] of [[390, '390'], [1440, '1440']]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', 'admin@enhance.local');
  await page.fill('#password-input', 'Enhance2026!');
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.goto(base + '/admin/platform', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  console.log(label, 'scrollWidth', await page.evaluate(() => document.documentElement.scrollWidth), 'tables', await page.evaluate(() => [...document.querySelectorAll('table')].map(t => `${t.className}:${t.scrollWidth - t.clientWidth}`)));
  await page.screenshot({ path: `/downloads/platform-${label}.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
