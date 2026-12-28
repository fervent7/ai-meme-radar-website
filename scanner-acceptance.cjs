'use strict';
const mint='So11111111111111111111111111111111111111112';
async function check(browser,origin,password){
 for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,httpCredentials:{origin,username:'reviewer',password}});
  try{
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();
   await page.goto(origin+'/scanner-review/index.html');
   await page.fill('#address',mint);
   const response=page.waitForResponse(r=>r.url().startsWith(origin+'/api/public/market?'));
   await page.click('#searchBtn');
   const res=await response;
   if(!res.ok()){console.warn('SCANNER_TEST market',res.status());return false;}
   await page.waitForSelector('#result',{timeout:5000});
   const valid=await page.evaluate(m=>document.querySelector('#identity').innerText.includes('solana · Token '+m+' · Pool ') &&
     /Provider-reported · .*Z/.test(document.querySelector('#source').innerText) &&
     document.documentElement.scrollWidth<=innerWidth,mint);
   console.info('SCANNER_TEST',width,valid?'PASS':'HELD');
   if(!valid)return false;
  }finally{await context.close();}
 }
 return true;
}
async function run(server,e){
 const remaining=Number(e.SCANNER_TEST_UNTIL)-Date.now()/1000;
 if(e.RENDER_SERVICE_NAME!=='ai-meme-radar-research-gateway-test'||e.RADAR_PUBLIC_MARKET_GATEWAY_ENABLED!=='1'||
    !/^[a-f0-9]{40}$/.test(e.RENDER_GIT_COMMIT)||e.SCANNER_TEST_REVISION!==e.RENDER_GIT_COMMIT||
    !(remaining>0&&remaining<1800))return;
 let browser,stage='auth';
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  if((await fetch(origin+'/api/public/market',{redirect:'manual'})).status!==401)throw Error();
  stage='launch';
  const chromium=(await import('@sparticuz/chromium')).default;
  chromium.setGraphicsMode=false;
  browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
    args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});
  stage='render';
  await check(browser,origin,e.RADAR_WEBSITE_TEST_PASSWORD);
 }catch{console.warn('SCANNER_TEST HELD',stage);}
 finally{if(browser)await browser.close();}
}
module.exports={run,check};
