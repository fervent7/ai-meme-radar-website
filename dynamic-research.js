(function(root){
 'use strict';
 const doc=root.document,M=root.RadarUnifiedSearch,D=root.RadarHolderDistribution;
 const field=doc.getElementById('address'),form=field?.form;
 if(!field||!form||!M||!D)return;
 const node=(name,text)=>{const e=doc.createElement(name);if(text)e.textContent=text;return e;};
 const box=node('section'),title=node('h3'),market=node('p'),chainInfo=node('p'),progress=node('p');
 box.id='dynamicResearch';box.className='v4-saved-evidence';box.hidden=true;
 box.setAttribute('aria-live','polite');box.style.overflowWrap='anywhere';
 const choose=node('select');choose.setAttribute('aria-label','Research network');
 for(const [key,name] of [['','Choose a network'],['ethereum','Ethereum'],['bsc','BNB Chain'],['base','Base']]){
  const option=node('option',name);option.value=key;choose.append(option);
 }
 const passport=node('div');
 passport.className='dynamic-passport';
 const activity=node('div');
 activity.id='dynamicActivity';
 const pause=node('button','Pause observations');pause.type='button';pause.className='btn';
 box.append(title,market,choose,chainInfo,passport,activity,progress,pause);form.after(box);
 const legacy=doc.getElementById('scanToken');
 const scan=node('button','Research token');
 if(legacy){
  legacy.textContent='Additional market and risk scan';
  const notice=doc.getElementById('freshScanStatus');
  if(notice)notice.textContent='Address entry starts bounded research. The additional scan uses the legacy market and risk service. Saved History reads existing records.';
 }
 scan.id='researchAddress';scan.type='submit';scan.className='btn btn-primary';form.insertBefore(scan,legacy||doc.getElementById('savedHistorySearch'));
 field.removeAttribute('pattern');field.placeholder='Token mint or contract address';
 const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:7});
 const price=v=>typeof v==='number'?currency.format(v):'unavailable';
 const time=t=>{
  const age=Math.floor((Date.now()-Date.parse(t))/60000);
  return new Date(t).toISOString().replace('T',' ').replace('.000Z',' UTC').replace(/Z$/,' UTC')+
   (age>=5?' · Historical ('+age+' min old)':' · '+Math.max(0,age)+' min old at retrieval');
 };
 let epoch=0,timer,sampleTimer,control,paused=false,round=0,last='';
 function cancel(){
  epoch++;clearTimeout(timer);clearTimeout(sampleTimer);control?.abort();box.hidden=true;last='';
 }
 function later(fn,ms){clearTimeout(timer);timer=setTimeout(fn,ms);}
 pause.onclick=()=>{paused=true;clearTimeout(timer);clearTimeout(sampleTimer);progress.textContent=chainInfo.dataset.scheduled==='true'?'Display refresh paused. The bounded server job remains active.':'Automatic follow-up paused.';pause.hidden=true;};
 async function start(manual=false,readOnly=false){
  let scheduled=false;
  const address=field.value.trim(),sol=D.ownerAddress(address);
  if(!sol&&!M.valid('ethereum',address)){cancel();return;}
  const network=sol?'solana':choose.value||'auto';
  const key=network+':'+address;
  if(last===key&&control&&!control.signal.aborted&&!manual)return;
  cancel();last=key;passport.replaceChildren();activity.replaceChildren();delete activity.dataset.state;delete chainInfo.dataset.state;
  const n=epoch,active=()=>n===epoch&&field.value.trim()===address;
  const signal=(control=new AbortController()).signal;
  box.hidden=false;choose.hidden=network!=='auto'&&!choose.value;pause.hidden=paused;
  title.textContent='Token research · '+address;
  market.textContent='Checking indexed pools…';chainInfo.textContent=sol?'Reading finalized mint evidence…':'Resolving contract network…';
  progress.textContent='Partial evidence · PVI not issued · Security clearance unavailable';
  if(sol)root.RadarMintLookup?.(address,'solana',true);
  async function sample(holder){
   if(!active()||paused)return;
   if(doc.hidden){sampleTimer=setTimeout(()=>sample(holder),30000);return;}
   try{
    const response=await fetch('/api/radar/intelligence',{method:'POST',cache:'no-store',signal,
     headers:{'X-Radar-Research':'1','Content-Type':'application/json'},body:JSON.stringify({chain:'solana',address,phase:holder.scheduled?'latest_activity':'activity'})});
    const d=await response.json();
    if(!active())return;
    if(d.status!=='SAMPLED'||d.slot!==holder.slot||d.pool!==holder.pool||d.supply!==holder.supply||d.address!==address)throw Error();
    const details=node('details');
    details.append(node('summary','Wallet DNA and liquidity · Partial transaction sample · Slot '+d.slot));
    const completed=d.matched?d.buyers+' buying owners · '+d.sellers+' selling owners':'No independently matched swaps in the sample';
    details.append(node('p',completed+' · '+d.unresolved+' unresolved · Five-minute coverage and buyer growth unverified.'));
    for(const e of d.events)details.append(node('p',e.kind+' · Slot '+e.slot+' · '+e.signature));
    if(!d.events.length)details.append(node('p','No verified liquidity event in this sample. Activity outside the sample is unknown.'));
    const history=root.RadarMintHistory(address);
    const owners=history?.holders.find(h=>h.slot===d.slot)?.owner_distribution?.owners||[];
    for(const edge of d.links){
     const rows=owners.filter(r=>edge.members.includes(r.owner));
     if(rows.length!==2||rows.some(r=>r.kind==='liquidity_pool')||rows.reduce((v,r)=>v+BigInt(r.balance_raw),0n)!==BigInt(edge.balance_raw))continue;
     details.append(node('p','Transfer relationship · '+edge.members.join(' ↔ ')+' · Combined supply '+D.percent(edge.balance_raw,d.supply)+' · Common control unverified · '+edge.reference));
    }
    activity.replaceChildren(details);activity.dataset.state='SAMPLED';
   }catch{if(active()){activity.textContent='Transaction sample unavailable. No zero activity inferred.';activity.dataset.state='HELD';}}
  }
  async function collect(chain,pool){
   chainInfo.textContent=chain+' · Checking finalized blockchain evidence…';
   try{
    const response=await fetch('/api/radar/intelligence',{method:'POST',cache:'no-store',signal,
     headers:{'X-Radar-Research':'1','Content-Type':'application/json'},body:JSON.stringify({chain,address,...(readOnly?{phase:'latest'}:pool?{pool}:{})})});
    const d=await response.json();
    if(!active())return;
    if(!response.ok||d.chain!==chain||!M.same(chain,d.address,address))throw Error();
    scheduled=d.scheduled===true;
    chainInfo.dataset.state=d.status;
    chainInfo.dataset.scheduled=String(scheduled);
    const prefix=d.cached?'Saved observation · ':'';
    if(d.status==='FINALIZED'){
     chainInfo.textContent=prefix+'Solana · '+d.count+' positive owners · Finalized slot '+d.slot+' · '+time(d.observed)+' · Supply '+d.supply+' raw'+
      (d.pool?' · Verified CPMM '+d.pool:' · Pool attribution unverified');
     await root.RadarMintLookup?.(address,'solana',true);
     if(active()&&!paused&&d.pool){
      activity.textContent=scheduled?'Server transaction check scheduled · Results pending.':'A bounded transaction sample will follow while this view remains open.';
      sampleTimer=setTimeout(()=>sample(d),scheduled?125000:65000);
     }
    }else if(d.status==='CONTRACT'){
     const events=d.pool&&d.pool===pool?.toLowerCase()?' · Factory-verified pool '+d.pool+' · Single-block buys / sells '+(d.BUY??'—')+' / '+(d.SELL??'—')+' · Deposits / withdrawals '+(d.DEPOSIT??'—')+' / '+(d.WITHDRAWAL??'—'):' · Pool not verified';
     chainInfo.textContent=prefix+chain+' · Finalized block '+d.block+' · '+time(d.observed)+' · '+d.source+' · Supply '+d.supply+' raw · '+d.decimals+' decimals'+events+' · Holder coverage unavailable';
    }else if(d.status==='PARTIAL'){
     chainInfo.textContent='Partial index coverage · Pages '+d.first+'–'+d.last+' · '+d.accounts+' account records returned'+
      (d.missing===null?'':' · '+d.missing+' balances withheld for missing amounts')+
      (d.distinct_accounts===undefined?'':' · Indexed traversal: '+d.distinct_accounts+' distinct accounts, '+d.duplicates+' repeats, '+d.conflicts+' conflicts')+
      ' · Finalized holder count unavailable'+(d.more?' · More pages pending':'');
    }else chainInfo.textContent=chain+' · '+({HELD:'Evidence did not reconcile or provider unavailable',UNAVAILABLE:'Provider unavailable',RETRY_LATER:'Request budget or cooldown active',LIMIT_EXCEEDED:'Account coverage exceeds current budget',SAVED:'Saved ledger only'}[d.status]||'Evidence unavailable')+'.';
   }catch{if(active())chainInfo.textContent='On-chain refresh unavailable. Saved observations retain their original timestamps.';}
  }
  const parallel=sol?collect('solana'):null;
  let found,report;
  try{
   const r=await fetch('/api/public/market?'+new URLSearchParams({chain:network,address}),{headers:{'X-Radar-Public-Market':'1'},cache:'no-store',signal});
   const d=await r.json();if(!active())return;
   if(!r.ok||d.status!=='OBSERVED'||!M.same(d.identity.chain,d.identity.token,address))throw Error();
   found=d.identity;report=d;
   if(!sol&&legacy)doc.getElementById('freshScanChain').value=found.chain;
   title.textContent=d.token.name+' · '+d.token.symbol+' · '+found.chain;
   market.textContent='Provider-reported primary pool '+found.pool+' · '+d.source+' · '+time(d.observed_at_utc)+
    ' · Price '+price(d.market.price_usd)+' · Liquidity '+price(d.market.liquidity_usd)+' · 5m volume '+price(d.market.volume_5m_usd)+
    ' · Buys / sells '+(d.market.buys_5m??'—')+' / '+(d.market.sells_5m??'—')+' · Unique traders unverified';
  }catch{if(active())market.textContent='No current indexed observation available. Liquidity is unknown.';}
  if(!active())return;
  if(sol)await parallel;
  else if(found||network!=='auto')await collect(found?.chain||network,found?.pool);
  else{
   choose.hidden=false;chainInfo.textContent='Network unresolved. Choose a blockchain to check the contract independently.';return;
  }
  if(!active())return;
  const scope=doc.getElementById('savedHistoryResults')?.dataset.researchScope;
  if((scope==='passport'||legacy)&&root.RadarCachedHistory?.demandPassport){
   const history=sol&&root.RadarMintHistory?.(address);
   const summary=history?D.finalizedSummary(history.holders):null;
   const identity=found||{chain:network,token:address,pool:'unavailable'};
   const panel=root.RadarCachedHistory.demandPassport(identity,summary,report);
   if(scope==='passport')passport.append(panel);
   else{
    const compact=node('details');
    compact.append(node('summary','Living Token Passport · Evidence details'),panel);
    passport.append(compact);
   }
  }
  if(paused||round>=2||readOnly&&!scheduled)return;
  pause.textContent=scheduled?'Pause display refresh':'Pause observations';
  progress.textContent='Partial evidence · PVI not issued · Next observation in five minutes while visible ('+(2-round)+' remaining)';
  if(scheduled)progress.textContent='Server follow-up scheduled · Up to two checks within 20 minutes, subject to TEST capacity. Closing this page stops display refresh only. PVI not issued.';
  function follow(){
   if(!active()||paused)return;
   if(doc.hidden){later(follow,30000);return;}
   round++;start(true,scheduled);
  }
  later(follow,scheduled?355000:305000);
 }
 function reset(){cancel();paused=false;round=0;choose.value='';delete chainInfo.dataset.state;}
 field.addEventListener('input',()=>{reset();later(()=>start(),700);});
 choose.onchange=()=>{if(choose.value)start(true);};
 scan.addEventListener('click',event=>{
  if(!D.ownerAddress(field.value.trim())&&!M.valid('ethereum',field.value.trim()))return;
  event.preventDefault();event.stopImmediatePropagation();paused=false;round=0;start(true);
 },true);
 form.addEventListener('submit',event=>{
  if(event.submitter?.id==='savedHistorySearch'){
   clearTimeout(timer);paused=true;
   return;
  }
  event.preventDefault();event.stopImmediatePropagation();
  if(!D.ownerAddress(field.value.trim())&&!M.valid('ethereum',field.value.trim()))return;
  paused=false;round=0;start(true);
 },true);
})(window);
