#!/usr/bin/env node
/**
 * The sign-up round trip, end to end: a workspace is created through the real form, its first sign-in works with
 * the same credentials, the new admin sees only its own workspace, and the workspace is removed again before exit.
 *
 * Why it exists: this is the path every customer takes, and nothing else in the suite touches it. A password that
 * does not survive sign-up locks a new customer out of the workspace they just made, and the page's own fallback
 * ("Your workspace is ready. Sign in with the email and the password you chose") makes that look like their
 * typing mistake rather than ours.
 *
 * Local only, on purpose. Every run creates a workspace, and the product's own removal is a soft delete: the row
 * stays, switched off and recoverable, and its slug stays reserved. On a local database that is nothing. On a
 * real host it is debris, so this refuses to run against anything that is not localhost unless
 * CHECK_SIGNUP_OPERATOR names the person running it by hand. It is never a schedule.
 *
 * Usage: npm run check:signup
 *        WEB_URL=... API_URL=... npm run check:signup
 *        CHECK_SIGNUP_OPERATOR="Ahmed" WEB_URL=https://... API_URL=https://... npm run check:signup
 *
 * Exits non-zero when a check fails, and always removes the workspace it made, including when a check fails.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { requireEnv } from './lib/env.mjs';

const web = process.argv[2] ?? process.env.WEB_URL ?? 'http://localhost:4200';
const api = process.argv[3] ?? process.env.API_URL ?? 'http://localhost:5080';

/** A workspace is a real thing to create, so this only does it on a machine whose database is disposable. */
const isLocal = url => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(url);
if (!isLocal(web) || !isLocal(api)) {
  const operator = (process.env.CHECK_SIGNUP_OPERATOR ?? '').trim();
  if (!operator) {
    console.error('check:signup creates a workspace, so it only runs against localhost.');
    console.error(`  web: ${web}`);
    console.error(`  api: ${api}`);
    console.error('If this really is a hand-run against a deployed host, name yourself:');
    console.error('  CHECK_SIGNUP_OPERATOR="your name" npm run check:signup');
    process.exit(1);
  }
  console.log(`check:signup - running against a deployed host, operator: ${operator}`);
}

const PORT = 9388;
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=1440,1400', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || '').slice(0, 200));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.value;

/** Real keystrokes into a field, the way a person fills it: the same path that made a filled form lose a value.
 *  The ids end in -input because nx-field puts the id it is given on the inner control, not the host element. */
const typeInto = async (selector, text) => {
  // The field has to be the focused element before a keystroke can reach it, and on a page that has just
  // rendered it can be replaced under the focus. So: click it, focus it, and prove it is still the active
  // element before typing, a few times before giving up.
  let focused = false;
  for (let i = 0; i < 12 && !focused; i++) {
    focused = await ev(`(()=>{ const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; el.click(); el.focus(); return document.activeElement === el; })()`);
    if (!focused) await sleep(250);
  }
  if (!focused) throw new Error(`could not focus ${selector}`);
  await send('Input.insertText', { text });
  const got = await ev(`document.querySelector(${JSON.stringify(selector)})?.value`);
  if (got !== text) throw new Error(`${selector} holds ${JSON.stringify(got)} after typing`);
};

const failures = [];
const report = { web, api, startedAt: new Date().toISOString() };

// A name and an address that cannot collide with a real one, so a failed run never lands on somebody's workspace.
const stamp = Date.now().toString(36) + randomBytes(2).toString('hex');
const companyName = `Signup Check ${stamp}`;
const email = `signup-check+${stamp}@example.com`;
// Identity wants at least 8 characters with a digit, an upper, a lower and a symbol. Generated per run, used once,
// never printed: it belongs to a workspace this check deletes before it exits.
const password = 'Sc' + randomBytes(9).toString('base64url') + '9!' + randomBytes(3).toString('hex');
report.companyName = companyName;
report.email = email;

let slug = null;
let platformToken = null;

