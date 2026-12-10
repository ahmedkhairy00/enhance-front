import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const users = [['admin@enhance.local','platformowner-admin'],['omar@enhance.local','manager'],['sara@enhance.local','sales'],['mona@enhance.local','editor']];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, name] of users) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `/downloads/roles/${name}-dashboard-1440.png`, fullPage: true });
  console.log(name, await p.evaluate(() => location.pathname + ' | ' + document.body.innerText.replace(/\s+/g,' ').slice(0, 90)));
  await c.close();
}
await b.close();
