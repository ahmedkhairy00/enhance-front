import { chromeBinary } from '/tmp/ef/scripts/lib/chrome.mjs';
import { spawn } from 'node:child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9631;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map(); const errs=[]; const navs=[]; const fails=[];
ws.addEventListener('message', e => { const m=JSON.parse(e.data);
  if (m.method==='Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0,260));
  if (m.method==='Runtime.consoleAPICalled' && m.params.type==='error') errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' ').slice(0,200));
  if (m.method==='Network.loadingFailed') fails.push(m.params.errorText+' '+(m.params.blockedReason||''));
  if (m.method==='Page.frameNavigated' && !m.params.frame.parentId) navs.push(m.params.frame.url);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(m,p={})=>{const i=++id; ws.send(JSON.stringify({id:i,method:m,params:p})); return new Promise((res,rej)=>pending.set(i,x=>x.error?rej(new Error(JSON.stringify(x.error))):res(x.result)));};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const ev = async x => { const r = await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true}); if (r.exceptionDetails) return {__err:JSON.stringify(r.exceptionDetails).slice(0,200)}; return r.result?.value; };
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
const out = {};
for (const path of ['/signin','/admin/login','/admin/backoffice','/s/marina-crest-realty/projects']) {
  navs.length=0; errs.length=0; fails.length=0;
  await send('Page.navigate',{url:'https://enhance-front.vercel.app'+path}); await sleep(6000);
  out[path] = {
    finalUrl: await ev(`location.href`),
    pathname: await ev(`location.pathname`),
    h1: await ev(`document.querySelector('h1')?.textContent?.trim()||null`),
    bodyStart: await ev(`document.body.innerText.replace(/\\s+/g,' ').slice(0,120)`),
    navs: navs.slice(), errs: errs.slice(0,3), fails: fails.slice(0,3),
    hasAppRoot: await ev(`!!document.querySelector('app-root, nx-admin-shell, .lead, .hero')`)
  };
}
console.log(JSON.stringify(out,null,1).slice(0,4000));
ws.close(); chrome.kill();
