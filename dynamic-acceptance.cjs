'use strict';
// Temporary browser inputs only. They are never used by the research services.
const M=require('./unified-search.js');
async function walkEvidence(page,origin,result){
 const path='/frontend-v4-review/pages/';
 const views=['wallet','holders','liquidity','risk','passport','pvi','monitor'];
 for(const view of views){
  const read=page.waitForResponse(r=>r.url()===origin+'/api/radar/intelligence'&&r.ok()&&
   r.request().postDataJSON().phase==='latest',{timeout:30000});
  await page.locator('a[href="'+view+'.html"]').first().evaluate(a=>a.click());
  const saved=await (await read).json();
  const box=page.locator('#dynamicResearch');
  await box.locator('[data-state=FINALIZED]').waitFor({timeout:20000});
  await page.locator('#mintLedger[data-ready=true]').waitFor({state:'attached',timeout:30000});
  const summary=await page.evaluate(m=>window.RadarHolderDistribution.finalizedSummary(window.RadarMintHistory(m).holders),result.address);
  if(!saved.cached||saved.chain!=='solana'||saved.address!==result.address||saved.slot<result.slot||
     saved.slot!==summary.slot||saved.count!==summary.owners||saved.supply!==summary.supply||
     page.url()!==origin+path+view+'.html'||!(await box.innerText()).includes(String(saved.slot)))throw Error();
  if(['passport','pvi'].includes(view)){
   const controls=box.locator('.selected-passport [data-metric]');
   await controls.first().waitFor({state:'attached',timeout:15000});
   if(await controls.count()!==7)throw Error();
  }
  console.info('DYNAMIC_TEST navigation',view,saved.address,saved.slot,saved.count);
 }
}
async function exercise(browser,origin,password,inputs,follow=false,view="terminal",scheduled=false,walk=false,staging=false,width=390){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,httpCredentials:{origin,username:'reviewer',password}});
 try{
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  for(const [chain,address] of inputs){
   let stage='open';
   const page=await ctx.newPage();
   try{
    await page.goto(origin+(staging==='platform'?'/platform/':staging?'/staging/':'/frontend-v4-review/pages/'+view+'.html'));
    stage='address';
    const requests=[];
    page.on('response',r=>{if(r.url()===origin+'/api/radar/intelligence'&&r.status()!==401)requests.push(r);});
    await page.locator('#address').fill(address);
    if(staging){
     if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))throw Error();
     await page.locator(staging==='platform'?'#scan button':'#open-intelligence').click();
     await page.waitForURL(origin+'/frontend-v4-review/pages/terminal.html');
     if(await page.locator('#address').inputValue()!==address)throw Error();
     console.info('STAGING_TEST handoff',chain,width);
    }else if(!scheduled)await page.locator('#address').press('Enter');
    stage='automatic';
    await page.locator('#dynamicResearch [data-state]').or(page.locator('#dynamicResearch select:visible')).first().waitFor({state:'visible',timeout:scheduled?180000:85000});
    if(!requests.length&&chain!=='solana'){
     stage='ambiguity';
     await page.locator('#dynamicResearch select').selectOption(chain);
     await page.waitForSelector('#dynamicResearch [data-state]',{timeout:scheduled?180000:85000});
    }
    const success=requests.filter(r=>r.ok()&&!['latest_activity','activity'].includes(r.request().postDataJSON().phase)).at(-1);
    const result=await success.json();
    if(!scheduled)console.info('SUBMIT_TEST mobile',view,chain,result.status,result.pool||'-',requests.length,result.scheduled);
    if(result.chain!==chain||!M.same(chain,address,result.address))throw Error();
    const box=page.locator('#dynamicResearch');
    const text=await box.innerText();
    if(!await box.isVisible())throw Error();
    console.info('DYNAMIC_TEST result',chain,address,result.status,result.slot||result.block||'-',result.count??'-',result.cached?'cache':'request',result.accounts??'-',result.missing??'-');
    if(result.status==='PARTIAL'&&result.indexed_owners!==undefined){
     stage='indexed owners';
     if(!text.includes(result.indexed_owners.toLocaleString()+' distinct owner addresses')||
        !text.includes(result.positive_accounts.toLocaleString()+' positive token accounts')||
        !text.includes('Finalized holder count unavailable')||result.count!==undefined)throw Error();
     console.info('STAGING_TEST partial owners',result.first,result.last,result.distinct_accounts,
                  result.positive_accounts,result.indexed_owners,result.conflicts,result.duplicates);
    }
    if(scheduled&&view==='terminal')console.info('SCHEDULE_TEST admission',address,result.status,result.scheduled);
    if(result.status==='FINALIZED'){
     stage='holders';
     if(!text.includes(String(result.slot)))throw Error();
     await page.locator('#mintLedger .finalized-holders').waitFor({state:'attached',timeout:24000});
     const summary=await page.evaluate(m=>window.RadarHolderDistribution.finalizedSummary(window.RadarMintHistory(m).holders),address);
     if(summary.slot!==result.slot||summary.owners!==result.count||summary.supply!==result.supply)throw Error();
     console.info('DYNAMIC_TEST reconciled',summary.slot,summary.count,summary.top,summary.pool||'unverified',summary.blockTime);
     if(scheduled){
      stage='scheduled-'+view;
      const controls=box.locator('.selected-passport [data-metric]');
      if(['passport','pvi'].includes(view)){
       // Market and holder lookups finish independently of the initial holder paint.
       await controls.nth(6).waitFor({state:'attached',timeout:45000});
       for(const control of await controls.all()){
        await control.click({timeout:5000});
        if(await control.getAttribute('aria-pressed')!=='true')throw Error();
       }
      }
      const metrics=await controls.count();
      if(!result.scheduled||!await box.locator('[data-scheduled=true]').count()||
         (['passport','pvi'].includes(view)&&metrics!==7))throw Error();
      console.info('SCHEDULE_TEST verified',view,address,result.slot,result.count,metrics);
      return true;
     }
     stage='passport';
     const controls=box.locator('.selected-passport [data-metric]');
     await controls.first().waitFor({state:'attached',timeout:45000});
     if(await controls.count()!==7)throw Error();
     for(const button of await controls.all()){
      await button.evaluate(b=>b.click());
      if(await button.getAttribute('aria-pressed')!=='true')throw Error();
     }
     console.info('SUBMIT_TEST dossier',summary.slot,summary.baseline,summary.delta,summary.growth,
       summary.largest,summary.pool,summary.unknown,result.vaults?.length,7);
     if(walk){
      stage='navigation';
      await walkEvidence(page,origin,result);
      return true;
     }
     if(result.pool){
      stage='sample';
      await page.locator('#dynamicActivity[data-state=SAMPLED]').waitFor({state:'attached',timeout:185000});
      const sample=await requests.at(-1)?.json();
      console.info('DYNAMIC_TEST activity',sample?.status,sample?.matched,sample?.unresolved,sample?.events?.length,sample?.links?.length);
     }
    }else if(result.status==='CONTRACT'&&text.includes(result.supply)&&text.includes(String(result.block))){
     console.info('DYNAMIC_TEST contract',chain,result.block,result.decimals,result.source,result.observed,result.transfers?.length,result.balances?.length);
    }
    if(result.status==='CONTRACT'&&view==='terminal'&&!scheduled){
     stage='context';
     const destination={ethereum:'wallet',base:'holders',bsc:'passport'}[chain];
     const reply=page.waitForResponse(r=>r.url()===origin+'/api/radar/intelligence'&&r.ok()&&
       r.request().postDataJSON().phase==='latest',{timeout:45000});
     await page.locator('a[href="'+destination+'.html"]').first().evaluate(a=>a.click());
     const saved=await (await reply).json();
     await page.locator('#dynamicResearch [data-state=CONTRACT]').waitFor({timeout:15000});
     if(!saved.cached||saved.chain!==chain||saved.address!==result.address||saved.hash!==result.hash||
        !page.url().endsWith('/'+destination+'.html')||!(await box.innerText()).includes(saved.supply))throw Error();
     const progress=saved.history?.balanceProgress;
     if(progress&&progress.changed){
      if(progress.reconciled!==result.history?.balanceProgress?.reconciled||
         !(await box.innerText()).includes(progress.reconciled+' of '+progress.changed+' addresses'))throw Error();
      console.info('DYNAMIC_TEST balance progress',chain,progress.low,progress.high,progress.reconciled,progress.changed);
     }
     console.info('DYNAMIC_TEST context',chain,destination,saved.address,saved.block,progress?.reconciled??saved.history?.reconciliation?.checked??'unchecked');
    }
    if(follow&&chain==='solana'&&['PARTIAL','FINALIZED'].includes(result.status)){
     stage='follow';
     const next=await page.waitForResponse(r=>r.url()===origin+'/api/radar/intelligence'&&r.status()===200&&
      !r.request().postDataJSON().phase,{timeout:370000});
     const data=await next.json();
     if(data.address!==address||data.cached||data.status!==result.status)throw Error();
     if(data.status==='FINALIZED'&&data.slot>result.slot){
      await box.getByText('Finalized slot '+data.slot,{exact:false}).first().waitFor({timeout:15000});
      console.info('DYNAMIC_TEST subsequent',address,data.slot,data.count,data.observed);
     }else if(data.status==='PARTIAL'&&data.first===result.last+1){
      console.info('DYNAMIC_TEST continuation',data.first,data.last,data.accounts,data.missing);
     }else throw Error();
    }
   }catch{console.warn('DYNAMIC_TEST held',chain,stage);}
   finally{await page.close();}
  }
 }finally{await ctx.close();}
}
// Discovery hints only. Confirm absence in the authenticated ledger before submission.
async function evmCandidates(request,readSaved){
 const inputs=[];
 for(const [chain,quote] of [['ethereum','WETH'],['base','AERO'],['bsc','WBNB']]){
  try{
   const r=await request('https://api.dexscreener.com/latest/dex/search?q='+quote,
     {signal:AbortSignal.timeout(8000),redirect:'error'});
   if(r.status===429)break;
   if(!r.ok)continue;
   const pairs=(await r.json()).pairs;
   if(!Array.isArray(pairs)||pairs.length>50)continue;
   const candidates=new Set(pairs.filter(p=>p?.chainId===chain&&M.valid(chain,p?.baseToken?.address)&&
    M.valid(chain,p.pairAddress)&&Number.isFinite(p.liquidity?.usd)&&p.liquidity.usd>=10000&&
    p.txns?.h24?.buys>0&&p.txns?.h24?.sells>0).map(p=>p.baseToken.address.toLowerCase()));
   for(const address of [...candidates].slice(0,3)){
    const row=await readSaved(chain,address);
    if(row?.chain===chain&&row.address===address&&row.status==='UNAVAILABLE'){
     inputs.push([chain,address]);break;
    }
   }
  }catch{console.warn('DYNAMIC_TEST discovery held',chain);}
 }
 return inputs;
}
async function run(server,e){
 const remaining=Number(e.DYNAMIC_TEST_UNTIL)-Date.now()/1000;
 if(e.RENDER_SERVICE_NAME!=='ai-meme-radar-research-gateway-test'||e.RADAR_DYNAMIC_RESEARCH!=='1'||
   !/^[0-9a-f]{40}$/.test(e.RENDER_GIT_COMMIT)||e.DYNAMIC_TEST_REVISION!==e.RENDER_GIT_COMMIT||
   !(remaining>0&&remaining<1800))return;
 const discover=e.DYNAMIC_TEST_STAGING==='evm-platform';
 const inputs=discover?await evmCandidates(fetch,async(chain,address)=>{
  const reply=await fetch('http://127.0.0.1:'+server.address().port+'/api/radar/intelligence',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(49000),
   headers:{'X-Radar-Research':'1','Content-Type':'application/json',
    Authorization:'Basic '+Buffer.from('reviewer:'+e.RADAR_WEBSITE_TEST_PASSWORD).toString('base64')},
   body:JSON.stringify({chain,address,phase:'latest'})});
  if(reply.ok)return reply.json();
 }):(e.DYNAMIC_TEST_INPUTS||'').split(',').map(p=>p.split(':'));
 if(discover)console.info('DYNAMIC_TEST no saved observation',inputs.map(([c])=>c).join(',')||'none');
 if(!inputs.length)return;
 const staging=discover?'platform':e.DYNAMIC_TEST_STAGING==='1';
 if(inputs.length>(staging?4:3)||inputs.some(p=>p.length!==2||!['solana','ethereum','base','bsc'].includes(p[0])||!M.valid(...p)))return;
 let browser;
 try{
  const chromium=(await import('@sparticuz/chromium')).default;
  chromium.setGraphicsMode=false;
  browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
   args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});
  await Promise.all(inputs.map(async(input,i)=>{
   if(i)await new Promise(resolve=>setTimeout(resolve,i*105000));
   if(Number(e.DYNAMIC_TEST_UNTIL)>Date.now()/1000)
    await exercise(browser,'http://127.0.0.1:'+server.address().port,e.RADAR_WEBSITE_TEST_PASSWORD,[input],false,'terminal',false,
     inputs.length===1&&input[0]==='solana'&&e.DYNAMIC_TEST_WALK==='1',staging,staging&&i%2===1?1440:390);
  }));
 }finally{await browser?.close();}
}
module.exports={run,exercise,evmCandidates};

