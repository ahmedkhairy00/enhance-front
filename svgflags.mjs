import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9481;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const flagReqs=[]; const flagStatus={};
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && /\/flags\//.test(m.params.request.url)) flagReqs.push(m.params.request.url);
  if (m.method==='Network.responseReceived' && /\/flags\//.test(m.params.response.url)) flagStatus[m.params.response.url.split('/').pop()]=m.params.response.status;
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:r.exceptionDetails.text}; return r.result?.value; };
let token=null;
for (const pw of ['Enhance2026!','TestHero2026!']) { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email:'admin@enhance.local',password:pw})}); if (r.ok) { token=(await r.json()).token; break; } }
const out={};
const shot = async (file, clip) => { const s = await send('Page.captureScreenshot', clip ? {format:'png',captureBeyondViewport:true,clip:{...clip,scale:1}} : {format:'png'}); writeFileSync(file, Buffer.from(s.data,'base64')); };
const panelClip = async (width) => ev(`(()=>{const p=document.querySelector('.phone__panel')||document.querySelector('.phone'); const r=p.getBoundingClientRect(); const y=Math.max(0,r.top+window.scrollY-10); const x=Math.max(0,r.left-10); return {x,y,width:Math.min(${width}-x, r.width+20),height:Math.min(r.height+20,620)}})()`);
const fillSearch = async v => ev(`(()=>{const el=document.querySelector('.phone__search'); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);

for (const width of [1440, 390]) {
  for (const lang of ['en','ar']) {
    flagReqs.length = 0;
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(900);
    await ev(`localStorage.setItem('enhance.token', ${JSON.stringify(token)}); localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
    flagReqs.length = 0;
    await send('Page.navigate',{url:'http://localhost:4200/admin/account'}); await sleep(4000);
    const before = flagReqs.length;
    const t0 = Date.now();
    await ev(`document.querySelector('.phone__code')?.click()`); await sleep(700);
    const afterOpen = flagReqs.length;
    const loaded = await ev(`(()=>{const imgs=[...document.querySelectorAll('.phone__flag')]; return {imgs:imgs.length, complete:imgs.filter(i=>i.complete&&i.naturalWidth>0).length, broken:imgs.filter(i=>i.complete&&i.naturalWidth===0).length, firstSrc:imgs[0]?.getAttribute('src'), firstNat:imgs[0]?.naturalWidth}})()`);
    const geom = await ev(`(()=>{const opts=[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')]; const f=opts[0].querySelector('.phone__flag'); const n=opts[0].querySelector('.phone__name'); const c=opts[0].querySelector('.phone__codeText');
      const R=e=>{const r=e.getBoundingClientRect(); return {l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),h:Math.round(r.height)}};
      return {rows:opts.length, dir:getComputedStyle(document.querySelector('.phone__list')).direction, firstText:opts[0].textContent.replace(/\\s+/g,' ').trim(), flag:R(f), name:R(n), code:R(c), overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}})()`);
    await ev(`(()=>{const p=document.querySelector('.phone__panel'); const r=p.getBoundingClientRect(); window.scrollBy(0, r.top-70); return true})()`); await sleep(300);
    await shot(`/downloads/svgflags-list-${lang}-${width}.png`, await panelClip(width));
    await fillSearch(lang==='ar'?'مصر':'Egypt'); await sleep(600);
    const narrowed = await ev(`(()=>{const o=[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')]; return {rows:o.length, text:o.map(x=>x.textContent.replace(/\\s+/g,' ').trim()).slice(0,2), imgOk:o[0]?.querySelector('.phone__flag')?.naturalWidth||0}})()`);
    await shot(`/downloads/svgflags-search-${lang}-${width}.png`, await panelClip(width));
    await fillSearch(lang==='ar'?'Egypt':'مصر'); await sleep(600);
    const crossSearch = await ev(`(()=>{const o=[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')]; return {rows:o.length, text:o.map(x=>x.textContent.replace(/\\s+/g,' ').trim()).slice(0,2)}})()`);
    await fillSearch('+966'); await sleep(500);
    const codeSearch = await ev(`(()=>{const o=[...document.querySelectorAll('.phone__option:not(.phone__option--manual)')]; return {rows:o.length, text:o.map(x=>x.textContent.replace(/\\s+/g,' ').trim()).slice(0,3)}})()`);
    out[`${lang}-${width}`] = {flagsBeforeOpen:before, flagsAfterOpen:afterOpen, openMs:Date.now()-t0, ...geom, loaded, narrowed, crossSearch, codeSearch};
  }
}
out.flagStatusSample = Object.entries(flagStatus).slice(0,5);
out.flag404 = Object.entries(flagStatus).filter(([,s])=>s>=400);
console.log(JSON.stringify(out, null, 1));
ws.close(); chrome.kill();
