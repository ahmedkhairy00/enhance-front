import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9503;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errs=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text||'').slice(0,600));
  if (m.method==='Runtime.consoleAPICalled' && m.params.type==='error') errs.push('CONSOLE: ' + m.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,300));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => (await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})}); if (r.ok) { token=(await r.json()).token; break; } }
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
errs.length = 0;
await send('Page.navigate',{url:'http://localhost:4200/admin/platform/page'}); await sleep(4000);
console.log(JSON.stringify({errorsOnCleanLoad: errs.slice(0,3), count: errs.length}, null, 1));
ws.close(); chrome.kill();
