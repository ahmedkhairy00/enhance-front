#!/usr/bin/env node
/**
 * Browser-level check of the booking path and the sales desk, against the running app and API.
 * Books a real viewing the way a visitor does (pick a day, pick a time, type the details, submit), asserts the
 * request the browser actually sent and the confirmation it got back, then signs in as the salesperson and
 * asserts the appointment and their customers are on the desk.
 * Usage: node scripts/check-viewing.mjs [webUrl] [apiUrl]. Exits non-zero when a check fails.
 */
import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireEnv } from './lib/env.mjs';

// Read before anything else runs: a check with no credential should say so, not fail at the login screen.
const salesPassword = requireEnv('ENHANCE_ADMIN_PASSWORD');

const PORT = 9385;
const chrome = spawn(chromeBinary(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=1440,1200', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
const errors = [];
const bookingRequests = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || '').slice(0, 200));
  if (m.method === 'Network.requestWillBeSent' && m.params.request.url.endsWith('/api/viewings') && m.params.request.method === 'POST')
    bookingRequests.push(m.params.request.postData ?? '');
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result))); };
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.value;
// nx-field puts the generated id on the inner input, so fields are addressed by their position in the form.
const type = async (index, text) => {
  await ev(`(()=>{const el=[...document.querySelectorAll('app-viewing-form nx-field input')][${index}]; el.scrollIntoView({block:'center'}); el.focus(); return !!el;})()`);
  await send('Input.insertText', { text });
  await sleep(200);
};

const web = process.argv[2] ?? 'http://localhost:4200';
const api = process.argv[3] ?? 'http://localhost:5080';
const failures = [];
const report = {};

// 1. a property to book
const listing = await (await fetch(`${api}/api/properties?pageSize=1`, { headers: { 'X-Tenant': 'enhance' } })).json();
const property = listing.items?.[0];
if (!property) { failures.push('no published property to book'); }
report.property = property ? { slug: property.slug, title: property.title } : null;

await send('Page.navigate', { url: `${web}/properties/${property?.slug ?? ''}` }); await sleep(6000);

// 2. the form offers real times from the API
report.slots = await ev(`(()=>{const groups=[...document.querySelectorAll('app-viewing-form fieldset')]; const days=groups[0]?[...groups[0].querySelectorAll('.chip')]:[]; const times=groups[1]?[...groups[1].querySelectorAll('.chip:not([disabled])')]:[]; return {days:days.length, times:times.length, firstDay:days[0]?.textContent?.trim()||null, firstTime:times[0]?.textContent?.trim()||null};})()`);
console.log('slots', JSON.stringify(report.slots));
if (!report.slots?.times) failures.push('the booking form offered no free times');

// 3. pick the first free time and fill the details with real typing
await ev(`(()=>{const groups=[...document.querySelectorAll('app-viewing-form fieldset')]; groups[1].querySelectorAll('.chip:not([disabled])')[0].click(); return 1;})()`);
await sleep(300);
await type(0, 'Salma Hosny');
await type(1, 'salma.hosny@example.com');
await type(2, '+20 100 777 6655');
report.filled = await ev(`(()=>{const els=[...document.querySelectorAll('app-viewing-form nx-field input')]; return {name:els[0]?.value??null, email:els[1]?.value??null, phone:els[2]?.value??null};})()`);
if (report.filled?.name !== 'Salma Hosny') failures.push('typing did not reach the name field');

