import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9497;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => (await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
const out={};
for (const lang of ['ar','en']) {
  for (const width of [1440, 390]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(700);
    await ev(`localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
    await send('Page.navigate',{url:'http://localhost:4200/projects/the-grove'}); await sleep(2200);
    out[`${lang}-${width}`] = await ev(`(()=>{const rows=[...document.querySelectorAll('.facts div')].map(d=>d.textContent.replace(/\\s+/g,' ').trim()); return {rows, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}})()`);
    if (width===1440) { const s=await send('Page.captureScreenshot',{format:'png'}); writeFileSync(`/downloads/date-${lang}-1440.png`, Buffer.from(s.data,'base64')); }
  }
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
