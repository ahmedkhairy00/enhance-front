import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const widths = [320,360,390,430,768,1024,1280,1440,1920];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const rows = [];
for (const lang of ['en','ar']) {
  for (const w of widths) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    for (const path of ['/properties?q=villa&type=Villa&beds=3&price=10000000-', '/s/enhance']) {
      await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(900);
      const r = await p.evaluate(() => ({
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        body: document.body.scrollWidth,
        filters: document.querySelectorAll('.filters select').length,
        stripCells: document.querySelectorAll('.strip__cell').length,
      }));
      rows.push({ lang, w, path: path.slice(0, 12), ...r, ok: r.sw <= r.cw && r.body <= r.cw });
    }
    if (w === 1440 || w === 390) await p.screenshot({ path: `/downloads/root/filters-${lang}-${w}.png`, fullPage: true });
    await c.close();
  }
}
const bad = rows.filter(r => !r.ok);
console.log('combinations', rows.length, 'failures', bad.length, JSON.stringify(bad.slice(0, 6)));
console.log('sample', JSON.stringify(rows[0]), JSON.stringify(rows[rows.length-1]));
await b.close();
