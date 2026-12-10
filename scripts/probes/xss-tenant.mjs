import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const dialogs = [];
p.on('dialog', async d => { dialogs.push(d.message().slice(0,40)); await d.dismiss(); });
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
for (const path of ['/admin/platform', '/admin/companies']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  console.log(path.padEnd(20), JSON.stringify(await p.evaluate(() => ({
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    imgOnerror: document.querySelectorAll('img[onerror]').length,
    injected: [...document.querySelectorAll('script')].filter(s => (s.textContent||'').includes('__xss')).length,
    nameAsText: document.body.innerText.includes('Realty'),
    escaped: document.body.innerHTML.includes('&lt;img src=x onerror='),
    tail: document.body.innerText.replace(/\s+/g,' ').slice(0, 150),
  }))));
}
console.log('dialogs', JSON.stringify(dialogs));
await b.close();
