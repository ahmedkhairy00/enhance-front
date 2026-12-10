import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const PAY = '<img src=x onerror=window.__xss=31> flat in Maadi';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const dialogs = [];
p.on('dialog', async d => { dialogs.push(d.message().slice(0,40)); await d.dismiss(); });
await p.goto('http://127.0.0.1:4200/assistant', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
console.log('inputs', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('input,textarea,button')].map(e => e.tagName.toLowerCase() + ':' + (e.getAttribute('type')||'') + ':' + (e.textContent||e.placeholder||'').trim().slice(0,20)).slice(0, 8))));
const field = p.locator('textarea, input[type=text], input:not([type])').first();
await field.fill(PAY);
await p.locator('button', { hasText: 'Continue' }).first().click();
await p.waitForTimeout(3000);
console.log(JSON.stringify(await p.evaluate((pay) => ({
  xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
  imgOnerror: document.querySelectorAll('img[onerror]').length,
  injected: [...document.querySelectorAll('script')].filter(s => (s.textContent||'').includes('__xss')).length,
  payAsText: document.body.innerText.includes(pay),
  escaped: document.body.innerHTML.includes('&lt;img src=x onerror='),
  turns: document.querySelectorAll('[class*=message], [class*=turn], [class*=bubble]').length,
  tail: document.body.innerText.replace(/\s+/g,' ').slice(-160),
}), PAY)));
console.log('dialogs', JSON.stringify(dialogs));
await b.close();
