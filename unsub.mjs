import { chromium } from 'playwright';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const b = await chromium.launch({ executablePath: chromeBinary(), headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 900, height: 560 } });
const r = await p.goto('http://localhost:5080/api/public/unsubscribe?token=preview', { waitUntil: 'load' });
console.log('status', r.status());
await p.screenshot({ path: '/tmp/ef/unsub.png' });
await b.close();
