import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9669;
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
await send('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:1,mobile:true});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1200);
await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(3000);
console.log(JSON.stringify(await ev(`(()=>{
  const inner=document.querySelector('.top__inner');
  const kids=[...inner.children].map(el=>{const r=el.getBoundingClientRect(); const cs=getComputedStyle(el); return {cls:(el.className||'').toString().slice(0,24), x:Math.round(r.x), w:Math.round(r.width), right:Math.round(r.right), minW:cs.minWidth, flex:cs.flex, pad:cs.paddingInline, gap:cs.gap, display:cs.display}});
  const cta=document.querySelector('.top__cta'); const btn=cta.querySelector('button');
  const bcs=btn?getComputedStyle(btn):null; const br=btn?btn.getBoundingClientRect():null;
  const end=document.querySelector('.top__end');
  return {cw:document.documentElement.clientWidth, over:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    inner:{w:Math.round(inner.getBoundingClientRect().width), pad:getComputedStyle(inner).paddingInline, gap:getComputedStyle(inner).gap},
    kids, btn: btn?{w:Math.round(br.width), minW:bcs.minWidth, pad:bcs.paddingInline, ws:bcs.whiteSpace, fs:bcs.fontSize, ls:bcs.letterSpacing}:null,
    end: end?{w:Math.round(end.getBoundingClientRect().width), minW:getComputedStyle(end).minWidth, gap:getComputedStyle(end).gap}:null};
})()`),null,1));
ws.close(); chrome.kill();