module.exports.schedule=async function(server,e){
 const remaining=Number(e.SCHEDULE_TEST_UNTIL)-Date.now()/1000;
 if(e.RENDER_SERVICE_NAME!=='ai-meme-radar-research-gateway-test'||e.RADAR_DYNAMIC_RESEARCH!=='1'||
   !/^[0-9a-f]{40}$/.test(e.RENDER_GIT_COMMIT)||e.SCHEDULE_TEST_REVISION!==e.RENDER_GIT_COMMIT||
   !(remaining>0&&remaining<1800))return;
 if(e.SCHEDULE_TEST_SUPPLEMENT==='discovery-only')return verifyDiscovery(server,e);
 const resume=e.SCHEDULE_TEST_RESUME;
 if(resume&&!M.valid('solana',resume))return;
 if(e.SCHEDULE_TEST_SUPPLEMENT==='pages'){
  const chromium=(await import('@sparticuz/chromium')).default;
  chromium.setGraphicsMode=false;
  const browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
   args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});
  try{await require('./review-pages.cjs').audit(server,e.RADAR_WEBSITE_TEST_PASSWORD,browser);}
  catch(error){console.warn('V4_REVIEW held',error.name,String(error.message).split('\n')[0].replace(/[^a-zA-Z0-9 ._/-]/g,'').slice(0,90));}
  finally{await browser.close();}
  if(resume&&Date.now()/1000<Number(e.SCHEDULE_TEST_UNTIL))return verifyStored(server,e,resume);
  return;
 }
 if(e.SCHEDULE_TEST_SUPPLEMENT==='stored'){
  if(!resume)return;
  const wait=Number(e.SCHEDULE_TEST_OBSERVE_AFTER)-Date.now()/1000;
  if(!Number.isFinite(wait)||wait>900||wait+120>=remaining)return;
  if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait*1000));
  if(Date.now()/1000>=Number(e.SCHEDULE_TEST_UNTIL))return;
  return verifyStored(server,e,resume);
 }
 let mint;
 if(resume){
  // Resume an admitted test after a restart. No live discovery or new job while waiting.
  mint={address:resume};
  const origin='http://127.0.0.1:'+server.address().port;
  for(let n=0;n<12;n++){
   if(Date.now()/1000>=Number(e.SCHEDULE_TEST_UNTIL))return;
   const reply=await fetch(origin+'/api/radar/intelligence',{method:'POST',redirect:'error',
    headers:{'X-Radar-Research':'1','Content-Type':'application/json',
     Authorization:'Basic '+Buffer.from('reviewer:'+e.RADAR_WEBSITE_TEST_PASSWORD).toString('base64')},
    body:JSON.stringify({chain:'solana',address:resume,phase:'latest'}),signal:AbortSignal.timeout(49000)});
   const d=await reply.json();
   if(reply.ok&&d.address===resume&&d.status==='FINALIZED'&&d.cached&&d.scheduled){
    console.info('SCHEDULE_TEST recovered',d.address,d.slot,d.count);
    break;
   }
   if(n===11)return console.warn('SCHEDULE_TEST recovery pending');
   await new Promise(resolve=>setTimeout(resolve,30000));
  }
 }else{
 mint=await activeMint(fetch);
 if(!mint)return console.warn('SCHEDULE_TEST no candidate');
 console.info('SCHEDULE_TEST selection',mint.address,mint.pool);
 }
 let browser;
 try{
  const chromium=(await import('@sparticuz/chromium')).default;
  chromium.setGraphicsMode=false;
  browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
   args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});

  if(!resume&&e.SCHEDULE_TEST_SUPPLEMENT==='closed-window'){
   const accepted=await exercise(browser,'http://127.0.0.1:'+server.address().port,e.RADAR_WEBSITE_TEST_PASSWORD,
       [['solana',mint.address]],false,'terminal',true,false,'platform');
   if(!accepted)return;
   await browser.close();browser=null;
   console.info('SCHEDULE_TEST unattended observation started');
   // No client polling or admission during the bounded collection window.
   if(Number(e.SCHEDULE_TEST_UNTIL)-Date.now()/1000<1100)return;
   await new Promise(resolve=>setTimeout(resolve,980000));
   if(Date.now()/1000<Number(e.SCHEDULE_TEST_UNTIL))await verifyStored(server,e,mint.address);
   return;
  }
  for(const view of resume&&e.SCHEDULE_TEST_SUPPLEMENT==='dossier'?['passport','pvi']:resume&&e.SCHEDULE_TEST_SUPPLEMENT==='1'?['pvi','monitor']:['terminal','passport','holders','wallet','risk','liquidity','pvi','monitor']){
   if(Date.now()/1000>=Number(e.SCHEDULE_TEST_UNTIL))break;
   const ok=await exercise(browser,'http://127.0.0.1:'+server.address().port,e.RADAR_WEBSITE_TEST_PASSWORD,
    [['solana',mint.address]],false,view,true);
   if(!ok&&view==='terminal')break;
  }
 }finally{await browser?.close();console.info('SCHEDULE_TEST browser closed');}
 // Read stored evidence only, without an active browser or a new provider job.
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [phase,delay] of [['latest_activity',125000],['latest',240000]]){
  await new Promise(resolve=>setTimeout(resolve,delay));
  if(Date.now()/1000>=Number(e.SCHEDULE_TEST_UNTIL))break;
  const r=await fetch(origin+'/api/radar/intelligence',{method:'POST',redirect:'error',
   headers:{'X-Radar-Research':'1','Content-Type':'application/json',
    Authorization:'Basic '+Buffer.from('reviewer:'+e.RADAR_WEBSITE_TEST_PASSWORD).toString('base64')},
   body:JSON.stringify({chain:'solana',address:mint.address,phase}),signal:AbortSignal.timeout(49000)});
  const d=await r.json();
  if(!r.ok||d.address!==mint.address||d.chain!=='solana')throw Error();
  console.info('SCHEDULE_TEST read',phase,d.status,d.slot,d.count,d.matched,d.events?.length,d.links?.length);
 }
};

