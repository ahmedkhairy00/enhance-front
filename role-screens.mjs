import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const plan = [
  ['admin@enhance.local','platform-owner',['/admin/platform','/admin/backoffice','/admin/companies']],
  ['omar@enhance.local','manager',['/admin/backoffice','/admin/campaigns','/admin/reports']],
  ['sara@enhance.local','sales',['/admin/backoffice','/admin/properties']],
  ['mona@enhance.local','editor',['/admin/strings','/admin/hero','/admin/settings']],
];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, name, screens] of plan) {
  for (const [lang, w] of [['en',1440],['ar',390]]) {
    const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
    await p.locator('input[type=email]').fill(email);
    await p.locator('input[type=password]').fill('TestHero2026!');
    await p.locator('button[type=submit]').click();
    await p.waitForTimeout(2500);
    for (const s of screens) {
      await p.goto('http://127.0.0.1:4200' + s, { waitUntil: 'networkidle' });
      await p.waitForTimeout(2200);
      const slug = s.replace('/admin/','').replace(/\//g,'-');
      const info = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, dir: document.documentElement.dir }));
      await p.screenshot({ path: `/downloads/roles/${name}--${slug}--${lang}--${w}.png`, fullPage: true });
      console.log(name, slug, lang, w, JSON.stringify(info), info.sw > info.cw ? 'OVERFLOW' : 'ok');
    }
    await c.close();
  }
}
await b.close();
