import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const out = [];
for (const lang of ['en', 'ar']) {
  for (const w of [320, 360]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(l => localStorage.setItem('enhance.lang', l), lang);
    await page.goto('http://localhost:4200/admin/login', { waitUntil: 'networkidle' });
    await page.fill('input[type=email], input[name=email]', 'admin@enhance.local');
    await page.fill('input[type=password]', 'Enhance2026!');
    await page.click('button[type=submit]');
    await page.waitForTimeout(1800);
    await page.goto('http://localhost:4200/admin/campaigns', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    out.push({ lang, w, ...m, overflow: m.sw > m.cw + 1 });
    await ctx.close();
  }
}
console.log(JSON.stringify(out));
await browser.close();
