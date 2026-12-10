#!/usr/bin/env node
/**
 * Per-role access check, and the frames the client document is built from.
 *
 * For each role the product ships (Admin, Manager, Sales, Editor) it signs in, walks every entry the sidebar offers,
 * and holds the screen behind each entry to what the API says about it:
 *
 *   - no request on the screen may come back 403: a sidebar entry the API refuses is a defect, not a hidden button;
 *   - the screen behind the entry has to render something, not an empty shell;
 *   - no horizontal scroll at 1440 or at 390, measured as document scrollWidth against clientWidth;
 *   - a screen the API refuses must not open when its address is typed, and one it allows must open.
 *
 * Every frame carries the account, the role and the route answer, so the picture says what it proves.
 *
 * Usage: node scripts/check-role-screens.mjs [webUrl] [apiUrl]
 * Screenshots: artifacts/role-screens/<role>/<nn>-<entry>-<width>.png, plus summary.md and summary.json there.
 * Exits non-zero when anything above fails.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireEnv } from './lib/env.mjs';

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const password = requireEnv('ENHANCE_ADMIN_PASSWORD');
const tenant = process.env.ENHANCE_TENANT ?? 'enhance';
const outRoot = process.env.CHECK_OUT_DIR ?? 'artifacts/role-screens';
const PORT = 9393;

const roles = [
  { name: 'Admin', email: process.env.ENHANCE_ADMIN_EMAIL ?? 'admin@enhance.local' },
  { name: 'Manager', email: process.env.ENHANCE_MANAGER_EMAIL ?? 'omar@enhance.local' },
  { name: 'Sales', email: process.env.ENHANCE_SALES_EMAIL ?? 'sara@enhance.local' },
  { name: 'Editor', email: process.env.ENHANCE_EDITOR_EMAIL ?? 'mona@enhance.local' }
];

/** The screens that carry a guard of their own, and the route each one asks the API about. */
const guarded = [
  { path: '/admin/properties', route: '/api/admin/properties' },
  { path: '/admin/campaigns', route: '/api/admin/campaigns' },
  { path: '/admin/reports', route: '/api/admin/reports/schedule' },
  { path: '/admin/deleted', route: '/api/admin/deleted' },
  { path: '/admin/companies', route: '/api/admin/tenants' }
];

const failures = [];
const check = (role, name, ok, detail = '') => {
  if (!ok) failures.push(`${role} / ${name}${detail ? ': ' + detail : ''}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${role.padEnd(8)} ${name}${detail ? ' - ' + detail : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

mkdirSync(outRoot, { recursive: true });

// ---------- the API's own answer, per role ----------
const answerFor = async role => {
  const login = await (await fetch(`${api}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant': tenant },
    body: JSON.stringify({ email: role.email, password })
  })).json();
  if (!login.token) { console.error(`${role.name}: sign-in failed for ${role.email}`); process.exit(1); }
  const headers = { 'Content-Type': 'application/json', 'X-Tenant': tenant, Authorization: `Bearer ${login.token}` };
  const me = await (await fetch(`${api}/api/permissions/me`, { headers })).json();
  const allows = path => (me.routes ?? []).some(r => r.method === 'GET' && r.path === path && r.allowed === true);
  return { token: login.token, user: login.user, me, allows };
};

// ---------- one browser for the whole run ----------
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=1440,1200', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
let forbidden = [];
let pageErrors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Network.responseReceived' && m.params.response.status === 403) {
    forbidden.push(m.params.response.url.replace(web, '').replace(api, ''));
  }
  if (m.method === 'Runtime.exceptionThrown') {
    pageErrors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 200));
  }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => {
  const i = ++id;
  ws.send(JSON.stringify({ id: i, method, params }));
  return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
};
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');

const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const waitFor = async (expression, timeout = 12000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await ev(expression)) return true;
    await sleep(200);
  }
  return false;
};
const viewport = (width, height, mobile) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const shot = async (file, label) => {
  // The strip is ours, not the product's: it says who is signed in and what the API answered, so a frame can be read
  // without the terminal that produced it.
  await ev(`(()=>{
    document.getElementById('evidence')?.remove();
    const strip = document.createElement('div');
    strip.id = 'evidence';
    strip.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147483647;background:#b00020;color:#fff;font:12px/1.7 ui-monospace,monospace;padding:3px 10px;direction:ltr;text-align:left';
    strip.textContent = ${JSON.stringify(label)};
    document.body.appendChild(strip);
    return true;
  })()`);
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  await ev(`document.getElementById('evidence')?.remove(); true`);
  return file;
};

