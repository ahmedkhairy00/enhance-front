import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9673;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
for (const w of [320,360]) {
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:800,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(2500);
  const r = await ev(`(()=>{const d=document.documentElement; const wide=[...document.querySelectorAll('body *')].map(e=>{const b=e.getBoundingClientRect(); return {tag:e.tagName.toLowerCase(), cls:(e.className||'').toString().slice(0,26), right:Math.round(b.right), w:Math.round(b.width)}}).filter(x=>x.right>d.clientWidth+1).slice(0,6); const h=document.querySelector('header').getBoundingClientRect(); return {w:${w}, cw:d.clientWidth, over:d.scrollWidth-d.clientWidth, headerRight:Math.round(h.right), wide}})()`);
  console.log(JSON.stringify(r));
}
ws.close(); chrome.kill();
