import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
for (const path of ['/admin/properties/c5499b65-9416-43e5-900e-013639a4505e', '/admin/backoffice']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  console.log(path.slice(0,32).padEnd(34), JSON.stringify(await p.evaluate(() => ({
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    imgOnerror: document.querySelectorAll('img[onerror]').length,
    filenameShown: document.body.innerText.includes('.png') || document.body.innerText.includes('original.webp'),
    escaped: document.body.innerHTML.includes('&lt;img src=x onerror='),
    text: document.body.innerText.replace(/\s+/g,' ').match(/.{0,40}(png|webp).{0,20}/)?.[0] || null,
  }))));
}
await b.close();
