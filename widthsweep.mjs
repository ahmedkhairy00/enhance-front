import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const widths = [320, 390, 1440, 1920];
const langs = ['en', 'ar'];
const screens = [
  ['/admin/backoffice', 'admin@enhance.local', 'Enhance2026!'],
  ['/admin/platform', 'admin@enhance.local', 'Enhance2026!'],
  
];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const fails = [];
for (const [route, email, password] of screens) {
  for (const lang of langs) {
    for (const width of widths) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      await ctx.addInitScript(code => { try { localStorage.setItem('enhance.lang', code); } catch {} }, lang);
      const page = await ctx.newPage();
      await page.goto(base + '/admin/login', { waitUntil: 'networkidle' });
      await page.waitForSelector('#email-input');
      await page.fill('#email-input', email);
      await page.fill('#password-input', password);
      await page.click('button[type=submit]');
      await page.waitForURL(u => !String(u).includes('/login'));
      await page.goto(base + route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1400);
      const m = await page.evaluate(() => ({
        dir: document.documentElement.getAttribute('dir'),
        lang: document.documentElement.getAttribute('lang'),
        page: document.documentElement.scrollWidth - window.innerWidth,
        tables: [...document.querySelectorAll('table')].map(t => t.scrollWidth - t.clientWidth).filter(d => d > 1),
      }));
      const bad = m.page > 1 || m.tables.length;
      if (bad || (lang === 'ar' && m.dir !== 'rtl')) fails.push({ route, lang, width, ...m });
      await ctx.close();
    }
  }
}
console.log(fails.length ? JSON.stringify(fails, null, 1) : 'no failures across 36 combinations');
await browser.close();
