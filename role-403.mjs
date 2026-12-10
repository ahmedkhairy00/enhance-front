import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const users = [['omar@enhance.local','Manager'],['sara@enhance.local','Sales'],['mona@enhance.local','Editor']];
const routes = ['/admin/dashboard','/admin/backoffice','/admin/properties','/admin/campaigns','/admin/reports','/admin/contracts','/admin/companies','/admin/strings','/admin/settings','/admin/menu','/admin/hero','/admin/deleted','/admin/account','/admin/contract-template'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, role] of users) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const p = await c.newPage();
  let codes = [];
  p.on('response', r => { if (r.url().includes('/api/')) { const s = r.status(); if (s >= 400) codes.push(s + ' ' + r.url().split('/api/')[1].split('?')[0]); } });
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2500);
  const bad = [];
  for (const r of routes) {
    codes = [];
    await p.goto('http://127.0.0.1:4200' + r, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (codes.length) bad.push(r.replace('/admin/','') + ' → ' + [...new Set(codes)].join(','));
  }
  console.log(role.padEnd(9), JSON.stringify(bad));
  await c.close();
}
await b.close();
