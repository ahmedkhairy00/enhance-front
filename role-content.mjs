import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const cases = [['sara@enhance.local','Sales','/admin/properties'],['sara@enhance.local','Sales','/admin/companies'],['mona@enhance.local','Editor','/admin/companies'],['omar@enhance.local','Manager','/admin/companies']];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, role, path] of cases) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const p = await c.newPage();
  const codes = [];
  p.on('response', r => { if (r.url().includes('/api/')) codes.push(r.status() + ' ' + r.url().split('/api/')[1].split('?')[0]); });
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2500);
  codes.length = 0;
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2000);
  console.log(role, path, JSON.stringify(await p.evaluate(() => ({
    rows: document.querySelectorAll('tbody tr').length,
    buttons: [...document.querySelectorAll('button, a')].map(e => e.textContent.trim()).filter(Boolean).slice(0, 10),
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 140),
  }))), 'api', JSON.stringify(codes.filter(c => c.startsWith('4'))));
  await c.close();
}
await b.close();
