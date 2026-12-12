import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'admin@enhance.local');
await page.fill('#password-input', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
await page.waitForTimeout(1200);
for (const route of ['/admin/backoffice', '/admin/reports']) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const detail = await page.evaluate(() => {
    const out = [];
    for (const t of document.querySelectorAll('table')) {
      const over = t.scrollWidth - t.clientWidth;
      if (over <= 1) continue;
      const heading = t.closest('section')?.querySelector('h2, h3')?.textContent?.trim() ?? t.className;
      const wide = [...t.querySelectorAll('*')]
        .filter(el => el.getBoundingClientRect().width > t.clientWidth + 1)
        .slice(0, 3)
        .map(el => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : ''} w=${Math.round(el.getBoundingClientRect().width)} "${(el.textContent || '').trim().slice(0, 24)}"`);
      out.push({ heading, over, clientWidth: t.clientWidth, wide });
    }
    return out;
  });
  console.log(route, JSON.stringify(detail));
}
await browser.close();
