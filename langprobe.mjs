import { chromium } from 'playwright';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage();
for (const [url,pre] of [['/',null],['/ar','ar'],['/ar/',null],['/','ar']]) {
  if (pre) await p.addInitScript(l=>localStorage.setItem('enhance.lang',l), pre);
  await p.goto('http://localhost:4200'+url,{waitUntil:'networkidle'}); await p.waitForTimeout(600);
  const o=await p.evaluate(()=>({url:location.pathname,dir:document.documentElement.dir,lang:document.documentElement.lang,h1:document.querySelector('h1')?.textContent?.trim().slice(0,50),sel:document.querySelector('header select')?.value||null,ls:localStorage.getItem('enhance.lang')}));
  console.log(JSON.stringify(o));
}
await b.close();
