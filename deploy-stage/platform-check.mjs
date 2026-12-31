import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'});
const origin='https://layout.invalid';
try{
 for(const width of [390,768,1440]){
  const p=await browser.newPage({viewport:{width,height:868}});
  const errors=[];let calls=0;
  p.on('pageerror',e=>errors.push(e.message));
  const token='0x'+'1'.repeat(40);
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/api/public/market'){
    calls++;
    if(calls===1)return r.abort();
    return r.fulfill({json:{status:'OBSERVED',identity:{chain:'base',token,pool:'0x'+'2'.repeat(40)},scope:'PUBLIC_MARKET_ONLY',security_clearance:false,pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false,token:{name:'Offline fixture',symbol:'TEST'},source:'fixture',market:{buys_5m:2},observed_at_utc:new Date().toISOString()}});
   }
   const file='public-v4'+u.pathname+(u.pathname.startsWith('/pages/')?'.html':'');
   if(!fs.existsSync(file)){errors.push(file);return r.abort()}
   return r.fulfill({path:file});
  });
  await p.goto(origin+'/pages/terminal');
  await p.fill('#address',token);
  await p.click('#searchBtn');
  await p.waitForSelector('#retry:visible',{timeout:3000});
  assert.match(await p.innerText('#status'),/Disconnected/);
  assert.match(await p.innerText('#liveResearchStatus'),/paused/);
  await p.click('#retry');
  await p.waitForSelector('#result:visible',{timeout:3000});
  assert.equal(await p.innerText('#liquidity'),'Unavailable');
  await p.click('#recent');
  assert.equal(await p.locator('#records details').count(),1);
  await p.click('a[href="/pages/intelligence#token-passport"] >> text=Passport evidence');
  await p.waitForSelector('#dossier p',{timeout:4000});
  assert.match(await p.innerText('#dossier'),/PVI unissued/);
  assert.equal(await p.locator('.report-note').count(),7);
  assert.match(await p.innerText('#buyers'),/Buys 2 .*sells Unavailable/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(calls,2);assert.deepEqual(errors,[]);
  console.log('Offline recovery, partial report, history and Passport',width);
  await p.close();
 }
}finally{await browser.close()}
