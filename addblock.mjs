import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9499;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errs=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.consoleAPICalled' && m.params.type==='error') errs.push(m.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,160));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err: r.exceptionDetails.text}; return r.result?.value; };
const shot = async f => { const s = await send('Page.captureScreenshot',{format:'png'}); writeFileSync(f, Buffer.from(s.data,'base64')); };
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})}); if (r.ok) { token=(await r.json()).token; break; } }
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(800);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/platform/page'}); await sleep(4000);
const out = {};
out.before = await ev(`(()=>({rows:document.querySelectorAll('.pp__row').length, kinds:[...document.querySelectorAll('.pp__add select')][0] ? [...document.querySelectorAll('.pp__add select')[0].options].map(o=>o.value) : [], addPanel: !!document.querySelector('.pp__add')}))()`);
await shot('/downloads/addblock-panel-en-1440.png');

// choose kind richtext and place under 'who'
await ev(`(()=>{const sels=[...document.querySelectorAll('.pp__add select')]; const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set;
set.call(sels[0],'richtext'); sels[0].dispatchEvent(new Event('change',{bubbles:true}));
set.call(sels[1],'who'); sels[1].dispatchEvent(new Event('change',{bubbles:true})); return true})()`);
await sleep(300);
await ev(`[...document.querySelectorAll('.pp__add button')].find(b=>/Add it/.test(b.textContent))?.click()`); await sleep(2500);
out.afterAdd = await ev(`(()=>({rows:document.querySelectorAll('.pp__row').length, status:document.querySelector('.notice')?.textContent?.trim(), selected:document.querySelector('.pp__row--on .pp__key')?.textContent?.trim(), confirm:[...document.querySelectorAll('.pp__row')].map(r=>r.querySelector('.pp__key')?.textContent?.trim()).slice(0,11)}))()`);
await shot('/downloads/addblock-added-en-1440.png');

// write a title, switch it on
await ev(`(()=>{const el=document.querySelector('.pp__edit nx-field input'); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el,'What we do not promise'); el.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
await sleep(300);
await ev(`(()=>{const row=document.querySelector('.pp__row--on'); [...row.querySelectorAll('.pp__tool')].find(b=>/Show/.test(b.textContent))?.click(); return true})()`);
await sleep(300);
await ev(`[...document.querySelectorAll('nx-button button, button')].find(b=>/Save the page/.test(b.textContent))?.click()`); await sleep(3000);
out.afterSave = await ev(`(()=>({status:document.querySelector('.notice')?.textContent?.trim(), shown:document.querySelector('.pp__row--on .pp__state')?.textContent?.trim()}))()`);

// public page
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(3500);
out.publicPage = await ev(`(()=>({hasText: document.body.textContent.includes('What we do not promise'), overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}))()`);
await shot('/downloads/addblock-public-en-1440.png');
out.errs = errs.slice(0,4);
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
