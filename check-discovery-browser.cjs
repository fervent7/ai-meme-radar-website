'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {testServer}=require('./website-test-server.cjs');
const {once}=require('node:events');
(async()=>{
 const address='0x'+'b'.repeat(40);
 const row={chain:'base',address,symbol:'FIXTURE',name:'Offline',liquidity_usd:999};
 const server=testServer({dynamic:true,password:'website-fixture',radarKey:'backend-fixture',revision:'a'.repeat(40),
  request:async url=>new URL(url).pathname==='/api/research/snapshot'?Response.json({status:'READY',tokens:[row,row],
   scan_completed_at_utc:new Date().toISOString(),stale_after_seconds:30,stale:false}):new Response('',{status:503})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 let browser;
 try{
  browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'});
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({httpCredentials:{username:'reviewer',password:'website-fixture'}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  assert.equal((await fetch(origin+'/platform/')).status,401);
  for(const width of [1440,768,390]){
   await page.setViewportSize({width,height:900});
   const home=await page.goto(origin+'/platform/');
   assert.equal(home.status(),200);
   assert.match(home.headers()['x-robots-tag'],/noindex/);
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.images].every(img=>img.loading==='lazy'||img.naturalWidth>0)));
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/gateway-'+width+'.png'});
  }
  let attempts=0;
  await page.route(origin+'/api/radar/snapshot',route=>++attempts===1?
    route.fulfill({status:504,json:{status:'BACKEND_TIMEOUT'}}):route.fallback());
  await page.fill('#address',address);
  await page.click('#scan button');
  await page.waitForURL(origin+'/frontend-v4-review/pages/terminal.html',{timeout:5000});
  assert.equal(await page.inputValue('#address'),address);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('radar.staging.next.v1')),null);
  await page.waitForSelector('#radarRows button:has-text("Research")',{timeout:16000});
  assert.equal(attempts,2);
  assert.equal(await page.locator('#radarRows button:has-text("Research")').count(),1);
  assert.doesNotMatch(await page.innerText('#radarRows'),/999/);
  await page.click('[data-v4-action="chain-SOL"]');
  assert.doesNotMatch(await page.innerText('#radarRows'),/FIXTURE/);
  await page.click('[data-v4-action="chain-BASE"]');
  await page.click('#radarRows button:has-text("Research")',{timeout:3000});
  assert.equal(await page.inputValue('#address'),address);
  assert.deepEqual(errors,[]);
  console.log('Authenticated fixture passed discovery, deduplication, filter and research handoff');
 }finally{await browser?.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
