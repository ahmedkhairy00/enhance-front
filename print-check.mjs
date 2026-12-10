import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const ID = '08c48566-356c-412f-84d7-46e0d33e7d64';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
await p.goto(`http://127.0.0.1:4200/admin/contracts/${ID}/print`, { waitUntil: 'networkidle' });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => ({
  url: location.pathname,
  text: document.body.innerText.replace(/\s+/g,' ').slice(0, 220),
  sellerLine: [...document.querySelectorAll('*')].map(e => e.textContent || '').find(t => t.includes('Seller') && t.length < 120)?.slice(0, 100) || null,
}))));
await p.screenshot({ path: '/downloads/roles/contract-print-xss.png', fullPage: true });
await b.close();
