import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', 'sales.local@enhance.local');
  await page.fill('#password-input', 'Local2026!x');
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.goto(base + '/sales', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  console.log(width, 'stats', JSON.stringify(await page.$$eval('dl.desk__stats div', ds => ds.map(d => d.textContent.replace(/\s+/g, ' ').trim()))));
  console.log(width, 'scrollWidth', await page.evaluate(() => document.documentElement.scrollWidth));
  await page.screenshot({ path: `/downloads/broker-desk-${width}.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
