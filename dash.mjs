import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9689;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const reqs=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.responseReceived' && /permissions\/me|admin\/reports/.test(m.params.response.url)) reqs.push(m.params.response.status+' '+m.params.response.url.replace('http://localhost:5080',''));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,200)}; return r.result?.value; };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out = {};
for (const [who, email] of [['admin','admin@enhance.local'],['sales','sara@enhance.local']]) {
  const token = await login(email, 'Enhance2026!');
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  reqs.length=0;
  await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(4500);
  out[who] = {
    refused: await ev(`/has not given your role the figures/i.test(document.body.innerText)`),
    kpiCount: await ev(`document.querySelectorAll('.kpi, .dash__kpi').length`),
    body: await ev(`document.body.innerText.replace(/\\s+/g,' ').slice(0,220)`),
    nav: await ev(`[...document.querySelectorAll('.rail__link')].map(a=>a.textContent.trim())`),
    calls: reqs.slice()
  };
}
console.log(JSON.stringify(out,null,1).slice(0,3500));
ws.close(); chrome.kill();
