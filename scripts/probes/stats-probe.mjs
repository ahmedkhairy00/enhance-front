import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.stats__value, .counts-band__value')].map(el => ({
  v: el.textContent.trim(),
  cls: el.className,
  section: el.closest('section')?.id || el.closest('section')?.className,
  label: el.nextElementSibling?.textContent?.trim(),
}))), null, 1));
await b.close();
