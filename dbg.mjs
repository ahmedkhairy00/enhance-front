import { chromium } from 'playwright';
const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(600);
console.log(await p.evaluate(()=>{
  const a=[...document.querySelectorAll('a')].find(e=>/Talk to us/.test(e.textContent||''));
  const kid=a.firstElementChild; const cs=getComputedStyle(kid);
  return JSON.stringify({html:a.outerHTML.slice(0,220), kidTag:kid.tagName, kidClass:kid.className, display:cs.display, pad:cs.paddingInline, bg:cs.backgroundColor, attrs:[...kid.attributes].map(x=>x.name).join(',')});
}));
await b.close();