const json = async (path, init = {}) => {
  const res = await fetch(`${api}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

try {
  // 1. Create the workspace the way a customer does: the real form, typed into, submitted.
  await send('Page.navigate', { url: `${web}/signup` });
  let formReady = false;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    formReady = await ev(`(()=>{ const el=document.querySelector('#signup-password-input'); return !!el && document.readyState === 'complete'; })()`);
    if (formReady) break;
  }
  if (!formReady) throw new Error('the sign-up form never rendered');

  await typeInto('#signup-company-input', companyName);
  await typeInto('#signup-name-input', 'Signup Check');
  await typeInto('#signup-email-input', email);
  await typeInto('#signup-password-input', password);
  report.typed = true;

  await ev(`(()=>{ const b=[...document.querySelectorAll('button')].find(x=>/create workspace/i.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);

  // Either the page signs the new admin in itself, or it sends them to the sign-in form with the address filled in.
  let landed = '';
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    landed = await ev('location.pathname + location.search');
    if (landed.includes('/admin/dashboard') || landed.includes('/admin/login')) break;
  }
  report.landed = landed;
  if (!landed.includes('/admin/dashboard') && !landed.includes('/admin/login')) {
    const shown = await ev(`(document.querySelector('.signup__failure, [role=alert]')?.textContent || '').trim()`);
    failures.push(`after Create the page neither opened the workspace nor offered the sign-in form (at ${landed})${shown ? `: ${shown}` : ''}`);
  }

  // 2. The account that was just made signs in with the credentials that were just typed. This is the assertion
  //    the whole check exists for, and it goes to the API rather than the page so a UI quirk cannot mask it.
  const login = await json('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  report.loginStatus = login.status;
  if (login.status !== 200 || !login.body?.token) {
    failures.push(`the new workspace's admin could not sign in (${login.status})`);
  } else {
    slug = login.body?.user?.tenant?.slug ?? null;
    report.slug = slug;
    if (!slug) failures.push('the sign-in answer named no workspace');
  }

  // 3. That admin sees one workspace and no platform console: a tenant account, not the operator's.
  if (slug && login.body?.token) {
    await send('Page.navigate', { url: `${web}/` });
    await sleep(1500);
    await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(login.body.token)}); localStorage.setItem('enhance.tenant', ${JSON.stringify(slug)}); true`);
    await send('Page.navigate', { url: `${web}/admin/dashboard` });
    for (let i = 0; i < 30; i++) {
      await sleep(500);
      if (await ev(`!!document.querySelector('nav')`)) break;
    }
    await sleep(1500);
    const seen = await ev(`(()=>{
      const text = document.body.innerText || '';
      const nav = [...document.querySelectorAll('a')].map(a => (a.textContent || '').trim());
      return {
        header: (document.querySelector('.dash__meta, .dash header, main p')?.textContent || '').trim(),
        hasPlatform: nav.some(t => /^platform console$/i.test(t)) || nav.some(t => /^front page$/i.test(t)),
        showsSlug: text.includes(${JSON.stringify(slug)})
      };
    })()`);
    report.dashboard = seen;
    if (seen?.hasPlatform) failures.push('the new workspace admin was offered the platform console');
    if (seen && !seen.showsSlug) failures.push(`the dashboard never named the workspace ${slug}`);
  }

  if (errors.length) failures.push(`page errors: ${errors.slice(0, 3).join(' | ')}`);
} catch (error) {
  failures.push(`the check stopped: ${error?.message ?? error}`);
} finally {
  // 4. Remove what it made, whatever happened above. The product's delete is a mark on the row, so this is the
  //    same action the platform console offers: the workspace stops resolving and its slug stays reserved.
  try {
    const adminEmail = process.env.ENHANCE_ADMIN_EMAIL?.trim() || 'admin@enhance.local';
    // A local stack seeds in the background, so the seeded admin can arrive after the API answers health.
    let admin = { status: 0, body: null };
    for (let i = 0; i < 12 && !admin.body?.token; i++) {
      admin = await json('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: adminEmail, password: requireEnv('ENHANCE_ADMIN_PASSWORD') }) });
      if (!admin.body?.token) await sleep(1500);
    }
    platformToken = admin.body?.token ?? null;
    if (!platformToken) {
      failures.push(`could not sign in as the platform owner (${adminEmail}, ${admin.status}) to remove the workspace this check made`);
    } else {
      const list = await fetch(`${api}/api/platform/workspaces`, { headers: { Authorization: `Bearer ${platformToken}` } });
      const page = list.ok ? await list.json() : null;
      const rows = page?.items ?? page?.workspaces ?? (Array.isArray(page) ? page : []);
      const mine = rows.find(r => (r.slug ?? '').toLowerCase() === (slug ?? '').toLowerCase())
        ?? rows.find(r => (r.name ?? '') === companyName);
      if (!mine) {
        failures.push(`the workspace this check created (${slug ?? companyName}) was not in the platform list, so it was not removed`);
      } else {
        const removed = await fetch(`${api}/api/platform/workspaces/${mine.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${platformToken}` } });
        report.removed = { status: removed.status, id: mine.id, slug: mine.slug ?? slug };
        if (removed.status !== 204 && removed.status !== 200) failures.push(`removing the workspace returned ${removed.status}`);
        const after = await json('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        report.afterRemoval = after.status;
        if (after.status !== 403) failures.push(`the removed workspace still signs its admin in (${after.status})`);
      }
    }
  } catch (error) {
    failures.push(`cleanup failed: ${error?.message ?? error}`);
  }

  try {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const outDir = process.env.CHECK_OUT_DIR ?? 'artifacts';
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'check-signup.png'), Buffer.from(shot.data, 'base64'));
    report.screenshot = join(outDir, 'check-signup.png');
  } catch { /* a missing screenshot is not a failed check */ }

  report.failures = failures;
  report.finishedAt = new Date().toISOString();
  console.log(JSON.stringify(report, null, 2));
  ws.close();
  chrome.kill();
  console.log(failures.length ? `check:signup FAIL (${failures.length})` : 'check:signup pass');
  process.exit(failures.length ? 1 : 0);
}
