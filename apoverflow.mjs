import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9561;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return null; return r.result?.value; };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
const widths=[320,360,390,430,768,1024,1280,1440,1920];
const out={};
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(500);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#people'}); await sleep(4000);
  for (const w of widths) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await sleep(800);
    out[lang+'-'+w] = await ev(`(()=>{const d=document.documentElement; const f=document.querySelector('.add-person'); return {over:d.scrollWidth-d.clientWidth, formW:f?Math.round(f.getBoundingClientRect().width):null}})()`);
  }
}
console.log(JSON.stringify(out));
ws.close(); chrome.kill();
