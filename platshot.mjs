import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const routes = ['/admin/platform', '/admin/companies', '/admin/properties', '/admin/reports', '/admin/campaigns', '/admin/backoffice'];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'admin@enhance.local');
await page.fill('#password-input', 'Enhance2026!');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
await page.waitForTimeout(1500);
for (const route of routes) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const m = await page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [...document.querySelectorAll('body *')]
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > vw + 1 && el.children.length === 0;
      })
      .slice(0, 6)
      .map(el => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0,2).join('.') : ''} w=${Math.round(el.getBoundingClientRect().width)} "${(el.textContent || '').trim().slice(0, 30)}"`);
    const wraps = [...document.querySelectorAll('.table-wrap, .platform-table, table')].map(t => t.scrollWidth - t.clientWidth).filter(d => d > 1);
    return { page: document.documentElement.scrollWidth - vw, offenders, tableOverflow: wraps };
  });
  console.log(route, JSON.stringify(m));
  await page.screenshot({ path: `/downloads/m390${route.replace(/\//g, '_')}.png`, fullPage: true });
}
await browser.close();