function recentCandidate(candidates,pairs){
 if(!Array.isArray(pairs)||pairs.length>20)return;
 return candidates.find(m=>pairs.some(p=>{
  const a=p?.txns?.m5;
  return p?.chainId==='solana'&&p.dexId==='raydium'&&p.pairAddress===m.pool&&p.baseToken?.address===m.address&&
   Number.isSafeInteger(a?.buys)&&Number.isSafeInteger(a.sells)&&a.buys>0&&a.sells>0&&a.buys+a.sells<=10;
 }));
}
module.exports.recentCandidate=recentCandidate;

// Two public index reads per bounded batch. No RPC, authentication or evidence writes.
function discoveryPages(now){
 const phase=Math.floor(now/900000)%3;
 return [1+phase,4+phase];
}
module.exports.discoveryPages=discoveryPages;
async function activeMint(request){
 const native='So11111111111111111111111111111111111111112';
 const options=()=>({signal:AbortSignal.timeout(12000),redirect:'error'});
 for(const page of discoveryPages(Date.now())){
  const response=await request('https://api-v3.raydium.io/pools/info/list?poolType=standard&poolSortField=volume24h&sortType=desc&pageSize=100&page='+page,options());
  if(!response.ok)return;
  const rows=(await response.json()).data?.data;
  if(!Array.isArray(rows)||rows.length>100)return;
  const candidates=rows.filter(p=>p?.programId==='CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'&&
   p.tvl>=1000&&p.day?.volume>0&&[p.mintA?.address,p.mintB?.address].includes(native))
   .sort((a,b)=>a.tvl-b.tvl).map(p=>({... [p.mintA,p.mintB].find(m=>m?.address!==native),pool:p.id}))
   .filter(m=>M.valid('solana',m.pool)&&m.programId==='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'&&M.valid('solana',m.address)).slice(0,20);
  console.info('SCHEDULE_TEST pool candidates',page,candidates.length);
  if(!candidates.length)continue;
  const pairs=await request('https://api.dexscreener.com/latest/dex/pairs/solana/'+candidates.map(m=>m.pool).join(','),options());
  if(!pairs.ok)return;
  const hints=(await pairs.json()).pairs;
  const selected=recentCandidate(candidates,hints);
  console.info('SCHEDULE_TEST market hints',page,Array.isArray(hints)?hints.length:0,Boolean(selected));
  if(selected)return selected;
 }
}
module.exports.activeMint=activeMint;

