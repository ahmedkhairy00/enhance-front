import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9473;
const widths = process.argv.slice(2).map(Number);
const langs = ['en','ar'];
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
const rows=[];
for (const lang of langs) for (const width of widths) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(800);
  await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/admin/account'}); await sleep(3500);
  const closed = await ev(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
  const openTiming = await ev(`(async()=>{const t0=performance.now(); document.querySelector('.phone__code').click(); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const t1=performance.now(); await new Promise(r=>{const im=document.querySelector('.phone__flag'); if(im&&im.complete) return r(); const iv=setInterval(()=>{const i=document.querySelector('.phone__flag'); if(i&&i.complete){clearInterval(iv); r();}},10); setTimeout(()=>{clearInterval(iv); r();},2000);}); return {paint:Math.round(t1-t0), firstFlag:Math.round(performance.now()-t0)}})()`);
  await sleep(300);
  const wide = await ev(`(()=>{const cw=document.documentElement.clientWidth; const out=[]; for(const el of document.querySelectorAll('body *')){const r=el.getBoundingClientRect(); if(r.right>cw+1||r.left<-1) out.push({tag:el.tagName.toLowerCase(), cls:(el.className&&el.className.toString().slice(0,40))||'', left:Math.round(r.left), right:Math.round(r.right)});} return out.slice(0,12)})()`);
  const m = await ev(`(()=>{const d=document.documentElement; const p=document.querySelector('.phone__panel'); const o=document.querySelector('.phone__option'); return {open:!!p, rows:document.querySelectorAll('.phone__option').length, scrollW:d.scrollWidth, clientW:d.clientWidth, bodyScrollW:document.body.scrollWidth, panelW:p?Math.round(p.getBoundingClientRect().width):0, optW:o?Math.round(o.getBoundingClientRect().width):0}})()`);
  rows.push({lang, width, closedOverflow: closed, openTiming, imgs: await ev(`document.querySelectorAll('.phone__flag').length`), ...m, overflow: m.scrollW - m.clientW});
}
console.log(JSON.stringify(rows));
ws.close(); chrome.kill();
