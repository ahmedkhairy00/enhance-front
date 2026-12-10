import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9477;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err: r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description||'')}; return r.result?.value; };
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) {
  const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})});
  if (r.ok) { token=(await r.json()).token; break; }
}
await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(800);
await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
await send('Page.navigate',{url:'http://localhost:4200/admin/account'}); await sleep(3500);
const base = await ev(`(()=>{const f=document.querySelector('nx-phone-field'); const r=f.getBoundingClientRect(); const cs=getComputedStyle(f); return {w:Math.round(r.width), left:Math.round(r.left), display:cs.display, minW:cs.minWidth, width:cs.width, docW:document.documentElement.scrollWidth, boxW:Math.round(f.querySelector('.phone__box').getBoundingClientRect().width), codeW:Math.round(f.querySelector('.phone__code').getBoundingClientRect().width), inputW:Math.round(f.querySelector('.phone__input').getBoundingClientRect().width), formW:Math.round(f.closest('form').getBoundingClientRect().width), formDisplay:getComputedStyle(f.closest('form')).display}})()`);
const fix1 = await ev(`(()=>{const f=document.querySelector('nx-phone-field'); f.style.minInlineSize='0'; const r=f.getBoundingClientRect(); return {w:Math.round(r.width), docW:document.documentElement.scrollWidth}})()`);
const fix2 = await ev(`(()=>{const f=document.querySelector('nx-phone-field'); f.style.minInlineSize=''; const b=f.querySelector('.phone__box'); b.style.minInlineSize='0'; b.style.flexWrap='wrap'; const r=f.getBoundingClientRect(); return {w:Math.round(r.width), docW:document.documentElement.scrollWidth}})()`);
const fix3 = await ev(`(()=>{const f=document.querySelector('nx-phone-field'); const b=f.querySelector('.phone__box'); b.style.flexWrap=''; b.style.minInlineSize=''; const inp=f.querySelector('.phone__input'); inp.style.width='0'; const r=f.getBoundingClientRect(); return {w:Math.round(r.width), docW:document.documentElement.scrollWidth}})()`);
console.log(JSON.stringify({base, fix1, fix2, fix3}, null, 1));
ws.close(); chrome.kill();
