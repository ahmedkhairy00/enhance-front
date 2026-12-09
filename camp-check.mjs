import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en', 1440], ['ar', 1440], ['ar', 390], ['en', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2000);
  for (const route of ['/admin/campaigns', '/admin/reports']) {
    await p.goto('http://127.0.0.1:4200' + route, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1800);
    const info = await p.evaluate(() => ({
      h: document.querySelector('h1,h2')?.textContent?.trim().slice(0, 40),
      iframe: !!document.querySelector('iframe'),
      frameBody: (() => { const f = document.querySelector('iframe'); try { return f?.contentDocument?.body?.innerText?.trim().slice(0, 60) ?? null; } catch { return 'blocked'; } })(),
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      controls: document.querySelectorAll('input,select,textarea,button').length,
    }));
    console.log(lang, w, route, JSON.stringify(info), 'console errors:', errs.length);
    await p.screenshot({ path: `/downloads/camp/${lang}-${w}-${route.split('/').pop()}.png`, fullPage: w === 1440 });
  }
  await c.close();
}
await b.close();
