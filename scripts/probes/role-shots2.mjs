import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const users = [['admin@enhance.local','platform-owner'],['omar@enhance.local','manager'],['sara@enhance.local','sales'],['mona@enhance.local','editor'],['customer@enhance.local','customer']];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const [email, name] of users) {
  for (const [lang, w] of [['en',1440],['ar',1440],['en',390],['ar',390]]) {
    const c = await b.newContext({ viewport: { width: w, height: 1000 }, locale: lang });
    const p = await c.newPage();
    await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
    await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
    await p.locator('input[type=email]').fill(email);
    await p.locator('input[type=password]').fill('TestHero2026!');
    await p.locator('button[type=submit]').click();
    await p.waitForTimeout(2600);
    const info = await p.evaluate(() => ({ url: location.pathname, dir: document.documentElement.dir, h: document.body.innerText.replace(/\s+/g,' ').slice(0, 70), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    await p.screenshot({ path: `/downloads/roles/${name}--dashboard--${lang}--${w}.png`, fullPage: true });
    console.log(JSON.stringify({ name, lang, w, ...info }));
    await c.close();
  }
}
await b.close();
