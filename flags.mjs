import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9471;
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
  if (r.ok) { token = (await r.json()).token; break; }
}
if (!token) { console.log(JSON.stringify({error:'login failed'})); ws.close(); chrome.kill(); process.exit(1); }

const out = {};
const shot = async (file, clip) => {
  const s = await send('Page.captureScreenshot', clip ? {format:'png', captureBeyondViewport:true, clip:{...clip, scale:1}} : {format:'png'});
  writeFileSync(file, Buffer.from(s.data,'base64'));
};
const fillSearch = async v => ev(`(()=>{const el=document.querySelector('.phone__search'); if(!el) return false; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);

for (const width of [1440, 390]) {
  for (const lang of ['en','ar']) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(900);
    await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
    await send('Page.navigate',{url:'http://localhost:4200/admin/account'}); await sleep(4000);
    await ev(`document.querySelector('.phone__code')?.click()`); await sleep(600);
    await ev(`(()=>{const p=document.querySelector('.phone__panel'); if(!p) return; const r=p.getBoundingClientRect(); window.scrollBy(0, r.top-70); return true})()`); await sleep(400);
    const dbg = await ev(`(()=>{const p=document.querySelector('.phone__panel'); return {panel:!!p, opts:document.querySelectorAll('.phone__option').length, code:!!document.querySelector('.phone__code'), sc:document.querySelector('.phone__code')?.getBoundingClientRect().top, sy:window.scrollY}})()`);
    await shot(`/downloads/flags-full-${lang}-${width}.png`, {x:0,y:0,width:width,height:900});
    console.log('dbg', lang, width, JSON.stringify(dbg));
    const info = await ev(`(()=>{
      const opts=[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')];
      const first=opts[0]; const f=first?.querySelector('.phone__flag'); const n=first?.querySelector('.phone__name');
      const cs=f?getComputedStyle(f):null;
      return {rows:opts.length, dir:getComputedStyle(document.querySelector('.phone__list')).direction,
        firstRow: first?.textContent.replace(/\\s+/g,' ').trim(),
        flagCodes: f?[...f.textContent].map(c=>c.codePointAt(0).toString(16)):null,
        flagFont: cs?.fontFamily, flagWidth: f?.getBoundingClientRect().width, nameWidth: n?.getBoundingClientRect().width,
        flagLeft: f?.getBoundingClientRect().left, nameLeft: n?.getBoundingClientRect().left,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth};
    })()`);
    const panel = await ev(`(()=>{const p=document.querySelector('.phone__panel')||document.querySelector('.phone'); const r=p.getBoundingClientRect(); const y=Math.max(0,r.top+window.scrollY-10); const x=Math.max(0,r.left-10); return {x, y, width:Math.min(${width}-x, r.width+20), height:Math.min(r.height+20, 620)}})()`);
    await shot(`/downloads/flags-list-${lang}-${width}.png`, panel);
    await fillSearch(lang==='ar'?'مصر':'Egypt'); await sleep(500);
    const narrowed = await ev(`(()=>({rows:document.querySelectorAll('.phone__option:not(.phone__option--manual)').length, text:[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')].map(o=>o.textContent.replace(/\\s+/g,' ').trim()).slice(0,3)}))()`);
    const panel2 = await ev(`(()=>{const p=document.querySelector('.phone__panel')||document.querySelector('.phone'); const r=p.getBoundingClientRect(); const y=Math.max(0,r.top+window.scrollY-10); const x=Math.max(0,r.left-10); return {x, y, width:Math.min(${width}-x, r.width+20), height:Math.min(r.height+20, 620)}})()`);
    await shot(`/downloads/flags-search-${lang}-${width}.png`, panel2);
    out[`${lang}-${width}`] = { ...info, narrowed };
  }
}
console.log(JSON.stringify(out, null, 1));
ws.close(); chrome.kill();
