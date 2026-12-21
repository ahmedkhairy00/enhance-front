// The unit title's rendering path, answered from the source and then confirmed in the browser. The h1 is a plain
// interpolation ({{ p()!.title }}), so the browser is given text, not markup - and the payloads that CAN fire in an HTML
// sink are the ones worth sending: an image with onerror, an svg with onload, and a body onload. A script tag stays in
// the set as the control that proves the probe works at all.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const call = async (p, { method = 'GET', token, body } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token ? {} : { 'x-tenant': SLUG }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const token = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json.token;

const CASES = [
  ['image onerror', '<img src=x onerror="window.__xss=1">'],
  ['svg onload', '<svg onload="window.__xss=1"></svg>'],
  ['body onload', '<body onload="window.__xss=1">'],
  ['script tag (control)', '<script>window.__xss=1</script>'],
];
const browser = await chromium.launch();
const out = [];
for (const [name, payload] of CASES) {
  const created = await call('/api/admin/properties', { method: 'POST', token, body: {
    title: payload, description: `desc ${payload}`, type: 'villa', status: 'available', isPublished: true,
    price: 1000, currency: 'EGP', bedrooms: 1, bathrooms: 1, areaSqm: 50, city: 'Cairo', district: 'New Cairo' } });
  const unit = created.json;
  if (!unit?.id) { out.push({ name, verdict: `could not create (${created.status})` }); continue; }
  for (const lang of ['en', 'ar']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(([l]) => localStorage.setItem('enhance.lang', l), [lang]);
    const page = await ctx.newPage();
    const dialogs = [];
    page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
    await page.goto(`${FRONT}/s/${SLUG}/properties/${unit.slug}`, { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(1500);
    const state = await page.evaluate(() => ({
      xss: window.__xss ?? null,
      h1: document.querySelector('h1')?.textContent ?? null,
      bodyHtmlHasImg: /<img[^>]*onerror/i.test(document.body.innerHTML),
      imgs: document.querySelectorAll('img[onerror]').length,
      svgs: document.querySelectorAll('svg[onload]').length,
    })).catch(() => ({}));
    await page.screenshot({ path: `runs/title-${name.replace(/[^a-z]+/gi, '-')}-${lang}.png` });
    await ctx.close();
    const exact = state.h1 === payload;
    out.push({ name, lang, exact, xss: state.xss, dialogs: dialogs.length, imgs: state.imgs, svgs: state.svgs,
      verdict: state.xss === null && dialogs.length === 0 && exact ? 'pass: title is text, byte for byte, nothing fired'
        : `FAIL: exact=${exact} xss=${state.xss} dialogs=${dialogs.length}` });
  }
}
await browser.close();
console.log('| payload | lang | h1 equals the stored title | window.__xss | dialogs | verdict |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const r of out) console.log(`| ${r.name} | ${r.lang ?? '-'} | ${r.exact ?? '-'} | ${r.xss ?? '-'} | ${r.dialogs ?? '-'} | ${r.verdict} |`);
process.exit(out.every((r) => String(r.verdict).startsWith('pass')) ? 0 : 1);
