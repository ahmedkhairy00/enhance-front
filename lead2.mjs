import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9617;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); let leadPosts=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Network.requestWillBeSent' && /\/api\/leads$/.test(m.params.request.url) && m.params.request.method==='POST') leadPosts.push((m.params.request.postData||'').slice(0,120));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,300)}; return r.result?.value; };
const shot = async (f, clip) => { const s = await send('Page.captureScreenshot',{format:'png', ...(clip?{clip:{...clip,scale:1}}:{})}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const fill = (sel, v) => ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}+' input')||document.querySelector(${JSON.stringify(sel)}+' textarea'); if(!el) return 'missing'; const proto = el.tagName==='TEXTAREA'? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype; const set=Object.getOwnPropertyDescriptor(proto,'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'})()`);
const out = {};
for (const lang of ['en','ar']) {
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(600);
  await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
  await send('Page.navigate',{url:'http://localhost:4200/contact'}); await sleep(4000);
  const trap = await ev(`(()=>{const t=document.querySelector('.lead__trap'); if(!t) return 'no trap'; const r=t.getBoundingClientRect(); const cs=getComputedStyle(t); return {w:Math.round(r.width), h:Math.round(r.height), x:Math.round(r.x), y:Math.round(r.y), clip:cs.clip, pos:cs.position, visible: !!(r.width>2&&r.height>2)}})()`);
  leadPosts=[];
  await fill('#lead-name','Double Probe');
  await fill('#lead-email','double.probe@example.com');
  await fill('#lead-message','Double submit test.');
  // press the button twice in a row, the way an impatient visitor does
  await ev(`(()=>{const b=document.querySelector('form.lead button[type=submit]'); b.click(); b.click(); return true})()`);
  await sleep(3500);
  const state = await ev(`(()=>{const f=document.querySelector('form.lead'); return {success: f.querySelector('.lead__success')?.textContent?.trim()||null, errors:[...f.querySelectorAll('.field__error,[role=alert]')].map(e=>e.textContent.trim()), disabled:(()=>{const b=f.querySelector('button[type=submit]'); return b?b.disabled:null})(), busy:(()=>{const b=f.querySelector('button[type=submit]'); return b?b.getAttribute('aria-busy'):null})()}})()`);
  const r = await ev(`(()=>{const f=document.querySelector('form.lead'); const b=f.getBoundingClientRect(); return {x:Math.max(0,Math.round(b.x-20)), y:Math.max(0,Math.round(b.y+window.scrollY-20)), width:Math.round(b.width+40), height:Math.round(b.height+60)}})()`);
  await shot(`/downloads/lead-double-${lang}.png`, r);
  out[lang] = {trap, posts: leadPosts, state};
}
console.log(JSON.stringify(out,null,1).slice(0,3000));
ws.close(); chrome.kill();
