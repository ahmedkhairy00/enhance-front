import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const PAY = '<img src=x onerror="window.__xss=1">';
const PAY2 = '<script>window.__xss=2</script>';
const REF = '"><svg onload="window.__xss=9">';
const urls = [
  ['/properties', 'public list'],
  ['/properties?q=' + encodeURIComponent(REF), 'public list, reflected search'],
  ['/properties/xss-probe-villa', 'public detail'],
  ['/s/enhance', 'tenant home (featured card)'],
  ['/s/enhance/properties', 'tenant list'],
  ['/s/enhance/properties/xss-probe-villa', 'tenant detail'],
];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const dialogs = [];
p.on('dialog', async d => { dialogs.push(d.message().slice(0, 80)); await d.dismiss(); });
for (const [path, name] of urls) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  const r = await p.evaluate(([pay, pay2, ref]) => {
    const html = document.body.innerHTML;
    const text = document.body.innerText;
    const injected = {
      imgOnerror: document.querySelectorAll('img[onerror]').length,
      svgOnload: document.querySelectorAll('svg[onload]').length,
      scriptTags: [...document.querySelectorAll('script')].filter(s => (s.textContent || '').includes('__xss')).length,
      imgSrcX: document.querySelectorAll('img[src="x"], img[src="y"]').length,
      bTags: [...document.querySelectorAll('b')].filter(e => e.textContent.trim() === 'Cairo').length,
      iTags: [...document.querySelectorAll('i')].filter(e => e.textContent.trim() === 'x').length,
    };
    return {
      xss: typeof window.__xss === 'undefined' ? 'undefined' : String(window.__xss),
      injected,
      rawTitleAsText: text.includes(pay),
      rawScriptAsText: text.includes(pay2),
      escapedInHtml: html.includes('&lt;img src=x onerror=') || html.includes('&lt;script&gt;'),
      refAsText: text.includes(ref),
      refEscaped: html.includes('&quot;&gt;&lt;svg') || html.includes('&lt;svg onload='),
    };
  }, [PAY, PAY2, REF]);
  console.log(name.padEnd(30), JSON.stringify(r));
}
console.log('dialogs', JSON.stringify(dialogs));
await b.close();
