import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9551;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const net=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.responseReceived' && /admin\/users$/.test(m.params.response.url)) net.push(m.params.response.status+' '+m.params.requestId);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,200)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const out = {};
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const seed = async (lang) => { await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(600); await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`); };
const rectOf = sel => ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:Math.max(0,Math.round(r.left)), y:Math.max(0,Math.round(r.top+window.scrollY)), width:Math.round(r.width), height:Math.round(r.height)}})()`);
const fillBy = (sel, idx, v) => ev(`(()=>{const el=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!el) return 'missing'; const proto = el.tagName==='SELECT'? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype; const set=Object.getOwnPropertyDescriptor(proto,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return 'ok'})()`);
const submit = () => ev(`(()=>{const b=document.querySelector('.add-person button[type=submit]'); if(!b) return 'nobtn'; b.click(); return 'clicked'})()`);
const readPeople = () => ev(`(()=>{const f=document.querySelector('.add-person'); if(!f) return {noForm:true}; const t=[...document.querySelectorAll('#people table tbody tr')].map(r=>r.textContent.replace(/\\s+/g,' ').trim()); return {title:f.querySelector('h3')?.textContent?.trim(), labels:[...f.querySelectorAll('label')].map(l=>l.textContent.replace(/\\s+/g,' ').trim()), notice: f.querySelector('.notice')?.textContent?.trim()||null, noticeBad: !!f.querySelector('.notice--bad'), fieldErrors:[...f.querySelectorAll('.field__error,[role=alert]')].map(e=>e.textContent.trim()), inputValues:[...f.querySelectorAll('input')].map(i=>i.value), rows:t, rowCount:t.length}})()`);
const clipForm = async () => { const f = await rectOf('.add-person'); const tb = await rectOf('#people table'); if(!f) return null; const top=f.y-60, bottom=Math.min(tb.y+240, f.y+f.height+340); return {x:Math.max(0,f.x-16), y:Math.max(0,top), width:Math.min(1400,f.width+32), height:Math.max(140,bottom-top)}; };

for (const lang of ['en','ar']) {
  await seed(lang);
  await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#people'}); await sleep(4500);
  await ev(`document.getElementById('people')?.scrollIntoView({block:'start'})`); await sleep(800);
  const before = await readPeople();
  await shot(`/downloads/addperson-${lang}-before.png`, await clipForm());
  // add a person
  const name = lang==='en' ? 'Yasmine Adel' : 'كريم فؤاد';
  const email = lang==='en' ? 'yasmine.adel@enhance.local' : 'karim.fouad@enhance.local';
  const job = lang==='en' ? 'Broker' : 'وسيط عقاري';
  await fillBy('.add-person input',0,name);
  await fillBy('.add-person input',1,email);
  await fillBy('.add-person input',2,job);
  await fillBy('.add-person input',3,'Enhance2026!');
  await fillBy('.add-person select',0,'Sales');
  await submit(); await sleep(3500);
  const after = await readPeople();
  await ev(`document.getElementById('people')?.scrollIntoView({block:'start'})`); await sleep(400);
  await shot(`/downloads/addperson-${lang}-after.png`, await clipForm());
  // the one-Admin refusal, as a field message
  await fillBy('.add-person input',0, lang==='en'?'Second Admin':'مدير ثان');
  await fillBy('.add-person input',1, lang==='en'?'second.admin.ui@enhance.local':'second.admin.ui.ar@enhance.local');
  await fillBy('.add-person input',3,'Enhance2026!');
  await fillBy('.add-person select',0,'Admin');
  await submit(); await sleep(3000);
  const refusal = await readPeople();
  await ev(`document.getElementById('people')?.scrollIntoView({block:'start'})`); await sleep(400);
  await shot(`/downloads/addperson-${lang}-refusal.png`, await clipForm());
  // the team picker, without a reload: client-side hop to Teams
  await ev(`(()=>{const a=[...document.querySelectorAll('.rail__link')].find(x=>(x.getAttribute('href')||'').includes('/admin/teams')); a?.click(); return !!a})()`); await sleep(3500);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.classList.contains('link--strong')); b?.click(); return !!b})()`); await sleep(1200);
  await ev(`(()=>{const s=document.querySelector('input.search'); if(!s) return false; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(s,${JSON.stringify(lang==='en'?'yasmine':'كريم')}); s.dispatchEvent(new Event('input',{bubbles:true})); return true})()`); await sleep(1200);
  const picker = await ev(`[...document.querySelectorAll('.picker__list .person__name')].map(e=>e.textContent.trim())`);
  const pr = await rectOf('.members');
  if (pr) await shot(`/downloads/addperson-${lang}-picker.png`, {x:Math.max(0,pr.x-14), y:Math.max(0,pr.y-100), width:Math.min(1400,pr.width+28), height:Math.min(760,pr.height+120)});
  out[lang] = {before, after, refusal, picker, teamsPath: await ev(`location.pathname`)};
}
out.net = net;
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
