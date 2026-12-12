import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const roles = [
  ['admin@enhance.local', 'Enhance2026!', 'admin'],
  ['manager.local@enhance.local', 'Local2026!m', 'manager'],
  ['sales.local@enhance.local', 'Local2026!x', 'sales'],
];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, password, label] of roles) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
  await page.waitForSelector('#email-input');
  await page.fill('#email-input', email);
  await page.fill('#password-input', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !String(u).includes('/login'));
  await page.waitForTimeout(1500);
  const links = await page.$$eval('#admin-nav a[href], nav a[href]', as => [...new Set(as.map(a => new URL(a.href).pathname))].filter(p => p.startsWith('/admin')));
  console.log(`${label}: ${links.length} screens ${JSON.stringify(links)}`);
  for (const link of links) {
    await page.goto(base + link, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const vw = window.innerWidth;
      const wraps = [...document.querySelectorAll('.table-wrap')].map(w => w.scrollWidth - w.clientWidth).filter(d => d > 1);
      const wide = [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().width > vw + 1 && !el.closest('.table-wrap')).length;
      return { page: document.documentElement.scrollWidth - vw, clippedTables: wraps.length, worstClip: wraps.length ? Math.max(...wraps) : 0, wideOutsideTables: wide };
    });
    if (m.page > 1 || m.clippedTables || m.wideOutsideTables) console.log('  FAIL', link, JSON.stringify(m));
  }
  await ctx.close();
}
await browser.close();