const overflow = () => ev(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
/**
 * A page that loads with a 200 and then shows a failure panel is not a pass: the 403 assertion above only sees the
 * navigation, not the fetch the screen makes for itself. So the panel is read too, by role and by the words the
 * product uses when a read fails.
 */
const FAILURE = /could not be read|could not be loaded|not given your role|Something went wrong|failed to load|تعذر|لم يتم تحميل/i;
const content = () => ev(`(()=>{
  const main = document.querySelector('#admin-content');
  if (!main) return { text: '', sections: [], actions: [], alerts: [] };
  const text = main.innerText.replace(/\\s+/g, ' ').trim();
  const alerts = [...main.querySelectorAll('[role="alert"], .panel--error, .error-panel, nx-error')]
    .map(e => e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 90)).filter(Boolean);
  return {
    text,
    alerts,
    sections: [...main.querySelectorAll('section[id]')].map(s => s.id).filter(id => id && id !== 'null'),
    actions: [...main.querySelectorAll('button, a.rail__link, a.button')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 12)
  };
})()`);

// ---------- walk every role ----------
const summary = [];

for (const role of roles) {
  const session = await answerFor(role);
  const dir = join(outRoot, slug(role.name));
  mkdirSync(dir, { recursive: true });
  console.log(`\n== ${role.name} (${role.email}) — ${session.me.role}`);

  await send('Page.navigate', { url: `${web}/` });
  await sleep(1200);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(session.token)});
            localStorage.setItem('enhance.tenant', ${JSON.stringify(tenant)});
            localStorage.setItem('enhance.lang', 'en');
            localStorage.setItem('enhance.theme', 'dark'); true`);

  await viewport(1440, 1000, false);
  await send('Page.navigate', { url: `${web}/admin/dashboard` });
  await waitFor(`document.querySelectorAll('#admin-nav a.rail__link').length > 0`);
  await sleep(1200);

  const entries = await ev(`[...document.querySelectorAll('#admin-nav a.rail__link')]
    .map(a => ({ label: a.textContent.trim(), href: a.getAttribute('href') }))
    .filter(e => e.label && !/password|كلمة/i.test(e.label))`);
  check(role.name, 'the sidebar renders', (entries?.length ?? 0) > 0, `${entries?.length ?? 0} entries`);

  const seen = [];
  let index = 0;
  for (const entry of entries) {
    index += 1;
    forbidden = [];
    pageErrors = [];
    await send('Page.navigate', { url: web + entry.href });
    await waitFor(`(document.querySelector('#admin-content')?.innerText ?? '').trim().length > 0`);
    await sleep(1400);
    const state = await content();
    const wide = await overflow();
    const label = `EVIDENCE · ${role.name} · ${role.email} · ${entry.href} · ${(state.text || '').slice(0, 0)}`;
    const frame = `${String(index).padStart(2, '0')}-${slug(entry.label)}`;

    const answer = guarded.find(g => g.path === entry.href);
    const verdict = answer
      ? `route ${answer.route}: ${session.allows(answer.route) ? 'allowed' : 'refused'}`
      : `sections: ${state.sections.length ? state.sections.join(', ') : 'none'}`;
    const strip = `EVIDENCE · ${role.name} · ${role.email} · ${entry.href} · ${verdict} · 403s: ${forbidden.length}`;
    await shot(join(dir, `${frame}-1440.png`), strip);

    await viewport(390, 844, true);
    await sleep(900);
    const narrow = await overflow();
    await shot(join(dir, `${frame}-390.png`), strip);
    await viewport(1440, 1000, false);

    check(role.name, `${entry.label} answers without a 403`, forbidden.length === 0, forbidden.slice(0, 2).join(' '));
    check(role.name, `${entry.label} renders something`, (state.text?.length ?? 0) > 40, `${state.text?.length ?? 0} chars`);
    const failure = (state.alerts ?? []).length ? state.alerts.join(' | ') : FAILURE.test(state.text ?? '') ? (state.text ?? '').match(FAILURE)?.[0] : '';
    check(role.name, `${entry.label} shows no failure panel`, !failure, failure);
    check(role.name, `${entry.label} has no horizontal scroll`, wide === 0 && narrow === 0, `1440:${wide} 390:${narrow}`);

    seen.push({ label: entry.label, href: entry.href, sections: state.sections, actions: state.actions, text: (state.text || '').slice(0, 400) });
  }

  // ---------- the screens that carry their own guard ----------
  for (const screen of guarded) {
    forbidden = [];
    await send('Page.navigate', { url: web + screen.path });
    await sleep(2600);
    const landed = await ev(`location.pathname`);
    const allowed = session.allows(screen.route);
    check(role.name, `${screen.path} ${allowed ? 'opens' : 'is refused'}`,
      allowed ? landed === screen.path : landed === '/admin/dashboard',
      `landed on ${landed}, route ${screen.route} ${allowed ? 'allowed' : 'refused'}`);
    check(role.name, `${screen.path} makes no refused call`, forbidden.length === 0, forbidden.slice(0, 2).join(' '));
  }

  summary.push({
    role: role.name,
    email: role.email,
    apiRole: session.me.role,
    entries: seen,
    components: Object.fromEntries((session.me.components ?? []).map(c => [c.key, c.visible])),
    routes: (session.me.routes ?? []).filter(r => r.method === 'GET').map(r => ({ path: r.path, allowed: r.allowed, policy: r.policy ?? null, component: r.component ?? null }))
  });
}

await viewport(1440, 1000, false);
ws.close();
chrome.kill();

// ---------- the document's source of truth ----------
writeFileSync(join(outRoot, 'summary.json'), JSON.stringify(summary, null, 2));

const lines = ['# What each role can see', ''];
for (const role of summary) {
  lines.push(`## ${role.role} (${role.email})`, '', '| entry | address | what renders |', '| --- | --- | --- |');
  for (const entry of role.entries) {
    const fragment = entry.href.includes('#') ? entry.href.split('#')[1] : null;
    const what = fragment
      ? entry.sections.includes(fragment)
        ? `the ${entry.label.toLowerCase()} block of the back office`
        : `the back office, without the ${entry.label.toLowerCase()} block`
      : entry.sections.length ? entry.sections.map(s => `#${s}`).join(', ') : 'the screen itself';
    lines.push(`| ${entry.label} | \`${entry.href}\` | ${what} |`);
  }
  const refused = role.routes.filter(r => !r.allowed).map(r => `\`${r.path}\``);
  lines.push('', `Refused by the API: ${refused.join(', ') || 'nothing'}`, '');
}
writeFileSync(join(outRoot, 'summary.md'), lines.join('\n'));

console.log(`\n${failures.length === 0 ? 'all clear' : failures.length + ' problems'}`);
for (const failure of failures) console.log(`  - ${failure}`);
console.log(`frames in ${outRoot}`);
process.exit(failures.length === 0 ? 0 : 1);
