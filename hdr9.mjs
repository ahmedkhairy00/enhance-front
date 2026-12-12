import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9677;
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
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(3000);
console.log(JSON.stringify(await ev(`(()=>{
  const all=[...document.querySelectorAll('.top__cta')];
  return all.map((el,i)=>{const r=el.getBoundingClientRect(); const cs=getComputedStyle(el);
    let chain=[]; let p=el; for(let k=0;k<4&&p;k++){chain.push((p.className||p.tagName).toString().slice(0,20)); p=p.parentElement;}
    return {i, w:Math.round(r.width), right:Math.round(r.right), display:cs.display, vis:cs.visibility, chain, text:el.textContent.trim().slice(0,40)}});
})()`),null,1));
ws.close(); chrome.kill();
