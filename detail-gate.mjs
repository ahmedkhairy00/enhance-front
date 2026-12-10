import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const widths = [320,360,390,430,768,1024,1280,1440,1920];
const paths = ['/properties/xss-probe-villa','/projects/xss-probe-project','/properties/sunstone-park-villa'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const rows = [];
for (const lang of ['en','ar']) {
  for (const w of widths) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    for (const path of paths) {
      await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(700);
      const r = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      rows.push({ lang, w, path, ok: r.sw <= r.cw, sw: r.sw, cw: r.cw });
    }
    await c.close();
  }
}
const bad = rows.filter(r => !r.ok);
console.log('measurements', rows.length, 'failures', bad.length, JSON.stringify(bad.slice(0,4)));
await b.close();
