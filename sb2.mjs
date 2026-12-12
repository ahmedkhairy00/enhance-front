import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9729;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1000','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
const real = await (await fetch('http://127.0.0.1:5080/api/content/site?lang=en',{headers:{'X-Tenant':'enhance'}})).json();
real.pages = (real.pages ?? []).filter(p => p.slug !== 'offering');
ws.addEventListener('message', async e => { const m=JSON.parse(e.data);
  if (m.method==='Fetch.requestPaused') {
    const { requestId, request } = m.params;
    if (/\/api\/content\/site/.test(request.url)) {
      const body = Buffer.from(JSON.stringify(real)).toString('base64');
      await send('Fetch.fulfillRequest',{requestId, responseCode:200, responseHeaders:[{name:'Content-Type',value:'application/json'}], body});
      return;
    }
    await send('Fetch.continueRequest',{requestId}); return;
  }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,250)}; return r.result?.value; };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:4200/'}); await sleep(1000);
await ev(`localStorage.setItem('enhance.tenant','enhance'); localStorage.setItem('enhance.lang','en'); localStorage.setItem('enhance.lang.chosen','1'); localStorage.removeItem('enhance.token'); true`);
await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
await send('Page.navigate',{url:'http://localhost:4200/s/enhance/offering'}); await sleep(5000);
const out = { workspace: { path: await ev(`location.pathname`), h1: await ev(`document.querySelector('h1')?.textContent?.trim()||null`) } };
await send('Page.navigate',{url:'http://localhost:4200/offering'}); await sleep(4000);
out.platform = { path: await ev(`location.pathname`), h1: await ev(`document.querySelector('h1')?.textContent?.trim()||null`), bodyLen: await ev(`document.body.innerText.replace(/\\s+/g,' ').length`) };
console.log(JSON.stringify(out,null,1));
ws.close(); chrome.kill();
