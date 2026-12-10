import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
await p.goto('http://127.0.0.1:4200/', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
const snap = () => p.evaluate(() => ({
  imgs: [...document.querySelectorAll('.hero__img')].map(i => (i.getAttribute('src')||'').split('/').pop() + (i.className.includes('is-active') ? '*' : '')),
  arrows: document.querySelectorAll('.hero__arrow').length,
  dots: document.querySelectorAll('[class*=dot]').length,
  counter: (document.querySelector('[class*=counter], [class*=count]')?.textContent || '').trim().slice(0, 20),
  h1: document.querySelector('h1')?.textContent?.trim().slice(0, 50),
}));
const s1 = await snap();
await p.evaluate(() => document.querySelectorAll('.hero__arrow')[1]?.click());
await p.waitForTimeout(1200);
const s2 = await snap();
console.log('before', JSON.stringify(s1));
console.log('after ', JSON.stringify(s2));
// admin hero screen
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(2500);
await p.goto('http://127.0.0.1:4200/admin/platform/hero', { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
console.log('admin hero', JSON.stringify(await p.evaluate(() => ({
  url: location.pathname,
  buttons: [...document.querySelectorAll('button')].map(b => ({ label: b.textContent.trim().slice(0, 30), disabled: b.disabled })).filter(b => b.label),
  note: (document.body.innerText.match(/[^.]*(not yet|until|disabled|backend)[^.]*\./i) || [])[0]?.trim().slice(0, 120) || null,
}))));
await b.close();
