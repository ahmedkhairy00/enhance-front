import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const users = [['admin@enhance.local','Admin+PlatformOwner'],['omar@enhance.local','Manager'],['sara@enhance.local','Sales'],['mona@enhance.local','Editor']];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, role] of users) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const p = await c.newPage();
  const codes = [];
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) codes.push(r.status() + ' ' + r.url().split('/api/')[1]); });
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2500);
  codes.length = 0;
  await p.goto('http://127.0.0.1:4200/admin/companies', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1800);
  console.log(role.padEnd(20), JSON.stringify({ landed: await p.evaluate(() => location.pathname), four03: codes }));
  await c.close();
}
await b.close();