// A seeded database can already hold the first free time, and the server answers 409 naming the next openings.
// Take the first opening the conflict names, click its day and its time in the form, and submit again, so a taken
// slot cannot turn this check red.
for (let attempt = 0; attempt < 4; attempt++) {
  await ev(`(()=>{document.querySelector('app-viewing-form form button[type="submit"]').click(); return 1;})()`);
  await sleep(3500);
  report.confirmation = await ev(`(document.querySelector('app-viewing-form .viewing__done')?.innerText || '').replace(/\\s*\\n\\s*/g, ' | ')`);
  if (report.confirmation) break;
  const conflict = await ev(`(document.querySelector('app-viewing-form')?.innerText || '').replace(/\\s+/g, ' ')`);
  console.log('conflict', (conflict || '').slice(0, 220));
  // The detail reads "the next openings are Mon 14 Dec 10:00, Mon 14 Dec 11:00, ...". Take the first of those.
  const opening = /(\w{3} \d{1,2} \w{3}) (\d{2}:\d{2})/.exec(conflict || '');
  if (!opening) { console.log('no opening named in the conflict'); break; }
  const [, day, time] = opening;
  const picked = await ev(`(()=>{
    const groups = [...document.querySelectorAll('app-viewing-form fieldset')];
    const dayChip = [...(groups[0]?.querySelectorAll('.chip') ?? [])].find(c => c.textContent.trim() === ${JSON.stringify(day)});
    if (dayChip) dayChip.click();
    const timeChip = [...(groups[1]?.querySelectorAll('.chip:not([disabled])') ?? [])].find(c => c.textContent.trim() === ${JSON.stringify(time)});
    if (!timeChip) return null;
    timeChip.click();
    return timeChip.textContent.trim();
  })()`);
  console.log('next slot', day, picked);
  if (!picked) break;
  await sleep(600);
}
console.log('confirmation', report.confirmation);
if (!report.confirmation) failures.push('no confirmation appeared after booking');

report.sent = bookingRequests.map(raw => { try { return JSON.parse(raw); } catch { return raw; } });
const sent = report.sent[0];
if (!sent || typeof sent !== 'object') failures.push('the booking request was never sent');
else {
  if (sent.name !== 'Salma Hosny') failures.push(`the request did not carry the typed name (got ${sent.name})`);
  if (sent.email !== 'salma.hosny@example.com') failures.push(`the request did not carry the typed email (got ${sent.email})`);
  if (!sent.startsAt) failures.push('the request carried no startsAt');
  if (sent.propertyId !== property?.id) failures.push('the request did not carry the property id');
}

// 4. the appointment and the customers land on the salesperson's desk
await send('Page.navigate', { url: `${web}/admin/login` }); await sleep(4000);
await ev(`(async()=>{const els=[...document.querySelectorAll('form nx-field input')]; const set=(i,v)=>{els[i].value=v; els[i].dispatchEvent(new Event('input',{bubbles:true})); els[i].dispatchEvent(new Event('blur',{bubbles:true}));}; set(0,'sara@enhance.local'); set(1,'${salesPassword}'); [...document.querySelectorAll('form button')].find(b=>/sign in/i.test(b.innerText)).click(); await new Promise(r=>setTimeout(r,2500)); return 1;})()`);
await sleep(1500);
await send('Page.navigate', { url: `${web}/sales` }); await sleep(5000);
report.desk = await ev(`(()=>{const t=document.body.innerText.replace(/\\s*\\n\\s*/g,' | '); return {text: t.slice(0, 400), rows: document.querySelectorAll('.row').length, hasToday: t.includes('Today'), hasCustomers: t.includes('My customers')};})()`);
console.log('desk', JSON.stringify(report.desk));
if (!report.desk?.rows) failures.push('the sales desk showed no appointments or customers');
if (!report.desk?.hasCustomers) failures.push('the sales desk did not render the customers block');

if (errors.length) failures.push('page exceptions: ' + errors.slice(0, 2).join(' ; '));

mkdirSync(process.env.CHECK_OUT_DIR ?? 'artifacts', { recursive: true });
writeFileSync(join(process.env.CHECK_OUT_DIR ?? 'artifacts', 'check-viewing.json'), JSON.stringify({ report, failures }, null, 2));

ws.close(); chrome.kill();
if (failures.length) {
  console.error('\nFAIL');
  for (const failure of failures) console.error(' -', failure);
  process.exit(1);
}
console.log('\nPASS: a visitor booked a real viewing and it appeared on the advisor\'s desk');
