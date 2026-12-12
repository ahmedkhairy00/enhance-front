import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const routes = ['/admin/dashboard', '/admin/backoffice', '/admin/appointments', '/admin/contracts', '/admin/campaigns'];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
await page.waitForSelector('#email-input');
await page.fill('#email-input', 'manager.local@enhance.local');
await page.fill('#password-input', 'Local2026!m');
await page.click('button[type=submit]');
await page.waitForURL(u => !String(u).includes('/login'));
await page.waitForTimeout(1200);
for (const route of routes) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  const info = await page.evaluate(() => {
    const vw = window.innerWidth;
    const wide = [...document.querySelectorAll('*')]
      .filter(el => el.getBoundingClientRect().width > vw + 1)
      .slice(0, 4)
      .map(el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} ${Math.round(el.getBoundingClientRect().width)}`);
    const wraps = [...document.querySelectorAll('.table-wrap')].map(w => ({ client: w.clientWidth, scroll: w.scrollWidth }));
    return { vw, scrollWidth: document.documentElement.scrollWidth, wide, wraps };
  });
  const name = route.replace(/[\/]/g, '_');
  await page.screenshot({ path: `/downloads/m390${name}.png`, fullPage: true });
  console.log(route, JSON.stringify(info));
}
await browser.close();
