import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9701;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); let oneItem=null;
ws.addEventListener('message', async e => { const m=JSON.parse(e.data);
  if (m.method==='Fetch.requestPaused') {
    const { requestId, request } = m.params;
    if (/\/api\/properties\?/.test(request.url)) {
      const body = Buffer.from(JSON.stringify({items: oneItem ? [oneItem] : [], page:1, pageSize:12, total:1, totalPages:1})).toString('base64');
      await send('Fetch.fulfillRequest',{requestId, responseCode:200, responseHeaders:[{name:'Content-Type',value:'application/json'}], body});
      return;
    }
    await send('Fetch.continueRequest',{requestId}); return;
  }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
const shot = async (f) => { const s = await send('Page.captureScreenshot',{format:'png'}); writeFileSync(f, Buffer.from(s.data,'base64')); };
const login = async (email, pw) => { const r = await fetch('http://127.0.0.1:5080/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Tenant':'enhance'},body:JSON.stringify({email,password:pw})}); return r.ok ? (await r.json()).token : null; };
const admin = await login('admin@enhance.local','Enhance2026!');
const list = await (await fetch('http://127.0.0.1:5080/api/admin/properties?pageSize=1',{headers:{Authorization:'Bearer '+admin,'X-Tenant':'enhance'}})).json();
const unit = (list.items||list)[0];
oneItem = { id: unit.id, slug: unit.slug, title: unit.title, type: unit.type, status: unit.status, price: unit.price, currency: unit.currency, city: unit.city, district: unit.district, bedrooms: unit.bedrooms, bathrooms: unit.bathrooms, areaSqm: unit.areaSqm, coverUrl: unit.coverUrl ?? null };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out = {};
for (const lang of ['en','ar']) {
  await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
  await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','${lang}'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
  await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  await send('Page.navigate',{url:'http://localhost:4200/properties'}); await sleep(3500);
  out[lang] = await ev(`document.querySelector('.results')?.textContent?.trim() || document.body.innerText.replace(/\\s+/g,' ').slice(0,140)`);
  await shot(`/downloads/copy-found-one-${lang}.png`);
  await send('Fetch.disable');
}
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
