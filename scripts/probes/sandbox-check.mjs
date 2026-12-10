import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
// Does the app's own preview frame run scripts? Put hostile markup into it the way the preview does.
const res = await p.evaluate(async () => {
  const host = document.createElement('iframe');
  host.setAttribute('sandbox', '');
  host.setAttribute('srcdoc', '<img src=x onerror="parent.__xss=1"><script>parent.__xss=2<\/script>ok');
  document.body.appendChild(host);
  await new Promise(r => setTimeout(r, 900));
  const inside = host.contentDocument?.body?.innerText ?? 'blocked';
  host.remove();
  return { parentXss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss), inside };
});
console.log(JSON.stringify(res));
// and what the campaigns screen itself declares
await p.goto('http://127.0.0.1:4200/admin/campaigns', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('iframe')].map(f => ({ sandbox: f.getAttribute('sandbox'), srcdocLen: (f.getAttribute('srcdoc') || '').length })))));
await b.close();
