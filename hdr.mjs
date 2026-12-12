import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9641;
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
const out = {};
for (const lang of ['en','ar']) {
  for (const w of [1440, 390]) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1500);
    await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(3500);
    const cta = await ev(`(()=>{const a=document.querySelector('.top__cta, .header__cta'); if(!a) return null; const cs=getComputedStyle(a); return {text:a.textContent.trim(), transform:cs.textTransform, href:a.getAttribute('href')}})()`);
    const r = await ev(`(()=>{const h=document.querySelector('header'); if(!h) return null; const b=h.getBoundingClientRect(); return {x:0,y:0,width:${w},height:Math.round(b.height)+6}})()`);
    if (r) await shot(`/downloads/header-cta-${lang}-${w}.png`, r);
    out[`platform-${lang}-${w}`] = cta;
  }
}
// the workspace's own header must not carry it
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
await ev(`localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/s/enhance'}); await sleep(4000);
out.workspaceHeader = await ev(`(()=>{const h=document.querySelector('header'); if(!h) return 'no header'; return {cta:!!h.querySelector('.header__cta'), book:h.querySelector('.header__book')?.textContent.trim()||null, text:h.innerText.replace(/\\s+/g,' ').slice(0,160)}})()`);
const r = await ev(`(()=>{const h=document.querySelector('header'); const b=h.getBoundingClientRect(); return {x:0,y:0,width:1440,height:Math.round(b.height)+6}})()`);
if (r) await shot('/downloads/header-cta-workspace-en-1440.png', r);
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
