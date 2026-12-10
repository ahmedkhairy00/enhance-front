import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const P = '<img src=x onerror=window.__xss=1>';
const P2 = '<script>window.__xss=2</script>';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const probe = async (p, label) => {
  const r = await p.evaluate(([p, p2]) => ({
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    imgOnerror: document.querySelectorAll('img[onerror]').length,
    svgOnload: document.querySelectorAll('svg[onload]').length,
    injectedScript: [...document.querySelectorAll('script')].filter(s => (s.textContent || '').includes('__xss')).length,
    payText: document.body.innerText.includes(p),
    scriptText: document.body.innerText.includes(p2),
    escaped: document.body.innerHTML.includes('&lt;img src=x onerror=') || document.body.innerHTML.includes('&lt;script&gt;'),
    inInput: [...document.querySelectorAll('input,textarea')].filter(e => (e.value || '').includes(p)).length,
  }), [P, P2]);
  console.log(label.padEnd(34), JSON.stringify(r));
};
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
for (const path of ['/s/enhance', '/s/enhance/projects', '/s/enhance/projects/xss-probe-project', '/s/enhance/properties/xss-probe-villa']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await probe(p, path);
}
await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
await p.locator('input[type=email]').fill('admin@enhance.local');
await p.locator('input[type=password]').fill('TestHero2026!');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(3000);
for (const path of ['/admin/projects', '/admin/leads', '/admin/content', '/admin/campaigns']) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2000);
  await probe(p, path);
}
await c.close();
// Arabic public site
const c2 = await b.newContext({ viewport: { width: 390, height: 900 }, locale: 'ar' });
const p2 = await c2.newPage();
await p2.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
for (const path of ['/s/enhance', '/s/enhance/projects/xss-probe-project']) {
  await p2.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p2.waitForTimeout(1800);
  await probe(p2, 'ar390 ' + path);
}
await b.close();
