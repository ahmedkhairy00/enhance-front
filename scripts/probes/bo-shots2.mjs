import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar', 'de']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2200);
  const idx = await p.evaluate(() => [...document.querySelectorAll('table')].findIndex(t => t.querySelectorAll('th').length === 6));
  const t = p.locator('table').nth(idx);
  await t.scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  const wrap = p.locator('.table-wrap').nth(await p.evaluate(i => [...document.querySelectorAll('.table-wrap')].findIndex(w => w.querySelectorAll('th').length === 6), idx));
  await wrap.screenshot({ path: `/downloads/bo/bo-${lang}.png` });
  const size = await wrap.evaluate(el => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(el).backgroundColor]; });
  console.log(lang, 'table index', idx, 'wrap', JSON.stringify(size));
  await c.close();
}
await b.close();
