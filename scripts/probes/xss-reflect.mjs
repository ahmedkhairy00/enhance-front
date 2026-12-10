import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const REF = '"><svg onload="window.__xss=9">';
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
for (const path of ['/properties?q=' + encodeURIComponent(REF), '/properties?district=' + encodeURIComponent(REF), '/s/enhance/properties?q=' + encodeURIComponent(REF)]) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  console.log(path.slice(0, 60), JSON.stringify(await p.evaluate((ref) => ({
    xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
    svgOnload: document.querySelectorAll('svg[onload]').length,
    searchInputHasIt: [...document.querySelectorAll('input,select')].some(e => (e.value || '').includes(ref)),
    visibleTextHasIt: document.body.innerText.includes(ref),
    escaped: document.body.innerHTML.includes('&lt;svg onload=') || document.body.innerHTML.includes('&quot;&gt;&lt;svg'),
    emptyState: (document.querySelector('[class*=empty]')?.textContent || '').trim().slice(0, 60),
  }), REF)));
}
await b.close();
