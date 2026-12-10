import { chromium } from '@playwright/test';
import { chromeBinary } from './scripts/lib/chrome.mjs';

const API = 'http://127.0.0.1:5080';
const login = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant': 'enhance' }, body: JSON.stringify({ email: 'admin@enhance.local', password: 'TestHero2026!' }) }).then(r => r.json());
const auth = { 'Content-Type': 'application/json', 'X-Tenant': 'enhance', Authorization: `Bearer ${login.token}` };
const leads = await fetch(`${API}/api/admin/leads`, { headers: auth }).then(r => r.json());
const list = Array.isArray(leads) ? leads : (leads.items ?? leads.results ?? []);
console.log('leads', list.length, Object.keys(list[0] ?? {}).slice(0, 8));

const text = {
  'Answer the mortgage question': { ar: 'الرد على سؤال التمويل العقاري', de: 'Die Frage zur Finanzierung beantworten', es: 'Responder a la pregunta sobre la hipoteca', fr: 'Répondre à la question sur le crédit', en: 'Answer the mortgage question' },
  'Confirm the viewing': { ar: 'تأكيد المعاينة', de: 'Die Besichtigung bestätigen', es: 'Confirmar la visita', fr: 'Confirmer la visite', en: 'Confirm the viewing' },
  'Send the floor plans': { ar: 'إرسال المخططات', de: 'Die Grundrisse senden', es: 'Enviar los planos', fr: 'Envoyer les plans', en: 'Send the floor plans' },
  'Call back about the asking price': { ar: 'معاودة الاتصال بشأن السعر المطلوب', de: 'Zum Angebotspreis zurückrufen', es: 'Devolver la llamada sobre el precio', fr: 'Rappeler au sujet du prix', en: 'Call back about the asking price' },
};
const originals = {};
for (const l of list) if (l.nextStep) originals[l.id] = { text: l.nextStep, dueAt: l.nextStepDueAt };

const b = await chromium.launch({ executablePath: chromeBinary(), args: ['--no-sandbox'] });
for (const lang of ['en', 'ar', 'de', 'es', 'fr']) {
  for (const [id, o] of Object.entries(originals)) {
    const t = text[o.text]?.[lang] ?? o.text;
    await fetch(`${API}/api/admin/leads/${id}/next-step`, { method: 'PUT', headers: auth, body: JSON.stringify({ nextStep: t, dueAt: o.dueAt }) });
  }
  const c = await b.newContext({ viewport: { width: 1440, height: 1200 }, locale: lang, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
  await p.goto('http://127.0.0.1:4200/admin/login', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill('admin@enhance.local');
  await p.locator('input[type=password]').fill('TestHero2026!');
  await p.locator('button[type=submit]').click();
  await p.waitForTimeout(2200);
  await p.goto('http://127.0.0.1:4200/admin/backoffice', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2400);
  const idx = await p.evaluate(() => [...document.querySelectorAll('.table-wrap')].findIndex(w => {
    const tr = w.querySelector('tbody tr'); if (!tr) return false;
    const tds = [...tr.querySelectorAll('td')];
    return tds.length === 6 && /\d{1,2}[\/.]\d{1,2}[\/.]\d{2}/.test(tds[5].textContent);
  }));
  const wrap = p.locator('.table-wrap').nth(idx);
  await wrap.scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  const info = await wrap.evaluate(el => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
  const pad = 40;
  await p.screenshot({ path: `/downloads/bo/raw-${lang}.png`, clip: { x: info.x - pad, y: info.y - pad, width: info.w + pad * 2, height: info.h + pad * 2 } });
  const latin = await p.evaluate(i => {
    const w = document.querySelectorAll('.table-wrap')[i];
    return [...w.querySelectorAll('td')].map(td => td.textContent.trim()).filter(s => /[A-Za-z]{4,}\s+[A-Za-z]{3,}/.test(s)).slice(0, 6);
  }, idx);
  console.log(lang, JSON.stringify(info), 'latin sentences:', JSON.stringify(latin));
  await c.close();
}
await b.close();
