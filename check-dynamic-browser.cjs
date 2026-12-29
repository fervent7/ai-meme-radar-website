'use strict';
// Local fixtures only. Provider acceptance uses the separately gated TEST probe.
const mod=n=>require('./'+n);
const mint='So11111111111111111111111111111111111111112';
let attempts=0;
const s=mod('website-test-server.cjs').testServer({password:'fixture',radarKey:'other',dynamic:true,
 publicMarketGateway:(req,res,url,json)=>json(200,{identity:{chain:'solana',token:mint,pool:'fixture'},token:{name:'Example',symbol:'S'},source:'fixture',observed_at_utc:new Date().toISOString(),market:{liquidity_usd:88},status:'OBSERVED'}),
 request:async(url,o)=>String(url).includes('intelligence')?++attempts===2?Response.json({...JSON.parse(o.body),status:'RETRY_LATER',cached:true,pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false,security_clearance:false}):attempts===1?Response.json({status:'UNAVAILABLE'},{status:503}):Response.json({...JSON.parse(o.body),status:'PARTIAL',coverage:{first_page:1,last_page:3,accounts_read:3000,next_page:4},pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false,security_clearance:false}):Response.json({status:'UNAVAILABLE'},{status:503})});
s.listen(0,'127.0.0.1',async()=>{
 const b=await mod('node_modules/playwright-core').chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'/usr/bin/chromium'});
 try{
 for(const width of [390,1440]){
 const page=await b.newPage({viewport:{width,height:900},httpCredentials:{username:'reviewer',password:'fixture'}});
 page.setDefaultTimeout(7500);
 page.on('pageerror',e=>{console.error(e.message.slice(0,100));process.exitCode=1;});
 for(const view of ['terminal','passport','holders','wallet','risk','liquidity','pvi','monitor']){
 await page.goto('http://127.0.0.1:'+s.address().port+'/frontend-v4-review/pages/'+view+'.html');
 const before=attempts;
 if(!before)page.on('request',req=>{
  if(attempts===2&&req.url().endsWith('/api/radar/intelligence')&&req.postDataJSON().phase!=='latest')throw Error('repeated collection');
 });
 let scans=0;page.on('request',req=>{if(req.url().endsWith('/api/radar/token-scan'))scans++;});
 await page.fill('#address',mint);
 if(width===390)await page.press('#address','Enter');
 if(await page.locator('#walletPool:visible,#network:visible').count())throw Error('duplicate scope inputs');
 await page.locator('#dynamicResearch [data-state=PARTIAL]').waitFor();
 if(await page.locator('#mintLedger').count()!==1)throw Error('missing mint lookup '+view);
 if(scans!==1||await page.locator('#scanToken:visible').count())throw Error('unified scan '+scans);
 if(attempts!==before+(before===0?3:1))throw Error('duplicate acquisition');
 if(['terminal','passport','pvi'].includes(view)){
 await page.locator('#dynamicResearch .selected-passport').waitFor({state:'attached'});
 if(await page.locator('#dynamicResearch .selected-passport [data-metric]').count()!==7)throw Error('metric count');
 if(!(await page.locator('#dynamicResearch .passport-reading').textContent()).includes('88'))throw Error('report');
 }
 if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))throw Error(view+' overflows at '+width);
 if(view==='terminal'){
  const reads=[];
  const track=r=>{if(r.url().endsWith('/api/radar/intelligence'))reads.push(r.postDataJSON());};
  page.on('request',track);
  await page.locator('a[href="wallet.html"]').first().evaluate(a=>a.click());
  await page.waitForURL('**/wallet.html');
  await page.locator('#dynamicResearch [data-state=PARTIAL]').waitFor();
  page.off('request',track);
  if(reads.length!==1||reads[0].phase!=='latest'||reads[0].address!==mint||scans!==1||page.url().includes(mint))throw Error('context isolation');
 }
 console.log('Fixture passed',view,width);
 }
 await page.close();
 }
 }finally{await b.close();s.close();}
});
