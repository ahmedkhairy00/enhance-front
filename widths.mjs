import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const browser = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const results = [];
for (const lang of ['en', 'ar']) {
  for (const w of [320, 360, 768, 1440, 1920]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(l => localStorage.setItem('enhance.lang', l), lang);
    await page.goto('http://localhost:4200/admin/login', { waitUntil: 'networkidle' });
    await page.fill('input[type=email], input[name=email]', 'admin@enhance.local');
    await page.fill('input[type=password]', 'Enhance2026!');
    await page.click('button[type=submit]');
    await page.waitForTimeout(2000);
    await page.goto('http://localhost:4200/admin/campaigns', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, dir: document.documentElement.dir }));
    results.push({ lang, w, ...m, overflow: m.sw > m.cw + 1 });
    if (w === 320) await page.screenshot({ path: `/tmp/ef/w320-${lang}.png`, fullPage: false });
    await ctx.close();
  }
}
console.log(JSON.stringify(results, null, 0));
await browser.close();
