import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9569;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,200)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out={};
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(500);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/admin/teams'}); await sleep(4000);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.classList.contains('link--strong')); b?.click(); return !!b})()`); await sleep(1200);
  await ev(`(()=>{const s=document.querySelector('input.search'); if(!s) return false; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(s,${JSON.stringify(lang==='en'?'nour':'نور')}); s.dispatchEvent(new Event('input',{bubbles:true})); return true})()`); await sleep(1200);
  await ev(`document.querySelector('.picker__list')?.scrollIntoView({block:'center'})`); await sleep(600);
  out[lang] = await ev(`[...document.querySelectorAll('.picker__list .person__name')].map(e=>e.textContent.trim())`);
  const r = await ev(`(()=>{const el=document.querySelector('.picker__list'); if(!el) return null; const b=el.getBoundingClientRect(); return {x:Math.max(0,Math.round(b.left-20)), y:Math.max(0,Math.round(b.top+window.scrollY-160)), width:Math.round(b.width+40), height:Math.round(b.height+190)}})()`);
  if (r) await shot(`/downloads/ap2-${lang}-picker.png`, r);
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
