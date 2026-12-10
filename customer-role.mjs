import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const routes = ['/admin/dashboard','/admin/backoffice','/admin/properties','/admin/campaigns','/admin/reports','/admin/contracts','/admin/companies','/admin/strings','/admin/settings','/admin/menu','/admin/hero','/admin/deleted','/admin/account'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
const p = await c.newPage();
const codes = [];
p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) codes.push(r.status() + ' ' + r.url().split('/api/')[1].split('?')[0]); });
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('customer@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(3000);
console.log('after login', await p.evaluate(() => location.pathname));
const out = [];
for (const r of routes) {
  codes.length = 0;
  await p.goto('http://127.0.0.1:4200' + r, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  const landed = await p.evaluate(() => location.pathname);
  out.push(`${r.replace('/admin/','')}:${landed === r ? 'ok' : '→' + landed}${codes.length ? ' [' + [...new Set(codes)].join(',') + ']' : ''}`);
}
console.log(out.join('\n'));
await b.close();
