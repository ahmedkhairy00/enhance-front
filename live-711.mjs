import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en', 1440], ['ar', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('https://enhance-front.vercel.app/', { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForTimeout(1800);
  console.log('root', lang, w, JSON.stringify(await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40), img: document.querySelector('.evidence__shot img')?.getAttribute('src'), headers: document.querySelectorAll('header').length, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))));
  await c.close();
}
const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p2 = await c2.newPage();
const bad = [];
p2.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
await p2.goto('https://enhance-front.vercel.app/admin/login', { waitUntil: 'networkidle', timeout: 45000 });
await p2.waitForTimeout(1500);
console.log('live /admin/login', JSON.stringify(await p2.evaluate(() => ({ email: !!document.querySelector('input[type=email]'), h: document.querySelector('h1,h2')?.textContent?.trim().slice(0, 30) }))), 'bad:', JSON.stringify(bad.slice(0, 3)));
await b.close();
