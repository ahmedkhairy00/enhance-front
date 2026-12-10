import { chromium } from 'playwright-core';
const BASE = 'https://enhance-front.vercel.app';
const stamp = Date.now().toString().slice(-6);
const company = `Throwaway Hero ${stamp}`;
const email = `throwaway.hero.${stamp}@mailinator.com`;
const password = 'Throwaway!2026x';
const log = (...a) => console.log(...a);

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--disable-gpu'] });
const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await c.newPage();
p.on('response', r => { const u = r.url(); if (u.includes('/api/') && (u.includes('signup')||u.includes('hero')||u.includes('content/site'))) log('  net', r.status(), u.replace('https://enahnce.runasp.net','')); });

log('signup as', company, email);
await p.goto(`${BASE}/signup`, { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
const fields = await p.$$('input');
log('inputs', fields.length, await p.evaluate(()=>[...document.querySelectorAll('input')].map(i=>i.getAttribute('formcontrolname')||i.type)));
const ins = p.locator('input');
await ins.nth(0).fill(company);
await ins.nth(1).fill('Throwaway Owner');
await ins.nth(2).fill(email);
await ins.nth(3).fill(password);
await p.click('button[type="submit"]');
await p.waitForTimeout(4000);
log('after signup url', p.url());
log('token?', await p.evaluate(()=>!!localStorage.getItem('enhance.token')), 'tenant', await p.evaluate(()=>localStorage.getItem('enhance.tenant')));
await p.screenshot({ path: '/downloads/landing/e2e-1-signup.png' });

// slug: read from the tenant storage or derive
let slug = await p.evaluate(()=>localStorage.getItem('enhance.tenant'));
if (!slug) {
  slug = company.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
log('slug', slug);

// sign in if needed
if (!(await p.evaluate(()=>!!localStorage.getItem('enhance.token')))) {
  await p.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
  await p.locator('input').nth(0).fill(email);
  await p.locator('input').nth(1).fill(password);
  await p.click('button[type="submit"]');
  await p.waitForTimeout(3500);
  log('after login url', p.url());
}

// BEFORE: the public site
async function sections() {
  await p.goto(`${BASE}/s/${slug}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  return p.evaluate(()=>({
    ids: [...document.querySelectorAll('section[id]')].map(s=>s.id),
    h2s: [...document.querySelectorAll('h1,h2')].map(h=>h.textContent.trim().replace(/\s+/g,' ').slice(0,40))
  }));
}
const before = await sections();
log('BEFORE', JSON.stringify(before));
await p.screenshot({ path: '/downloads/landing/e2e-2-before.png', fullPage: false });

// save a hero slide
await p.goto(`${BASE}/admin/hero`, { waitUntil: 'networkidle' });
await p.waitForTimeout(2000);
log('hero screen url', p.url());
const headline = await p.$('input[formcontrolname="headline"], textarea[formcontrolname="headline"]');
if (!headline) { log('NO HEADLINE FIELD'); }
else { await headline.fill('A hero saved by the test'); }
await p.screenshot({ path: '/downloads/landing/e2e-3-hero-form.png', fullPage: false });
const saveBtn = await p.$('button[type="submit"]');
log('save button', !!saveBtn);
if (saveBtn) { await saveBtn.click(); await p.waitForTimeout(3500); }
log('hero page after save', await p.evaluate(()=>document.body.innerText.slice(0,200).replace(/\s+/g,' ')));
await p.screenshot({ path: '/downloads/landing/e2e-4-after-save.png' });

const after = await sections();
log('AFTER', JSON.stringify(after));
await p.screenshot({ path: '/downloads/landing/e2e-5-after.png' });

// what the API says the workspace's page holds now
const api = await p.evaluate(async (slug) => {
  const r = await fetch(`https://enahnce.runasp.net/api/content/site?lang=en`, { headers: { 'X-Tenant': slug } });
  const j = await r.json();
  return (j.pages||[]).map(pg=>({key:pg.key, blocks:(pg.blocks||[]).map(b=>b.kind+':'+b.key)}));
}, slug);
log('API pages', JSON.stringify(api));
await b.close();
