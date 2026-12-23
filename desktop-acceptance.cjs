'use strict';
// Run only from the revision- and expiry-gated TEST deployment smoke check.
async function desktop({address,pool,password,revision,port}){
 const publicOrigin='https://ai-meme-radar-research-gateway-test.onrender.com';
 const local='http://127.0.0.1:'+port;
 let stage='import',browser;
 try{
  const chromium=(await import('@sparticuz/chromium')).default;
  stage='launch';
  chromium.setGraphicsMode=false;
  browser=await require('playwright-core').chromium.launch({
   executablePath:await chromium.executablePath(),args:chromium.args,timeout:25000,
   env:{HOME:'/tmp',PATH:process.env.PATH,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH||''}});
  let origin=local;
  if(revision){
   stage='health';
   for(let i=0;i<6;i++){
    const health=await fetch(publicOrigin+'/healthz',{redirect:'error',signal:AbortSignal.timeout(4000)})
     .then(r=>r.json()).catch(()=>null);
    if(health?.revision===revision){origin=publicOrigin;break;}
    await new Promise(resolve=>setTimeout(resolve,4000));
   }
  }
  const context=await browser.newContext({viewport:{width:1440,height:900},httpCredentials:{origin,username:'reviewer',password}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const assets=new Set();
  page.on('response',r=>{
   const path=new URL(r.url()).pathname;
   if(r.ok()&&r.headers()['cache-control']==='no-store'&&r.headers()['x-radar-gateway-revision']===(revision||'local'))assets.add(path);
  });
  const query=new URLSearchParams({source:'saved',chain:'solana',address,pool});
  for(const name of ['research','terminal','holders','wallet','passport']){
   stage=name+'/navigation';
   const path=name==='research'?'/research.html':'/frontend-v4-review/pages/'+name+'.html';
   const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/radar/holder-history',{timeout:24000}).catch(()=>null);
   await page.goto(origin+path+(name==='research'?'':'?'+query),{waitUntil:'domcontentloaded'});
   if(name==='research'){
    await page.fill('#address',address);
    await page.click('#searchBtn');
   }
   stage=name+'/api';
   const r=await response;
   const data=await r?.json().catch(()=>null);
   stage=name+'/'+(r?.status()||'absent')+'/'+(data?.status||'unknown');
   const box=page.locator('#mintLedger');
   const metrics=box.locator('.holder-metrics');
   await metrics.waitFor();
   const views=[];
   if(name==='research')for(const tab of ['overview','wallet-dna','passport','holders']){
    await page.click('#research-tab-'+tab);
    await metrics.waitFor();
    views.push(tab);
   }
   stage=name+'/table';
   await box.locator('summary').click();
   await box.locator('tbody tr').first().waitFor();
   const first=await box.locator('tbody tr').first().locator('td').allTextContents();
   const values=await metrics.locator('strong').allTextContents();
   const baseline=await box.locator('.finalized-holders p').allTextContents();
   const second=await box.locator('tbody tr').nth(1).locator('td').allTextContents();
   const rows=new Set(),sizes=[];
   let total=0n;

   for(let i=0;i<13;i++){
    const owners=await box.locator('tbody button').allTextContents();
    sizes.push(owners.length);
    for(const owner of owners)rows.add(owner);
    for(const raw of await box.locator('tbody td:nth-child(2)').allTextContents())total+=BigInt(raw);
    const next=box.getByRole('button',{name:'Next owners'});
    if(await next.isDisabled())break;
    await next.click();
   }
   await box.getByLabel('Jump to owner',{exact:true}).selectOption('1');
   const returned=await box.locator('tbody button[aria-pressed=true]').textContent();
   if(name==='research')console.info('V4_OWNER_AUDIT',JSON.stringify({revision,public:origin===publicOrigin,sizes,total:String(total),unique:rows.size,second,returned:returned===second[0]}));
   if(name==='research'||name==='passport'){
    stage=name+'/passport';
    if(name==='research')await page.click('#research-tab-passport');
    const dossier=page.locator('#savedHistoryResults .selected-passport').first();
    await dossier.locator('.passport-context .holder-metrics').waitFor();
    await page.locator('#savedHistoryResults .cached-research [aria-busy="false"]').first().waitFor({state:'attached',timeout:12000}).catch(()=>{});
    const buttons=dossier.locator('.passport-metrics button');
    const count=await buttons.count();
    for(let i=0;i<count;i++){
     const button=buttons.nth(i);
     const metric=await button.getAttribute('data-metric');
     await button.click();
     const reading=dossier.locator('.passport-reading');
     await reading.waitFor();
     console.info('V4_PASSPORT_METRIC',JSON.stringify({name,public:origin===publicOrigin,revision,metric,
      selected:await button.getAttribute('aria-pressed'),text:(await reading.innerText()).slice(0,550)}));
    }
    const position=await dossier.boundingBox(),ledger=await box.boundingBox();
    console.info('V4_PASSPORT_STATUS',JSON.stringify({name,count,aboveLedger:position.y<ledger.y,
     pvi:await dossier.locator(':scope > strong').first().innerText(),dna:await dossier.locator('.passport-dna summary').innerText(),
     concentration:await dossier.locator('.holder-metrics strong').allTextContents()}));
    if(name==='research'){
     stage='research/reserves';
     await page.click('#research-tab-liquidity');
     const indicator=page.locator('.selected-pool-indicator').first();
     const region=page.getByRole('region',{name:'Saved pool reserve workspace',exact:true});
     await region.waitFor({timeout:8000}).catch(()=>{});
     console.info('V4_POOL_STATUS',JSON.stringify({revision,public:origin===publicOrigin,
      selected:await indicator.isVisible()?await indicator.innerText():null,
      selectorVisible:await page.locator('#savedPoolSelect').isVisible(),
      reserveVisible:await region.isVisible(),
      samples:(await page.locator('#savedHistoryResults .saved-market-rows li').allTextContents())
       .filter(t=>t.includes(' · Mint ')&&t.includes(' · Slot ')).slice(0,4)}));
     await page.click('#research-tab-risk');
     const risk=page.locator('#savedHistoryResults .saved-risk-inspector .passport-context').first();
     await risk.waitFor();
     console.info('V4_RISK_STATUS',JSON.stringify({dna:await risk.locator('.passport-dna summary').innerText(),
      values:await risk.locator('.holder-metrics strong').allTextContents()}));
    }
   }
   const files=[path,'/holder-distribution.js','/saved-history-search.js','/cached-history.js','/api/radar/holder-history'];
   console.info('V4_DESKTOP',JSON.stringify({name,public:origin===publicOrigin,revision,views,
    missingAssets:files.filter(file=>!assets.has(file)),api:r?.status(),backend:data?.diagnostic?.backend_revision,
    values,baseline:baseline.slice(0,2),wallets:rows.size,firstBalance:first[1],firstShare:first[2]}));
  }
 }catch(error){console.warn('V4_DESKTOP held',stage,error.name,error.code||'');}
 finally{await browser?.close();}
}
module.exports={desktop};
