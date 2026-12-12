import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9543;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errs=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.consoleAPICalled' && m.params.type!=='log') errs.push(m.params.type+': '+m.params.args.map(a=>a.value||a.description).join(' ').slice(0,300));
  if (m.method==='Runtime.exceptionThrown') errs.push('EXC '+JSON.stringify(m.params.exceptionDetails).slice(0,400));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const out = {};
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
for (const lang of ['ar','en']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(5000);
  out[lang] = {
    sections: await ev(`[...document.querySelectorAll('section[id], section.panel')].map(s=>s.id||s.className).slice(0,40)`),
    h2: await ev(`[...document.querySelectorAll('h2')].map(h=>h.textContent.trim()).slice(0,30)`),
    bodyLen: await ev(`document.body.innerText.length`),
    hasPeople: await ev(`!!document.getElementById('people')`),
    forms: await ev(`document.querySelectorAll('.add-person').length`),
    errs: errs.slice(-4)
  };
  errs.length = 0;
}
console.log(JSON.stringify(out,null,1).slice(0,3000));
ws.close(); chrome.kill();
