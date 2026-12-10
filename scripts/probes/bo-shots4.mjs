import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar', 'de']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1200 }, locale: lang, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2200);
  const idx = await p.evaluate(() => [...document.querySelectorAll('.table-wrap')].findIndex(w => {
    const tr = w.querySelector('tbody tr'); if (!tr) return false;
    const tds = [...tr.querySelectorAll('td')];
    return tds.length === 6 && /\d{1,2}[\/.]\d{1,2}[\/.]\d{2}/.test(tds[5].textContent);
  }));
  const wrap = p.locator('.table-wrap').nth(idx);
  await wrap.scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  const info = await wrap.evaluate(el => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), rows: el.querySelectorAll('tbody tr').length }; });
  const pad = 40;
  await p.screenshot({ path: `/downloads/bo/raw-${lang}.png`, clip: { x: info.x - pad, y: info.y - pad, width: info.w + pad * 2, height: info.h + pad * 2 } });
  console.log(lang, 'index', idx, JSON.stringify(info));
  await c.close();
}
await b.close();
