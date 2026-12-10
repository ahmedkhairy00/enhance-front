import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9475;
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
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) {
  const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})});
  if (r.ok) { token=(await r.json()).token; break; }
}
await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(800);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/account'}); await sleep(3500);
const anc = await ev(`(()=>{const out=[]; let el=document.querySelector('nx-phone-field'); while(el){const r=el.getBoundingClientRect(); const cs=getComputedStyle(el); out.push({tag:el.tagName.toLowerCase(), cls:(el.className&&el.className.toString().slice(0,30))||'', w:Math.round(r.width), left:Math.round(r.left), minW:cs.minWidth, pad:cs.paddingLeft+'/'+cs.paddingRight, inline:cs.inlineSize}); el=el.parentElement;} return out})()`);
const ab = await ev(`(()=>{
  const f=document.querySelector('nx-phone-field');
  const before=Math.round(f.getBoundingClientRect().width);
  document.querySelectorAll('.phone__flag').forEach(e=>e.remove());
  const after=Math.round(f.getBoundingClientRect().width);
  const opt=document.querySelector('.phone__option');
  return {before, after, optW:Math.round(opt.getBoundingClientRect().width), docW:document.documentElement.scrollWidth};
})()`);
const other = await ev(`(()=>{const d=document.documentElement; const nav=document.querySelector('nav, .rail, .sidebar'); const r=nav?nav.getBoundingClientRect():null; return {scrollW:d.scrollWidth, clientW:d.clientWidth, navW:r?Math.round(r.width):null}})()`);
console.log(JSON.stringify({ab, other}, null, 1));
ws.close(); chrome.kill();
