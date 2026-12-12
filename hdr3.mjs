import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9649;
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
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const out = {};
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
  await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
  for (const w of [320,360,390,430,768,1024,1280,1440,1920]) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(2200);
    out[lang+'-'+w] = await ev(`(()=>{const d=document.documentElement; const a=document.querySelector('.top__cta'); const b=a?a.getBoundingClientRect():null; return {over:d.scrollWidth-d.clientWidth, cta:b?{w:Math.round(b.width), right:Math.round(b.right), fits:b.right<=d.clientWidth+1}:null}})()`);
    if (w===390) { const r = await ev(`(()=>{const h=document.querySelector('header'); const b=h.getBoundingClientRect(); return {x:0,y:0,width:${w},height:Math.round(b.height)+4}})()`); if (r) await shot(`/downloads/header-cta-${lang}-390.png`, r); }
  }
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
