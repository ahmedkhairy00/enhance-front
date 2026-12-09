import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [lang, w] of [['en', 1440], ['ar', 1440], ['en', 390], ['ar', 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/s/enhance', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1600);
  console.log(lang, w, JSON.stringify(await p.evaluate(() => ({
    trial: /free trial|تجربة مجانية/i.test(document.body.textContent || ''),
    heroButtons: [...document.querySelectorAll('.hero__actions a')].map(a => a.textContent.trim()),
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
  }))));
  if (w === 1440) await p.screenshot({ path: `/downloads/root/tpl-${lang}-1440.png`, fullPage: false });
  await c.close();
}
// the campaigns test field follows the session, not a hardcoded address
const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p2 = await c2.newPage();
await p2.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p2.locator('input[type=email]').fill('omar@enhance.local');
await p2.locator('input[type=password]').fill('TestHero2026!');
await p2.locator('button[type=submit]').click();
await p2.waitForTimeout(2200);
await p2.goto('http://127.0.0.1:4200/admin/campaigns', { waitUntil: 'networkidle' });
await p2.waitForTimeout(1800);
console.log('test address as Omar:', JSON.stringify(await p2.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value).filter(v => v.includes('@')))));
await b.close();
