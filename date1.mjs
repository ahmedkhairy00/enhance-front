import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9709;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1000','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const puts=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && /\/api\/admin\/projects/.test(m.params.request.url) && m.params.request.method==='PUT') { let d=null; try{d=JSON.parse(m.params.request.postData).completionDate}catch{} puts.push(d); }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f) => { const s = await send('Page.captureScreenshot',{format:'png'}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
const hdr = {Authorization:'Bearer '+admin,'X-Tenant':'enhance'};
const list = await (await fetch('http://127.0.0.1:5080/api/admin/projects',{headers:hdr})).json();
const project = (list.items||list).find(p=>p.name==='The Grove') ?? (list.items||list)[0];
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/backoffice#projects'}); await sleep(4500);
const out = {project:{name:project.name, completionDate:project.completionDate}};
out.opened = await ev(`(()=>{const row=[...document.querySelectorAll('tr, li, .row, .card, article')].find(r=>r.textContent.includes(${JSON.stringify(project.name)})); if(!row) return 'no row'; const b=[...row.querySelectorAll('button, a')].find(x=>/^edit$/i.test(x.textContent.trim())); if(!b) return 'no edit: '+row.querySelectorAll('button,a').length; b.click(); return 'clicked'})()`);
await sleep(1500);
out.box = await ev(`(()=>{const i=document.querySelector('#project-completion'); if(!i) return null; return {type:i.type, value:i.value, placeholder:i.placeholder, hint:document.querySelector('#project-completion-hint')?.textContent?.trim()}})()`);
const fill = (v) => ev(`(()=>{const el=document.querySelector('#project-completion'); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return el.value})()`);
// a date that does not exist is refused
await fill('31/02/2026');
await ev(`(()=>{const f=document.querySelector('#project-name')?.closest('form'); const b=f&&f.querySelector('button[type=submit]'); b&&b.click(); return !!b})()`);
await sleep(1200);
out.badNotice = await ev(`document.body.innerText.match(/Completion date:[^\\n]*/)?.[0] ?? null`);
out.putsAfterBad = puts.slice();
await shot('/downloads/date-bad.png');
// a real date saves as the API's own shape
await fill('31/12/2026');
await ev(`(()=>{const f=document.querySelector('#project-name')?.closest('form'); const b=f&&f.querySelector('button[type=submit]'); b&&b.click(); return !!b})()`);
await sleep(3000);
out.putsAfterGood = puts.slice();
const after = await (await fetch('http://127.0.0.1:5080/api/admin/projects',{headers:hdr})).json();
out.stored = (after.items||after).filter(p=>p.name===project.name).map(p=>p.completionDate);
console.log(JSON.stringify(out,null,1).slice(0,2000));
ws.close(); chrome.kill();
