'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2]||'staging');
const address='So11111111111111111111111111111111111111112';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'/usr/bin/chromium'});
 try{
  for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.clock.install();
   const origin='https://scanner.invalid';
   let requests=0,beacons=0;
   await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.hostname==='static.cloudflareinsights.com'){beacons++;return r.fulfill({contentType:'text/javascript',body:''});}
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/api/public/market'){
     requests++;
     if(requests===1)return r.fulfill({status:429,headers:{'Retry-After':'60'},json:{status:'RETRY_LATER'}});
     return r.fulfill({json:{status:'OBSERVED',identity:{chain:'solana',token:address,pool:'2'.repeat(44)},
      token:{name:'Fixture',symbol:'TEST'},market:{liquidity_usd:1370800.72,price_usd:0.00004123},scope:'PUBLIC_MARKET_ONLY',source:'fixture',
      observed_at_utc:await page.evaluate(()=>new Date(Date.now()-1000).toISOString()),pvi_status:'NOT_ISSUED',
      security_clearance:false,transaction_authorized:false,notification_enabled:false}});
    }
    const file=url.pathname.slice(1)||'index.html';
    if(!['index.html','app.js','public-scanner.js','config.js','styles.css'].includes(file))return r.abort();
    return r.fulfill({path:path.join(dir,file)});
   });
   await page.goto(origin+'/');
   await page.fill('#address',address);
   await page.click('#searchBtn');
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('cooling'));
   await page.click('#searchBtn');
   assert.equal(requests,1);
   await page.clock.fastForward(61000);
   await page.waitForFunction(()=>!document.querySelector('#result').hidden);
   assert.equal(requests,2);
   assert.equal(await page.innerText('#liquidity'),'$1,370,800.72');
   assert.equal(await page.innerText('#price'),'$0.00004123');
   await page.clock.fastForward(66000);
   await page.waitForFunction(()=>document.querySelector('#liveResearchStatus').textContent.includes('ended'));
   await page.clock.fastForward(600000);
   assert.equal(requests,3);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(beacons,fs.readFileSync(path.join(dir,'index.html'),'utf8').includes('cloudflareinsights.com')?1:0);
   console.log(width,'cooldown, bounded refresh, expiry and layout passed',requests,beacons);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
