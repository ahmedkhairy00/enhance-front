import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [w, name] of [[390, 'phone'], [1024, 'desktop']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('file:///tmp/preview.html', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `/downloads/email-unit-${name}.png`, fullPage: true });
  console.log(name, 'scrollWidth', await page.evaluate(() => document.documentElement.scrollWidth));
  await ctx.close();
}
await browser.close();
