import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9693;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out = {};
// 1. the counted phrase, English and Arabic
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
  await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/properties'}); await sleep(3500);
  out['found-'+lang] = await ev(`document.querySelector('.results')?.textContent?.trim() || document.body.innerText.replace(/\\s+/g,' ').slice(0,120)`);
}
// 2. the unit editor's "View on the site" link
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.lang','en'); true`);
const list = await (await fetch('http://127.0.0.1:5080/api/admin/properties?pageSize=1',{headers:{Authorization:'Bearer '+admin,'X-Tenant':'enhance'}})).json();
const unit = (list.items||list)[0];
await send('Page.navigate',{url:'http://localhost:4200/admin/properties/'+unit.id}); await sleep(4500);
out.viewLink = await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>/view on the site/i.test(x.textContent)); return a?a.getAttribute('href'):null})()`);
// 3. the empty enquiries table
await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#leads'}); await sleep(4500);
out.leadsEmpty = await ev(`(()=>{const t=document.querySelector('#leads table'); if(!t) return 'no table'; return {rows:t.querySelectorAll('tbody tr').length, text:t.innerText.replace(/\\s+/g,' ').slice(0,200)}})()`);
const r = await ev(`(()=>{const s=document.getElementById('leads'); if(!s) return null; s.scrollIntoView({block:'start'}); const b=s.getBoundingClientRect(); return {x:0,y:Math.max(0,Math.round(b.y-8)),width:1440,height:Math.min(400,Math.round(b.height)+20)}})()`);
await sleep(400);
if (r) await shot('/downloads/copy-leads-empty.png', r);
console.log(JSON.stringify(out,null,1).slice(0,2000));
ws.close(); chrome.kill();
