import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
const info = await p.evaluate(() => [...document.querySelectorAll('main button')].filter(b => /[‹›]/.test(b.textContent)).map(b => ({
  label: b.textContent.trim(),
  disabled: b.disabled,
  ariaDisabled: b.getAttribute('aria-disabled'),
  cls: b.className,
  parentOverflow: (() => { const s = b.closest('[class*=rail], [class*=carousel], [class*=scroll]'); return s ? { scrollWidth: s.scrollWidth, clientWidth: s.clientWidth, scrollLeft: s.scrollLeft } : null; })(),
})));
console.log(JSON.stringify(info, null, 1));
// click the right arrow and see if anything scrolls
const before = await p.evaluate(() => [...document.querySelectorAll('[class*=rail], [class*=carousel]')].map(s => s.scrollLeft));
await p.evaluate(() => [...document.querySelectorAll('main button')].find(b => b.textContent.includes('›'))?.click());
await p.waitForTimeout(900);
const after = await p.evaluate(() => [...document.querySelectorAll('[class*=rail], [class*=carousel]')].map(s => s.scrollLeft));
console.log('scrollLeft before', JSON.stringify(before), 'after', JSON.stringify(after));
await b.close();
