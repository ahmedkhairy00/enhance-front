#!/usr/bin/env node
/**
 * Browser-level end-to-end check of the real forms. Runs in Chrome against the running app and API:
 * the public enquiry form (rejects bad input with field errors, then creates a lead from real typing)
 * and the staff login (rejects a wrong password, then signs in).
 * Usage: node scripts/e2e-forms.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 *
 * This exists because HTTP-level tests passed while the forms were not bound at all: nx-field was not
 * a form control, so no keystroke ever reached the model. Only a browser catches that class of bug.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { requireEnv } from './lib/env.mjs';

// Read before anything else runs: a check with no credential should say so, not fail at the login screen.
const adminPassword = requireEnv('ENHANCE_ADMIN_PASSWORD');
const PORT = 9381;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500);} }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errors=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description||'').slice(0,200));
  if (m.id&&pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id);} });
const send=(method,params={})=>{const i=++id; ws.send(JSON.stringify({id:i,method,params})); return new Promise((res,rej)=>pending.set(i,m=>m.error?rej(new Error(JSON.stringify(m.error))):res(m.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const payloads = [];
ws.addEventListener('message', e => { const m = JSON.parse(e.data);
  if (m.method === 'Network.requestWillBeSent' && m.params.request.url.includes('/api/leads') && m.params.request.postData) payloads.push(m.params.request.postData); });
const ev=async x=>(await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const failures = [];
// The enquiry form lives on the brokerage's own site, not on the platform marketing page that now owns the root
// path. This used to load '/' and find nothing, then report five failures that were all the same missing form.
await send('Page.navigate',{url:web + '/contact'}); await sleep(6000);
// invalid first: bad email
console.log('fields found', await ev(`(()=>{const els=[...document.querySelectorAll('form.lead nx-field input, form.lead nx-field textarea')]; const set=(i,v)=>{const el=els[i]; el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('blur',{bubbles:true}));}; set(0,'A'); set(1,'ahmed@'); set(2,'123'); return els.length;})()`));
await ev(`(()=>{const b=document.querySelector('form.lead button'); b.click(); return 1;})()`);
await sleep(1200);
const shownErrors = await ev(`[...document.querySelectorAll('form.lead .field__error')].map(e=>e.textContent.trim()).join(' | ')`);
console.log('errors shown', shownErrors);
if (!shownErrors || shownErrors.split('|').length < 3) failures.push('invalid input did not produce three field errors');
// now valid
console.log('fill valid', await ev(`(()=>{const els=[...document.querySelectorAll('form.lead nx-field input, form.lead nx-field textarea')]; const set=(i,v)=>{const el=els[i]; el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('blur',{bubbles:true}));}; set(0,'Nour Adel'); set(1,'nour.adel@example.com'); set(2,'+20 100 555 7788'); set(3,'Looking for a duplex in New Cairo, budget around 12 million'); return 'ok';})()`));
await ev(`(()=>{(document.querySelector('form.lead button[type=submit]') || document.querySelector('form.lead button')).click(); return 1;})()`);
await sleep(3000);
console.log('status text', await ev(`(document.querySelector('form.lead')?.innerText||'').replace(/\\s*\\n\\s*/g,' | ').slice(0,300)`));
if (errors.length) failures.push('page exceptions: ' + errors.slice(0,2).join(' ; '));
// staff login: wrong password must be rejected, right password must sign in
await send('Page.navigate',{url:web + '/admin/login'}); await sleep(4000);
const loginResult = await ev(`(async()=>{
  const els=[...document.querySelectorAll('form nx-field input')];
  const set=(i,v)=>{els[i].value=v; els[i].dispatchEvent(new Event('input',{bubbles:true})); els[i].dispatchEvent(new Event('blur',{bubbles:true}));};
  set(0,'admin@enhance.local'); set(1,'wrong-password-1');
  (document.querySelector('form button[type=submit]') || document.querySelector('form button')).click();
  await new Promise(r=>setTimeout(r,2500));
  const rejected = !!document.querySelector('form .failure, form .field__error');
  set(1,'${adminPassword}');
  (document.querySelector('form button[type=submit]') || document.querySelector('form button')).click();
  await new Promise(r=>setTimeout(r,3000));
  return JSON.stringify({rejected, token: !!localStorage.getItem('enhance.token'), url: location.pathname});
})()`);
const login = JSON.parse(loginResult || '{}');
console.log('login check', login);
if (!login.rejected) failures.push('wrong password was not rejected');
if (!login.token) failures.push('valid credentials did not produce a token');
// What was actually sent matters, not only that the form looked right on screen.
const sent = payloads[payloads.length - 1] ?? '';
if (!sent.includes('Nour Adel')) failures.push('the typed name never reached the request payload');
if (!sent.includes('nour.adel@example.com')) failures.push('the typed email never reached the request payload');
console.log('payload:', sent.slice(0, 240));
console.log(failures.length ? 'FAIL: ' + failures.join(' | ') : 'PASS: enquiry form and login behave end to end');
ws.close(); chrome.kill();
process.exit(failures.length ? 1 : 0);
ws.close(); chrome.kill();
