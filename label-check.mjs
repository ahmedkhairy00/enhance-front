import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['de', 'fr', 'es', 'ar']) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: lang });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/contract-template', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1700);
  const got = await p.evaluate(() => {
    const note = document.querySelector('.hint')?.textContent?.trim() || '';
    const labels = [...document.querySelectorAll('.token span')].map(s => s.textContent.trim());
    return { note, labels };
  });
  const en = await (await fetch('http://127.0.0.1:4200/assets/i18n/en.json')).json();
  const same = got.labels.filter((l, i) => Object.values(en).includes(l));
  console.log(lang, '| note:', got.note.slice(0, 60));
  console.log('   labels:', got.labels.length, '| identical to an English dictionary value:', JSON.stringify(same));
  await c.close();
}
await b.close();
