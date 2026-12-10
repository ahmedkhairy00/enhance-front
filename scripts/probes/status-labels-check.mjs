import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['ar',1440],['en',1440]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(3000);
  const r = await p.evaluate(() => ({
    statusWords: [...document.querySelectorAll('.rows__label, .pipeline__label, .rows__item .rows__name, .rows__meta')].map(e => e.textContent.trim()).slice(0, 12),
    bodyHasEnglishStatuses: /\b(New|Contacted|Qualified|Closed|Spam)\b/.test(document.body.innerText),
    text: document.body.innerText.replace(/\s+/g,' ').match(/.{0,60}(جديد|مؤهل|مزعج|New|Qualified).{0,40}/)?.[0] || null,
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }));
  console.log(JSON.stringify({ lang, ...r }));
  await p.screenshot({ path: `/downloads/roles/status-labels-${lang}-1440.png`, fullPage: true });
  await c.close();
}
await b.close();
