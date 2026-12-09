import { chromeBinary } from './lib/chrome.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9393;
const chrome = spawn(chromeBinary(), ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1440,1200','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
for (let i=0;i<40;i++){ try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(500); } }
const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id=0; const pending=new Map();
ws.addEventListener('message', e => { const m=JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send=(method,params={})=>{const i=++id; ws.send(JSON.stringify({id:i,method,params})); return new Promise((res,rej)=>pending.set(i,m=>m.error?rej(new Error(JSON.stringify(m.error))):res(m.result)));};
await send('Page.enable'); await send('Runtime.enable');
const ev = async expression => (await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result?.value;
await send('Page.navigate',{url:'https://enhance-front.vercel.app/properties/hacienda-bay-chalet'});
await sleep(4000);
const info = await ev(`(()=>{
  const bgs=[...document.querySelectorAll('*')].map(el=>getComputedStyle(el).backgroundImage).filter(v=>v&&v!=='none'&&v.includes('url('));
  const imgs=[...document.querySelectorAll('img')].map(i=>i.currentSrc||i.getAttribute('src'));
  return {bgs:[...new Set(bgs)], imgs, heroHtml:(document.querySelector('.detail__media, .property__media, .gallery, main')?.className)||null, gallery:document.querySelectorAll('.gallery img, .detail__media img').length};
})()`);
console.log(JSON.stringify(info).slice(0,1200));
const png = await send('Page.captureScreenshot',{format:'png'});
writeFileSync('/downloads/detail-nomedia.png', Buffer.from(png.data,'base64'));
ws.close(); chrome.kill();
