import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9517;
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
const login = async (email, pw) => {
  const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})});
  return r.ok ? (await r.json()).token : null;
};
const out = {};
const go = async (token, lang, path, name) => {
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200' + path}); await sleep(3600);
  const info = await ev(`(()=>({heading:document.querySelector('h1,h2')?.innerText?.slice(0,70)||null, alerts:[...document.querySelectorAll('[role=alert]')].map(a=>a.textContent.trim().slice(0,70)), overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, text:document.body.innerText.replace(/\\s+/g,' ').slice(0,220)}))()`);
  const s = await send('Page.captureScreenshot',{format:'png'});
  writeFileSync('/downloads/demo-' + name + '.png', Buffer.from(s.data,'base64'));
  out[name] = info;
};
const admin = await login('admin@enhance.local','Enhance2026!');
const omar = await login('omar@enhance.local','Enhance2026!');
out.tokens = { admin: !!admin, omar: !!omar };
if (admin) {
  await go(admin, 'en', '/admin/teams', 'teams-en');
  await go(admin, 'ar', '/admin/teams', 'teams-ar');
  await go(admin, 'en', '/admin/contracts', 'contracts-en');
  await go(admin, 'en', '/admin/dashboard', 'dashboard-admin-en');
}
if (omar) {
  await go(omar, 'en', '/admin/dashboard', 'dashboard-manager-en');
  await go(omar, 'ar', '/admin/dashboard', 'dashboard-manager-ar');
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
