import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9625;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const out = {urls:{}, measurements: []};
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'https://enhance-front.vercel.app/'}); await sleep(1500);
await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); true`);
for (const lang of ['en','ar']) {
  for (const w of [1440,1280,768,390]) {
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:w<768});
    await send('Page.navigate',{url:`https://enhance-front.vercel.app/s/enhance/contact`}); await sleep(3500);
    await ev(`localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); true`);
    if (lang === 'ar') { await send('Page.navigate',{url:`https://enhance-front.vercel.app/s/enhance/contact`}); await sleep(3000); }
    const m = await ev(`(()=>{const t=document.querySelector('.lead__trap'); const f=document.querySelector('form.lead');
      if(!f) return {noForm:true, body: document.body.innerText.slice(0,120)};
      const cs=t?getComputedStyle(t):null; const r=t?t.getBoundingClientRect():null;
      const lbl=t?t.querySelector('label'):null; const lr=lbl?lbl.getBoundingClientRect():null;
      const companyVisible = !!t && !!(t.offsetWidth>2 && t.offsetHeight>2) && !!(lr && lr.width>2 && lr.height>2);
      return {dir:document.documentElement.dir, trap: t? {w:Math.round(r.width), h:Math.round(r.height), clip:cs.clip, pos:cs.position, display:cs.display, opacity:cs.opacity, visibility:cs.visibility} : 'no .lead__trap',
        labelText: lbl?lbl.textContent.trim():null, labelRect: lr? {w:Math.round(lr.width), h:Math.round(lr.height)} : null,
        companyVisible, hasCompanyText: /Company/i.test(f.innerText), formText: f.innerText.replace(/\\s+/g,' ').slice(0,240)}})()`);
    out.measurements.push({lang, w, ...m});
    if ((lang==='en'&&w===1440)||(lang==='en'&&w===390)||(lang==='ar'&&w===1440)) {
      const r = await ev(`(()=>{const f=document.querySelector('form.lead'); if(!f) return null; const b=f.getBoundingClientRect(); return {x:Math.max(0,Math.round(b.x-16)), y:Math.max(0,Math.round(b.y+window.scrollY-16)), width:Math.round(b.width+32), height:Math.round(b.height+32)}})()`);
      if (r) await shot(`/downloads/live-honeypot-${lang}-${w}.png`, r);
    }
  }
}
out.bundle = await ev(`(document.querySelector('script[src*="main-"]')||{}).src`);
console.log(JSON.stringify(out,null,1).slice(0,4000));
ws.close(); chrome.kill();
