'use strict';
const mint='So11111111111111111111111111111111111111112';
async function check(browser,origin,password,stageMint,chain='solana'){
 const selected=stageMint||mint;
 for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,httpCredentials:{origin,username:'reviewer',password}});
  try{
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();
   await page.goto(origin+(stageMint?'/staging/':'/scanner-review/index.html'));
   await page.fill('#address',selected);
   const response=page.waitForResponse(r=>r.url().startsWith(origin+'/api/public/market?'));
   await page.click('#searchBtn');
   const res=await response;
   if(!res.ok()){console.warn('SCANNER_TEST market',res.status());return false;}
   await page.waitForSelector('#result',{timeout:5000});
   const valid=await page.evaluate(([m,c])=>document.querySelector('#identity').innerText.includes(c+' · Token '+m+' · Pool ') &&
     /Provider-reported · .*Z/.test(document.querySelector('#source').innerText) &&
     document.documentElement.scrollWidth<=innerWidth,[selected,chain]);
   if(stageMint&&valid){
    const data=await res.json();
    if(data.identity.chain!==chain||data.identity.token!==selected||data.scope!=='PUBLIC_MARKET_ONLY'||data.security_clearance!==false||
       data.notification_enabled!==false||data.transaction_authorized!==false||data.pvi_status!=='NOT_ISSUED')return false;
    const amount=data.market.liquidity_usd;
    if(!Number.isFinite(amount)||amount<1||
       await page.locator('#liquidity').innerText()!==amount.toLocaleString('en-US',{style:'currency',currency:'USD'}))
      throw Error('LIQUIDITY_RENDER');
    console.info('SCANNER_STAGE_BROWSER',width,data.identity.chain,data.identity.pool,data.response_mode,
      data.observed_at_utc,data.market.liquidity_usd,await page.locator('#liquidity').innerText());
   }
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
  const valid=require('./unified-search.js').valid;
  const targets=['solana','base','ethereum','bsc'].map(chain=>[chain,e[chain==='solana'?'SCANNER_STAGE_MINT':'SCANNER_STAGE_'+chain.toUpperCase()]])
   .filter(([,address])=>address);
  if(!targets.length)await check(browser,origin,e.RADAR_WEBSITE_TEST_PASSWORD);
  for(const [i,[chain,address]] of targets.entries()){
   if(!valid(chain,address))throw Error('INVALID_STAGE_TARGET');
   if(i)await new Promise(resolve=>setTimeout(resolve,35000));
   if(Date.now()/1000+40>=Number(e.SCANNER_TEST_UNTIL))break;
   try{
    const ok=await check(browser,origin,e.RADAR_WEBSITE_TEST_PASSWORD,address,chain);
    if(!ok)console.warn('SCANNER_TEST held',chain);
   }catch{console.warn('SCANNER_TEST failed',chain);}
  }
  if(e.LEDGER_TEST_REVISION===e.RENDER_GIT_COMMIT)await verifyLedgers(browser,origin,e.RADAR_WEBSITE_TEST_PASSWORD);
 }catch{console.warn('SCANNER_TEST HELD',stage);}
 finally{if(browser)await browser.close();}
}
module.exports={run,check};

async function verifyLedgers(browser,origin,password){
 const {finalizedSummary}=require('./holder-distribution.js');
 const context=await browser.newContext({httpCredentials:{origin,username:'reviewer',password}});
 try{
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  for(const address of ['8nMK6kk3cZzcZwz6eMP3W5bqRHnEeBPnmspPf9CXimVt','22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh']){
   const page=await context.newPage();
   let stage='open';
   try{
    await page.goto(origin+'/frontend-v4-review/pages/holders.html');
    await page.getByLabel('Token address').fill(address);
    stage='ledger';
    const pending=page.waitForResponse(r=>r.url().includes('/api/radar/holder-history?')&&r.url().includes(address)&&r.status()!==401);
    await page.getByRole('button',{name:'Find saved pools'}).click();
    const response=await pending;
    const history=await response.json();
    const s=history.token_address===address&&finalizedSummary(history.holders||[]);
    if(!s){console.warn('SCANNER_TEST ledger held',address,response.status());continue;}
    const owners=history.holders.find(h=>h.slot===s.slot).owner_distribution.owners;
    console.info('SCANNER_TEST ledger',address,s.slot,s.baseline,s.count,s.top,s.pool,s.blockTime);
    stage='pagination';
    const grid=page.locator('#mintLedger .holder-distribution-workspace');
    const next=grid.getByRole('button',{name:'Next owners'});
    await grid.locator('tbody tr').first().waitFor({state:'attached',timeout:6000});
    if(!await grid.isVisible())await page.locator('#mintLedger details > summary').filter({hasText:'Inspect '+s.count+' wallets'}).click();
    let seen=0;
    for(let i=0;i<13;i++){
     const rows=await grid.locator('tbody tr').allTextContents();
     if(!rows.length||rows.length>20)throw Error();
     for(const row of rows){
      const o=owners[seen++];
      if(!row.includes(o.owner)||!row.includes(o.balance_raw))throw Error();
     }
     if(await next.isDisabled())break;
     await next.click();
    }
    if(seen!==s.count||seen!==owners.length)throw Error();
    console.info('SCANNER_TEST pagination PASS',s.slot,seen);
   }catch{console.warn('SCANNER_TEST ledger HELD',address,stage);}
   finally{await page.close();}
  }
 }finally{await context.close();}
}
