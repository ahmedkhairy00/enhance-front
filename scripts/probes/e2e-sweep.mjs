import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const routes = ['/', '/properties', '/properties/xss-probe-villa', '/projects', '/projects/xss-probe-project', '/offering', '/assistant', '/contact', '/sales', '/signup', '/admin/login', '/s/enhance', '/s/enhance/properties', '/s/enhance/projects'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const bad = [];
let total = 0;
for (const lang of ['en','ar']) {
  for (const w of [1440, 390]) {
    const c = await b.newContext({ viewport: { width: w, height: 900 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    const errors = [];
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 80)); });
    p.on('pageerror', e => errors.push('PAGEERROR ' + String(e).slice(0, 80)));
    for (const r of routes) {
      total++;
      errors.length = 0;
      const resp = await p.goto('http://127.0.0.1:4200' + r, { waitUntil: 'networkidle' });
      await p.waitForTimeout(900);
      const info = await p.evaluate(() => ({
        dir: document.documentElement.dir,
        h1: !!document.querySelector('h1'),
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        len: document.body.innerText.length,
        path: location.pathname,
      }));
      const overflow = info.sw > info.cw;
      const langOk = lang === 'ar' ? info.dir === 'rtl' : info.dir === 'ltr';
      if (overflow || !langOk || errors.length || info.len < 80 || resp?.status() >= 400) {
        bad.push({ r, lang, w, status: resp?.status(), overflow, langOk, h1: info.h1, len: info.len, landed: info.path, errors: errors.slice(0, 2) });
      }
    }
    await c.close();
  }
}
console.log('checks', total, 'failures', bad.length);
for (const x of bad) console.log(JSON.stringify(x));
await b.close();
