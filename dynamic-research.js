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
 const pause=node('button','Pause observations');pause.type='button';pause.className='btn';
 box.append(title,market,choose,chainInfo,progress,pause);form.after(box);
 const legacy=doc.getElementById('scanToken');
 const scan=node('button','Research token');
 if(legacy){
  legacy.textContent='Additional market and risk scan';
  const notice=doc.getElementById('freshScanStatus');
  if(notice)notice.textContent='Address entry starts bounded research. The additional scan uses the legacy market and risk service. Saved History reads existing records.';
 }
 scan.id='researchAddress';scan.type='button';scan.className='btn btn-primary';form.insertBefore(scan,legacy||doc.getElementById('savedHistorySearch'));
 field.removeAttribute('pattern');field.placeholder='Token mint or contract address';
 const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:7});
 const price=v=>typeof v==='number'?currency.format(v):'unavailable';
 const time=t=>new Date(t).toISOString().replace('T',' ').replace('.000Z',' UTC').replace(/Z$/,' UTC');
 let epoch=0,timer,control,paused=false,round=0,last='';
 function cancel(){
  epoch++;clearTimeout(timer);control?.abort();box.hidden=true;last='';
 }
 function later(fn,ms){clearTimeout(timer);timer=setTimeout(fn,ms);}
 pause.onclick=()=>{paused=true;clearTimeout(timer);progress.textContent='Automatic follow-up paused.';pause.hidden=true;};
 async function start(manual=false){
  const address=field.value.trim(),sol=D.ownerAddress(address);
  if(!sol&&!M.valid('ethereum',address)){cancel();return;}
  const network=sol?'solana':choose.value||'auto';
  const key=network+':'+address;
  if(last===key&&control&&!control.signal.aborted&&!manual)return;
  cancel();last=key;
  const n=epoch,active=()=>n===epoch&&field.value.trim()===address;
  const signal=(control=new AbortController()).signal;
  box.hidden=false;choose.hidden=network!=='auto'&&!choose.value;pause.hidden=paused;
  title.textContent='Token research · '+address;
  market.textContent='Checking indexed pools…';chainInfo.textContent=sol?'Reading finalized mint evidence…':'Resolving contract network…';
  progress.textContent='Partial evidence · PVI not issued · Security clearance unavailable';
  if(sol)root.RadarMintLookup?.(address,'solana');
  async function collect(chain,pool){
   chainInfo.textContent=chain+' · Checking finalized blockchain evidence…';
   try{
    const response=await fetch('/api/radar/intelligence',{method:'POST',cache:'no-store',signal,
     headers:{'X-Radar-Research':'1','Content-Type':'application/json'},body:JSON.stringify({chain,address,...(pool?{pool}:{})})});
    const d=await response.json();
    if(!active())return;
    if(!response.ok||d.chain!==chain||!M.same(chain,d.address,address))throw Error();
    chainInfo.dataset.state=d.status;
    const prefix=d.cached?'Saved observation · ':'';
    if(d.status==='FINALIZED'){
     chainInfo.textContent=prefix+'Solana · '+d.count+' positive owners · Finalized slot '+d.slot+' · '+time(d.observed)+' · Supply '+d.supply+' raw'+
      (d.pool?' · Verified CPMM '+d.pool:' · Pool attribution unverified');
     await root.RadarMintLookup?.(address,'solana');
    }else if(d.status==='CONTRACT'){
     const events=d.pool?' · Factory-verified pool '+d.pool+' · Single-block buys / sells '+(d.BUY??'—')+' / '+(d.SELL??'—')+' · Deposits / withdrawals '+(d.DEPOSIT??'—')+' / '+(d.WITHDRAWAL??'—'):' · Pool not verified';
     chainInfo.textContent=prefix+chain+' · Finalized block '+d.block+' · '+time(d.observed)+' · '+d.source+' · Supply '+d.supply+' raw · '+d.decimals+' decimals'+events+' · Holder coverage unavailable';
    }else if(d.status==='PARTIAL'){
     chainInfo.textContent='Partial index coverage · Pages '+d.first+'–'+d.last+' · '+d.accounts+' account records returned · Finalized holder count unavailable'+(d.more?' · More pages pending':'');
    }else chainInfo.textContent=chain+' · '+({HELD:'Evidence did not reconcile or provider unavailable',UNAVAILABLE:'Provider unavailable',RETRY_LATER:'Request budget or cooldown active',LIMIT_EXCEEDED:'Account coverage exceeds current budget',SAVED:'Saved ledger only'}[d.status]||'Evidence unavailable')+'.';
   }catch{if(active())chainInfo.textContent='On-chain refresh unavailable. Saved observations retain their original timestamps.';}
  }
  const parallel=sol?collect('solana'):null;
  let found;
  try{
   const r=await fetch('/api/public/market?'+new URLSearchParams({chain:network,address}),{headers:{'X-Radar-Public-Market':'1'},cache:'no-store',signal});
   const d=await r.json();if(!active())return;
   if(!r.ok||d.status!=='OBSERVED'||!M.same(d.identity.chain,d.identity.token,address))throw Error();
   found=d.identity;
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
  if(!active()||paused||round>=2)return;
  progress.textContent='Partial evidence · PVI not issued · Next observation in five minutes while visible ('+(2-round)+' remaining)';
  function follow(){
   if(!active()||paused)return;
   if(doc.hidden){later(follow,30000);return;}
   round++;start(true);
  }
  later(follow,305000);
 }
 function reset(){cancel();paused=false;round=0;choose.value='';delete chainInfo.dataset.state;}
 field.addEventListener('input',()=>{reset();later(()=>start(),700);});
 choose.onchange=()=>{if(choose.value)start(true);};
 scan.addEventListener('click',event=>{
  if(!D.ownerAddress(field.value.trim())&&!M.valid('ethereum',field.value.trim()))return;
  event.preventDefault();event.stopImmediatePropagation();paused=false;round=0;start(true);
 },true);
 form.addEventListener('submit',()=>{clearTimeout(timer);paused=true;},true);
})(window);
