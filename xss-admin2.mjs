import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const P = '<img src=x onerror=window.__xss=1>';
const P2 = '<script>window.__xss=2</script>';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const dialogs = [];
p.on('dialog', async d => { dialogs.push(d.message().slice(0, 50)); await d.dismiss(); });
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(3000);
for (const path of ['/admin/dashboard', '/admin/backoffice', '/admin/campaigns', '/admin/hero', '/admin/settings']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2200);
  const r = await p.evaluate(([pay, pay2]) => ({
    url: location.pathname,
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    imgOnerror: document.querySelectorAll('img[onerror]').length,
    svgOnload: document.querySelectorAll('svg[onload]').length,
    injected: [...document.querySelectorAll('script')].filter(s => (s.textContent || '').includes('__xss')).length,
    payText: document.body.innerText.includes(pay),
    scriptText: document.body.innerText.includes(pay2),
    escaped: document.body.innerHTML.includes('&lt;img src=x onerror='),
    probeLead: document.body.innerText.includes('probe@example.com'),
    inInput: [...document.querySelectorAll('input,textarea')].filter(e => (e.value || '').includes(pay)).length,
  }), [P, P2]);
  console.log(path.padEnd(22), JSON.stringify(r));
}
console.log('dialogs', JSON.stringify(dialogs));
await b.close();
