import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9665;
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
const out = {};
const widths=[320,360,390,430,768,1024,1280,1440,1920];
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
  await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
  for (const w of widths) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(2000);
    out[`${lang}-${w}`] = await ev(`(()=>{const d=document.documentElement; const a=document.querySelector('.top__cta');
      if(!a) return {noCta:true};
      const full=a.querySelector('.top__ctaFull'), short=a.querySelector('.top__ctaShort');
      const shown = full && getComputedStyle(full).display!=='none' ? full : short;
      const r=a.getBoundingClientRect();
      return {over:d.scrollWidth-d.clientWidth, shownText: shown?shown.textContent.trim():null, ctaW:Math.round(r.width), right:Math.round(r.right), cw:d.clientWidth}})()`);
  }
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
