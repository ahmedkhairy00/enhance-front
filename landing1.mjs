import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9661;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errs=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0,200));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out = {};
// public landing with the content the API holds today
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(4000);
out.landing = await ev(`(()=>({sections:[...document.querySelectorAll('section')].map(s=>s.className).slice(0,14), imgs:[...document.querySelectorAll('img')].length, h1:document.querySelector('h1')?.textContent?.trim()||null, bodyLen:document.body.innerText.length, alert:document.querySelector('[role=alert]')?.textContent?.trim()||null}))()`);
await shot('/downloads/landing-blocks-after.png');
// console page editor
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(admin)}); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/platform/page'}); await sleep(4500);
out.console = await ev(`(()=>({blocks:[...document.querySelectorAll('option')].map(o=>o.textContent.trim()).slice(0,40), hasShowcase:document.body.innerText.includes('A picture that fills the screen'), hasPinned:document.body.innerText.includes('A building held still'), inputs:[...document.querySelectorAll('input[type=file]')].length, text:document.body.innerText.replace(/\\s+/g,' ').slice(0,300)}))()`);
await shot('/downloads/landing-console-after.png');
out.errs = errs.slice(0,4);
console.log(JSON.stringify(out,null,1).slice(0,3000));
ws.close(); chrome.kill();
