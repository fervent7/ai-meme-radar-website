import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=process.env.PUBLIC_BUILD?'public-v4':'scanner-static';
const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'});
try{
for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:860},isMobile:width===390,hasTouch:width===390});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='static.cloudflareinsights.com')return route.abort();
  const file=root+(u.pathname==='/'?'/index.html':u.pathname);
  if(u.hostname!=='layout.invalid'||!fs.existsSync(file)){errors.push(u.pathname);return route.abort();}
  return route.fulfill({path:file});
 });
 for(const path of ['/',...fs.readdirSync(root+'/pages').map(f=>'/pages/'+f)]){
  await page.goto('https://layout.invalid'+path);
  assert.equal(await page.locator('h1').count(),1,path);
  assert.equal(await page.locator('.main-nav a').count(),7);
  const size=await page.evaluate(()=>document.documentElement.scrollWidth);
  console.log(path,width,size);
  assert.ok(size<=width+1,path);
  if(width===390)await page.click('.mobile-toggle',{timeout:2000});
  assert.ok(await page.locator('#mainNav').isVisible());
  if(path==='/')assert.match(await page.innerText('h1'),/Research Before Risk/i);
  if(path.endsWith('terminal.html')){
   assert.equal(await page.locator('input:visible').count(),1);
   assert.equal(await page.locator('select:visible').count(),0);
  }
  assert.deepEqual(errors,[]);
 }
 await page.close();
}
}finally{await browser.close()}