// Observe the completed durable job through V4. No acquisition request is permitted.
function storedRequest(method,path,body,mint){
 if(path==='/api/radar/intelligence')return method==='POST'&&body?.chain==='solana'&&body.address===mint&&
  ['latest','latest_activity'].includes(body.phase)&&Object.keys(body).length===3;
 return method==='GET'&&(!path.startsWith('/api/')||path==='/api/radar/holder-history');
}
module.exports.storedRequest=storedRequest;
async function verifyStored(server,e,mint){
 const origin='http://127.0.0.1:'+server.address().port;
 const chromium=(await import('@sparticuz/chromium')).default;
 chromium.setGraphicsMode=false;
 const browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
  args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});
 try{
  for(const [view,width] of [['passport',390],['wallet',1440]]){
   const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,
     serviceWorkers:'block',httpCredentials:{origin,username:'reviewer',password:e.RADAR_WEBSITE_TEST_PASSWORD}});
   let stage='open',rulePool=null;
   try{
    await ctx.route('**/*',route=>{
     const r=route.request(),u=new URL(r.url());
     let body;
     try{if(r.method()==='POST')body=r.postDataJSON();}catch{return route.abort();}
     if(rulePool&&u.origin===origin&&u.pathname==='/api/radar/rules/evaluate'&&r.method()==='POST'&&
        body?.target?.chain==='solana'&&body.target.token_address===mint&&body.target.pool_address===rulePool){
      rulePool=null;return route.continue();
     }
     return u.origin===origin&&storedRequest(r.method(),u.pathname,body,mint)?route.continue():route.abort();
    });
    const page=await ctx.newPage();
    await page.addInitScript(address=>sessionStorage.setItem('radar.research.next.v1',
     JSON.stringify({chain:'solana',address,path:location.pathname,at:Date.now()})),mint);
    const replies={};
    page.on('response',r=>{
     if(r.ok()&&r.url()===origin+'/api/radar/intelligence')replies[r.request().postDataJSON().phase]=r;
    });
    await page.goto(origin+'/frontend-v4-review/pages/'+view+'.html');
    stage='saved activity';
    const panel=page.locator('#dynamicActivity[data-state]');
    await panel.waitFor({state:'attached',timeout:60000});
    const h=await replies.latest.json(),a=await replies.latest_activity.json();
    if(!a.cached||!h.cached||a.address!==mint||h.address!==mint||a.slot!==h.slot||a.pool!==h.pool||
      a.supply!==h.supply||a.status!=='SAMPLED'||h.status!=='FINALIZED'||await panel.getAttribute('data-state')!=='SAMPLED')throw Error();
    stage='projection';
    const text=await panel.textContent();
    if(!text.includes('Slot '+a.slot)||!text.includes(a.window?'Closed five-minute intervals':'buyer growth unverified'))throw Error();
    if(view==='passport'){
     const box=page.locator('#dynamicResearch .selected-passport');
     await box.locator('[data-metric=unique_buyers_5m]').click({timeout:20000});
     if(!(await box.locator('.passport-reading').textContent()).includes(a.window?a.window.buyers.current+' distinct buyers':'Partial transaction sample'))throw Error();
    }
    if(a.window&&view==='passport'){
     const {start,end,buyers:b,sellers:s,participants}=a.window;
     console.info('V4_WINDOW',start,end,b.previous,b.current,b.growth_pct,b.returning,b.new_to_window,s.previous,s.current,participants?.[1]?.distinct);
    }
    console.info('SCHEDULE_TEST stored',view,width,a.slot,h.count,a.matched,a.events.length,a.indexed?.gap||'-',Boolean(a.window));
    if(view==='wallet'&&e.SCHEDULE_TEST_SUPPLEMENT==='pages'&&M.valid('solana',h.pool)){
     stage='rule';
     rulePool=h.pool;
     await page.goto(origin+'/frontend-v4-review/pages/alerts.html');
     if(await page.inputValue('#ruleToken')!==mint||await page.inputValue('#rulePool')!==h.pool)throw Error();
     const [response]=await Promise.all([
      page.waitForResponse(r=>r.url()===origin+'/api/radar/rules/evaluate',{timeout:15000}),
      page.locator('#evaluateRule').click({timeout:4000})]);
     const rule=await response.json();
     if(!response.ok||rule.status!=='EVALUATED'||rule.identity?.pool_address!==h.pool||rule.identity.token_address!==mint)throw Error();
     await page.locator('#ruleResult article').first().waitFor({timeout:4000});
     console.info('V4_REVIEW saved rule',response.status(),rule.decision,rule.conditions.length);
    }
   }catch{console.warn('SCHEDULE_TEST stored held',view,stage);}
   finally{await ctx.close();}
  }
 }finally{await browser.close();}
}

