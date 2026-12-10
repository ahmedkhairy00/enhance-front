import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const users = [['admin@enhance.local','Admin+PlatformOwner'],['omar@enhance.local','Manager'],['sara@enhance.local','Sales'],['mona@enhance.local','Editor']];
const routes = ['/admin/dashboard','/admin/backoffice','/admin/properties','/admin/campaigns','/admin/reports','/admin/contracts','/admin/companies','/admin/platform','/admin/strings','/admin/settings','/admin/menu','/admin/hero','/admin/deleted','/admin/account'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, role] of users) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en' });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2500);
  const out = [];
  for (const r of routes) {
    await p.goto('http://127.0.0.1:4200' + r, { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(700);
    const landed = await p.evaluate(() => location.pathname);
    out.push(`${r.replace('/admin/','')}:${landed === r ? 'ok' : '→' + landed}`);
  }
  console.log(role.padEnd(20), out.join(' '));
  await c.close();
}
await b.close();
