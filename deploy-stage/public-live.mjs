import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const origin='https://www.aimemeradar.com';
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:890},isMobile:width===390,hasTouch:width===390});
  let beacon=false;
  await page.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.hostname==='static.cloudflareinsights.com')beacon=true;
   return url.origin===origin?r.continue():r.abort();
  });
  const result=await page.goto(origin,{waitUntil:'domcontentloaded'});
  assert.equal(result.status(),200);
  assert.match(await page.innerText('h1'),/Research Before Risk/);
  await page.click('.hero-grid a.btn-primary');
  await page.waitForURL(origin+'/pages/terminal');
  assert.equal(await page.locator('#address:visible').count(),1);
  assert.equal(await page.locator('select:visible').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(beacon);
  console.log('::notice::Live V4 homepage to terminal passed '+width+'px. Beacon requested and intercepted to avoid artificial page views.');
  await page.close();
 }
}finally{await browser.close()}
