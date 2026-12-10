import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar', 'de', 'es', 'fr']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang, deviceScaleFactor: 1 });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2000);
  const box = await p.evaluate(() => {
    const tables = [...document.querySelectorAll('.table-wrap')];
    const el = tables[0];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.x) - 24), y: Math.max(0, Math.round(r.y) - 24), w: Math.round(r.width) + 48, h: Math.round(r.height) + 48 };
  });
  console.log(lang, JSON.stringify(box));
  if (box) await p.screenshot({ path: `/downloads/bo/bo-${lang}.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  await c.close();
}
await b.close();
