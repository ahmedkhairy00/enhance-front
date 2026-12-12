import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9553;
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
const out = {};
const rectOf = sel => ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:Math.max(0,Math.round(r.left)), y:Math.max(0,Math.round(r.top+window.scrollY)), width:Math.round(r.width), height:Math.round(r.height)}})()`);
const fillBy = (sel, idx, v) => ev(`(()=>{const el=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!el) return 'missing'; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'})()`);
const submit = () => ev(`document.querySelector('.add-person button[type=submit]').click()`);
const read = () => ev(`(()=>{const f=document.querySelector('.add-person'); if(!f) return {noForm:true}; return {notice: f.querySelector('.notice')?.textContent?.trim()||null, noticeBad: !!f.querySelector('.notice--bad'), fieldErrors:[...f.querySelectorAll('.field__error,[role=alert]')].map(e=>e.textContent.trim()), values:[...f.querySelectorAll('input')].map(i=>i.value)}})()`);
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(600);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#people'}); await sleep(4500);
  await ev(`document.getElementById('people')?.scrollIntoView({block:'start'})`); await sleep(700);
  // duplicate email: the server's own refusal for this field
  await fillBy('.add-person input',0, lang==='en'?'Sara Again':'سارة مرة أخرى');
  await fillBy('.add-person input',1,'sara@enhance.local');
  await fillBy('.add-person input',3,'Enhance2026!');
  await submit(); await sleep(3000);
  out[lang] = {dup: await read()};
  const f = await rectOf('.add-person');
  await shot(`/downloads/addperson-${lang}-refusal.png`, {x:Math.max(0,f.x-16), y:Math.max(0,f.y-60), width:Math.min(1400,f.width+32), height:Math.min(760,f.height+120)});
  // short password, so the second field also answers
  await fillBy('.add-person input',1, lang==='en'?'new.person@enhance.local':'new.person.ar@enhance.local');
  await fillBy('.add-person input',3,'abc');
  await submit(); await sleep(3000);
  out[lang].shortPw = await read();
  const f2 = await rectOf('.add-person');
  await shot(`/downloads/addperson-${lang}-shortpw.png`, {x:Math.max(0,f2.x-16), y:Math.max(0,f2.y-60), width:Math.min(1400,f2.width+32), height:Math.min(760,f2.height+120)});
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
