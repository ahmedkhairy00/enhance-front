import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';
const pages = ['/s/enhance', '/s/enhance/properties', '/s/enhance/projects', '/s/enhance/contact'];
const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en' });
const p = await c.newPage();
const results = [];
for (const path of pages) {
  await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const controls = await p.evaluate(() => {
    const nodes = [...document.querySelectorAll('main button, main a, main [role=button], main select, main input[type=submit]')];
    return nodes.map((n, i) => ({
      i,
      tag: n.tagName.toLowerCase(),
      label: (n.textContent || n.getAttribute('aria-label') || n.getAttribute('name') || '').trim().slice(0, 40),
      disabled: n.disabled === true || n.getAttribute('aria-disabled') === 'true',
      href: n.getAttribute('href') || '',
    })).filter(x => x.label || x.href);
  });
  for (const ctl of controls) {
    if (ctl.disabled) { results.push({ path, label: ctl.label, verdict: 'disabled' }); continue; }
    if (ctl.tag === 'a' && ctl.href && !ctl.href.startsWith('#')) { results.push({ path, label: ctl.label, verdict: 'link ' + ctl.href.slice(0, 40) }); continue; }
    await p.goto('http://127.0.0.1:4200' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(900);
    const before = await p.evaluate(() => ({ url: location.href, len: document.body.innerText.length }));
    const calls = [];
    const onReq = r => { const u = r.url(); if (u.includes('/api/')) calls.push(u.split('/api/')[1].split('?')[0]); };
    p.on('request', onReq);
    let err = null;
    try {
      await p.evaluate(i => {
        const nodes = [...document.querySelectorAll('main button, main a, main [role=button], main select, main input[type=submit]')];
        nodes[i]?.click();
      }, ctl.i);
      await p.waitForTimeout(1200);
    } catch (e) { err = String(e).slice(0, 60); }
    p.off('request', onReq);
    const after = await p.evaluate(() => ({ url: location.href, len: document.body.innerText.length }));
    const moved = after.url !== before.url;
    const changed = Math.abs(after.len - before.len) > 20;
    results.push({ path, label: ctl.label, verdict: err ? 'error ' + err : moved ? 'navigates' : changed ? 'changes page' : calls.length ? 'api ' + calls[0] : 'NOTHING' });
  }
}
const dead = results.filter(r => r.verdict === 'NOTHING' || r.verdict.startsWith('error'));
console.log('controls', results.length, 'dead', dead.length);
for (const d of dead) console.log('DEAD', d.path, '|', d.label, '|', d.verdict);
const summary = {};
for (const r of results) summary[r.verdict.split(' ')[0]] = (summary[r.verdict.split(' ')[0]] || 0) + 1;
console.log('summary', JSON.stringify(summary));
await b.close();
