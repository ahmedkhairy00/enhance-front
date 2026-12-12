import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9533;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const out = {};
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const seed = async (token, lang) => { await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700); await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`); };
const rectOf = sel => ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:Math.max(0,Math.round(r.left)), y:Math.max(0,Math.round(r.top+window.scrollY)), width:Math.round(r.width), height:Math.round(r.height)}})()`);
const fillBy = (sel, idx, v) => ev(`(()=>{const el=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!el) return 'missing'; const proto = el.tagName==='SELECT'? window.HTMLSelectElement.prototype : el.type==='password'||el.type==='email'||el.tagName==='INPUT'? window.HTMLInputElement.prototype : window.HTMLInputElement.prototype; const set=Object.getOwnPropertyDescriptor(proto,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return 'ok'})()`);
const gotoPeople = async () => {
  await ev(`[...document.querySelectorAll('.rail__link')].find(a=>/People/.test(a.textContent))?.click()`); await sleep(1800);
  await ev(`document.getElementById('people')?.scrollIntoView({block:'start'})`); await sleep(700);
};
const readPeople = () => ev(`(()=>{const f=document.querySelector('.add-person'); if(!f) return {noForm:true}; const t=[...document.querySelectorAll('#people table tbody tr')].map(r=>r.textContent.replace(/\\s+/g,' ').trim()); return {labels:[...f.querySelectorAll('label,h3')].map(l=>l.textContent.replace(/\\s+/g,' ').trim()), notice: f.querySelector('.notice')?.textContent?.trim()||null, noticeBad: !!f.querySelector('.notice--bad'), fieldErrors:[...f.querySelectorAll('.field__error,[role=alert]')].map(e=>e.textContent.trim()), rows:t, rowCount:t.length}})()`);

// ---------- EN ----------
await seed(admin,'en');
await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(4000);
await gotoPeople();
out.enBefore = await readPeople();
const clipForm = async () => { const r = await rectOf('#people'); const f = await rectOf('.add-person'); const tb = await rectOf('#people table'); if(!f) return null; const top=f.y-16, bottom=Math.min(tb.y+Math.min(tb.height,220), f.y+f.height+300); return {x:Math.max(0,f.x-16), y:Math.max(0,top), width:Math.min(1400,f.width+32), height:Math.max(120,bottom-top)}; };
await shot('/downloads/addperson-en-before.png', await clipForm());

await fillBy('.add-person input',0,'Yasmine Adel');
await fillBy('.add-person input',1,'yasmine.adel@enhance.local');
await fillBy('.add-person input',2,'Broker');
await fillBy('.add-person input',3,'Enhance2026!');
await fillBy('.add-person select',0,'Sales');
out.enFilled = await ev(`[...document.querySelectorAll('.add-person input')].map(i=>i.value).concat([document.querySelector('.add-person select').value])`);
await ev(`document.querySelector('.add-person button[type=submit], .add-person nx-button button')?.click()`); await sleep(3000);
out.enAfter = await readPeople();
out.enAfterNewRow = await ev(`[...document.querySelectorAll('#people table tbody tr')].some(r=>/yasmine/i.test(r.textContent))`);
await shot('/downloads/addperson-en-after.png', await clipForm());

// team picker without a reload: client-side navigate to Teams
await ev(`[...document.querySelectorAll('.rail__link')].find(a=>/Teams/.test(a.textContent))?.click()`); await sleep(3000);
out.teamsUrl = await ev(`location.pathname`);
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Add somebody/.test(x.textContent)); b?.click(); return !!b})()`); await sleep(800);
await ev(`(()=>{const s=document.querySelector('input.search'); if(!s) return false; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(s,'yasmine'); s.dispatchEvent(new Event('input',{bubbles:true})); return true})()`); await sleep(900);
out.pickerHasNew = await ev(`[...document.querySelectorAll('.picker__list .person__name')].map(e=>e.textContent.trim())`);
const pr = await rectOf('.members'); if (pr) await shot('/downloads/addperson-en-picker.png', {x:Math.max(0,pr.x-12), y:Math.max(0,pr.y-90), width:Math.min(1400,pr.width+24), height:Math.min(700,pr.height+110)});

// one-Admin refusal
await gotoPeople();
await fillBy('.add-person input',0,'Second Admin');
await fillBy('.add-person input',1,'second.admin@enhance.local');
await fillBy('.add-person input',3,'Enhance2026!');
await fillBy('.add-person select',0,'Admin');
await ev(`document.querySelector('.add-person button[type=submit], .add-person nx-button button')?.click()`); await sleep(3000);
out.enRefusal = await readPeople();
await shot('/downloads/addperson-en-refusal.png', await clipForm());

// ---------- AR ----------
await seed(admin,'ar');
await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(4000);
await gotoPeople();
out.arBefore = await readPeople();
await shot('/downloads/addperson-ar-before.png', await clipForm());
await fillBy('.add-person input',0,'كريم فؤاد');
await fillBy('.add-person input',1,'karim.fouad@enhance.local');
await fillBy('.add-person input',2,'وسيط عقاري');
await fillBy('.add-person input',3,'Enhance2026!');
await fillBy('.add-person select',0,'Sales');
await ev(`document.querySelector('.add-person button[type=submit], .add-person nx-button button')?.click()`); await sleep(3000);
out.arAfter = await readPeople();
await shot('/downloads/addperson-ar-after.png', await clipForm());
await fillBy('.add-person input',0,'مدير ثان');
await fillBy('.add-person input',1,'second.admin.ar@enhance.local');
await fillBy('.add-person input',3,'Enhance2026!');
await fillBy('.add-person select',0,'Admin');
await ev(`document.querySelector('.add-person button[type=submit], .add-person nx-button button')?.click()`); await sleep(3000);
out.arRefusal = await readPeople();
await shot('/downloads/addperson-ar-refusal.png', await clipForm());
out.docDir = await ev(`document.documentElement.dir`);

// ---------- overflow gate: admin page, 9 widths x 2 languages ----------
const widths=[320,360,390,430,768,1024,1280,1440,1920];
out.overflow = {};
for (const lang of ['en','ar']) {
  await seed(admin,lang);
  await send('Page.navigate',{url:'http://localhost:4200/admin/dashboard'}); await sleep(3500);
  for (const w of widths) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await sleep(900);
    out.overflow[lang+'-'+w] = await ev(`(()=>{const d=document.documentElement; return {sw:d.scrollWidth, cw:d.clientWidth, over:d.scrollWidth-d.clientWidth}})()`);
  }
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
