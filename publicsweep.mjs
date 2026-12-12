import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const base = 'http://localhost:4200';
const pages = ['/properties', '/properties/marigold-walk-apartment', '/contact'];
const widths = [320, 390, 1440];
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const fails = [];
for (const lang of ['en', 'ar']) {
  for (const width of widths) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(code => { try { localStorage.setItem('enhance.lang', code); } catch {} }, lang);
    const page = await ctx.newPage();
    for (const route of pages) {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);
      const m = await page.evaluate(() => ({
        dir: document.documentElement.getAttribute('dir'),
        over: document.documentElement.scrollWidth - window.innerWidth,
        wide: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().width > window.innerWidth + 1 && el.children.length === 0).slice(0, 2).map(el => `${el.tagName.toLowerCase()}.${(typeof el.className === 'string' ? el.className.split(' ')[0] : '')} ${Math.round(el.getBoundingClientRect().width)}`),
      }));
      if (m.over > 1 || m.wide.length || (lang === 'ar' && m.dir !== 'rtl')) fails.push({ lang, width, route, ...m });
    }
    await ctx.close();
  }
}
console.log(fails.length ? JSON.stringify(fails, null, 1) : 'public pages clean across 18 combinations');
await browser.close();
