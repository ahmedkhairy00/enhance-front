import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const PAY = '<img src=x onerror="window.__xss=1">';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const dialogs = [];
p.on('dialog', async d => { dialogs.push(d.message().slice(0,60)); await d.dismiss(); });
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(3000);
console.log('after login', p.url());
for (const path of ['/admin/properties', '/admin/properties/c5499b65-9416-43e5-900e-013639a4505e']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1800);
  const r = await p.evaluate((pay) => ({
    url: location.pathname,
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    imgOnerror: document.querySelectorAll('img[onerror]').length,
    imgSrcX: document.querySelectorAll('img[src="x"]').length,
    scriptInjected: [...document.querySelectorAll('script')].filter(s => (s.textContent||'').includes('__xss')).length,
    payAsText: document.body.innerText.includes(pay),
    payInInputValue: [...document.querySelectorAll('input,textarea')].filter(e => (e.value||'').includes(pay)).length,
    payEscapedInHtml: document.body.innerHTML.includes('&lt;img src=x onerror='),
    rows: document.querySelectorAll('table tbody tr').length,
  }), PAY);
  console.log(path, JSON.stringify(r));
}
console.log('dialogs', JSON.stringify(dialogs));
await b.close();
