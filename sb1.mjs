import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9725;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1000','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f) => { const s = await send('Page.captureScreenshot',{format:'png'}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
const out = {};
// 1. the reports header no longer carries a stray link
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/reports'}); await sleep(4000);
out.reportsHeaderLinks = await ev(`[...document.querySelectorAll('header.head a, .head a')].map(a=>a.textContent.trim())`);
out.reportsHeading = await ev(`document.querySelector('h1')?.textContent?.trim()`);
await shot('/downloads/reports-header-after.png');
// 2. a workspace's empty "What we offer" sends the visitor home instead of a blank band
await ev(`localStorage.removeItem('enhance.token'); localStorage.setItem('enhance.lang','en'); true`);
await send('Page.navigate',{url:'http://localhost:4200/s/enhance/offering'}); await sleep(4000);
out.offeringSlug = { path: await ev(`location.pathname`), h1: await ev(`document.querySelector('h1')?.textContent?.trim()||null`), len: await ev(`document.body.innerText.replace(/\\s+/g,' ').length`) };
await send('Page.navigate',{url:'http://localhost:4200/offering'}); await sleep(3500);
out.offeringRoot = { path: await ev(`location.pathname`), h1: await ev(`document.querySelector('h1')?.textContent?.trim()||null`), len: await ev(`document.body.innerText.replace(/\\s+/g,' ').length`) };
console.log(JSON.stringify(out,null,1).slice(0,1500));
ws.close(); chrome.kill();