// Revision- and time-bound TEST check. No market lookup, RPC, billing or research job.
async function verifyDiscovery(server,e){
 const origin='http://127.0.0.1:'+server.address().port;
 const chromium=(await import('@sparticuz/chromium')).default;
 chromium.setGraphicsMode=false;
 const browser=await require('playwright-core').chromium.launch({executablePath:await chromium.executablePath(),
  args:chromium.args.filter(a=>a!=='--single-process'),env:{HOME:'/tmp',PATH:e.PATH,LD_LIBRARY_PATH:e.LD_LIBRARY_PATH||''}});
 try{
  const path='/frontend-v4-review/pages/terminal.html';
  const page=await browser.newPage({viewport:{width:768,height:960},serviceWorkers:'block',
   httpCredentials:{origin,username:'reviewer',password:e.RADAR_WEBSITE_TEST_PASSWORD}});
  let errors=0;
  page.on('pageerror',()=>errors++);
  await page.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url());
   const asset=/\.(css|js|png|svg|webp|woff2)$/.test(u.pathname)&&!u.pathname.startsWith('/api/');
   const allowed=u.pathname===path||u.pathname==='/platform/'||asset||u.pathname==='/api/radar/snapshot'&&!u.search;
   return u.origin===origin&&r.method()==='GET'&&allowed?route.continue():route.abort();
  });
  const reply=page.waitForResponse(r=>r.url()===origin+'/api/radar/snapshot'&&r.status()!==401,{timeout:18000});
  const home=await page.goto(origin+'/platform/');
  if(home.status()!==200||!home.headers()['x-robots-tag']?.includes('noindex')||
      await page.locator('#address:visible').count()!==1)throw Error('ENTRY_HELD');
  let [response]=await Promise.all([reply,page.locator('.hero-grid a[href="'+path+'"]').first().click({timeout:6000})]);
  if(new URL(page.url()).pathname!==path)throw Error('ENTRY_ROUTE');
  console.info('SCHEDULE_TEST authenticated V4 entry verified');
  if(response.status()===504){
   console.info('SCHEDULE_TEST discovery timeout, awaiting bounded browser retry');
   response=await page.waitForResponse(r=>r.url()===origin+'/api/radar/snapshot',{timeout:26000});
  }
  const d=await response.json();
  await page.waitForFunction(()=>document.querySelector('#radarRows button')&&!document.querySelector('#radarRows').innerText.includes('Checking discovery'),null,{timeout:9000});
  const status=['READY','EMPTY','STALE','DEGRADED','RETRY_LATER','BACKEND_TIMEOUT'].includes(d.status)?d.status:'HELD';
  const count=await page.locator('#radarRows button:has-text("Research")').count();
  const expected=status==='READY'?new Set(d.tokens.filter(t=>M.valid(t.chain,t.address)).map(t=>t.chain+':'+(t.chain==='solana'?t.address:t.address.toLowerCase()))).size:0;
  if(errors||count!==expected||await page.isChecked('#demoMode'))throw Error('DISCOVERY_HELD');
  console.info('SCHEDULE_TEST discovery',response.status(),status,count,'errors',errors,d.source==='DEXSCREENER_PROFILE_METADATA_ONLY'?'profiles':'cache');
 }finally{await browser.close();}
}
