'use strict';
const assert=require('node:assert/strict');
const {testServer}=require('./website-test-server.cjs');
const mint='So11111111111111111111111111111111111111112';
const s=testServer({password:'fixture',radarKey:'other',dynamic:true,request:async()=>Response.json({status:'UNAVAILABLE'},{status:503})});
s.listen(0,'127.0.0.1',async()=>{
 const base='http://127.0.0.1:'+s.address().port;
 const browser=await require('playwright-core').chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'/usr/bin/chromium'});
 try{
  assert.equal((await fetch(base+'/staging/')).status,401);
  for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:890},httpCredentials:{username:'reviewer',password:'fixture'}});
   page.setDefaultTimeout(6000);
   const external=[],errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(external.push(r.request().url()),r.abort()));
   const res=await page.goto(base+'/staging/');
   assert.match(res.headers()['x-robots-tag'],/noindex/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(external,[]);
   assert.equal(await page.evaluate(async()=> (await fetch('/staging/config.js')).status),404);
   await page.fill('#address',mint);
   const pending=page.waitForRequest(r=>r.url().endsWith('/api/radar/intelligence')&&r.method()==='POST');
   await page.click('#open-intelligence');
   const body=(await pending).postDataJSON();
   assert.equal(body.address,mint);assert.equal(body.chain,'solana');assert.notEqual(body.phase,'latest');
   assert.equal(page.url(),base+'/frontend-v4-review/pages/terminal.html');
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('radar.staging.next.v1')),null);
   assert.deepEqual(errors,[]);await page.close();
   console.log(width,'protected scanner handoff OK');
  }
 }finally{await browser.close();s.closeAllConnections();s.close();}
});
