import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9513;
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
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})}); if (r.ok) { token=(await r.json()).token; break; } }
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(900);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);

const shots = [
  ['admin-dashboard', '/admin/dashboard'],
  ['admin-properties', '/admin/properties'],
  ['admin-enquiries', '/admin/backoffice#leads'],
  ['admin-calendar', '/admin/appointments'],
  ['admin-contracts', '/admin/contracts'],
  ['admin-teams', '/admin/teams'],
  ['admin-page-editor', '/admin/platform/page'],
  ['public-unit', '/properties/the-grove'],
  ['public-site', '/s/enhance/properties'],
  ['public-site-home', '/s/enhance'],
];
const out = [];
for (const [name, path] of shots) {
  await send('Page.navigate',{url:'http://localhost:4200' + path}); await sleep(3200);
  const info = await ev(`(()=>{
    const imgs=[...document.images];
    return {text: document.body.innerText.replace(/\\s+/g,' ').trim().slice(0,150),
      images: imgs.length, loaded: imgs.filter(i=>i.complete&&i.naturalWidth>0).length,
      alerts: [...document.querySelectorAll('[role=alert]')].map(a=>a.textContent.trim().slice(0,80)).slice(0,2),
      heading: document.querySelector('h1,h2')?.innerText?.slice(0,80) || null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth};
  })()`);
  const s = await send('Page.captureScreenshot',{format:'png'});
  writeFileSync('/downloads/media-' + name + '.png', Buffer.from(s.data,'base64'));
  out.push({ name, path, ...info });
}
console.log(JSON.stringify(out, null, 1));
ws.close(); chrome.kill();
