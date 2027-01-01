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
 const risk=node('div'),graph=node('div');
 const passport=node('div');
 passport.className='dynamic-passport';
 const movements=node('div');
 const activity=node('div');
 activity.id='dynamicActivity';
 const pause=node('button','Pause observations');pause.type='button';pause.className='btn';
 box.append(title,market,choose,chainInfo,passport,risk,movements,graph,activity,progress,pause);form.after(box);
 const legacy=doc.getElementById('scanToken');
 const scan=node('button','Research token');
 if(legacy){
  legacy.hidden=true;legacy.disabled=true;legacy.style.display='none';
  const notice=doc.getElementById('freshScanStatus');
  if(notice)notice.hidden=true;
 }
 scan.id='researchAddress';scan.type='submit';scan.className='btn btn-primary';form.insertBefore(scan,legacy||doc.getElementById('savedHistorySearch'));
 const saved=doc.getElementById('savedHistorySearch');
 saved.textContent='Saved history';
 saved.className='btn';
 field.enterKeyHint='search';
 for(const id of ['walletPool','network']){
  const input=doc.getElementById(id);
  const label=input?.closest('label');
  if(label){
   const hidden=node('div');hidden.hidden=true;
   label.replaceWith(hidden);hidden.append(label);
  }
 }
 const heading=doc.getElementById('savedViewTitle')||doc.getElementById('savedWalletTitle');
 if(heading)heading.textContent='Research a token';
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
 function disconnect(){
  clearTimeout(timer);clearTimeout(sampleTimer);epoch++;control?.abort();
  pause.hidden=true;
  progress.textContent='Standby — Live Feed Disconnected · Display paused. Server jobs are unchanged.';
  root.RadarFeed?.disconnect();
 }
 root.addEventListener('offline',disconnect);
 async function start(manual=false,readOnly=false){
  if(!navigator.onLine){box.hidden=false;disconnect();return;}
  let scheduled=false,observation,observedSample,bindSample;
  const address=field.value.trim(),sol=D.ownerAddress(address);
  if(!sol&&!M.valid('ethereum',address)){cancel();return;}
  const network=sol?'solana':choose.value||'auto';
  const key=network+':'+address;
  if(last===key&&control&&!control.signal.aborted&&!manual)return;
  cancel();last=key;risk.replaceChildren();graph.replaceChildren();movements.replaceChildren();passport.replaceChildren();activity.replaceChildren();delete activity.dataset.state;delete chainInfo.dataset.state;
  const n=epoch,active=()=>n===epoch&&field.value.trim()===address;
  const signal=(control=new AbortController()).signal;
  box.hidden=false;choose.hidden=!choose.value;pause.hidden=paused;
  title.textContent='Token research · '+address;
  market.textContent='Checking indexed pools…';chainInfo.textContent=sol?'Reading finalized mint evidence…':'Resolving contract network…';
  progress.textContent='Partial evidence · PVI not issued · Security clearance unavailable';
  if(sol)root.RadarMintLookup?.(address,'solana',true);
  function explorer(parent,signature,stamp){
   const link=node('a',time(stamp)+' · View transaction ↗');
   link.href='https://solscan.io/tx/'+signature;link.target='_blank';link.rel='noopener noreferrer';
   parent.append(link);
  }
  function showMovements(d){
   if(d.vaults){
    const panel=node('details');
    panel.append(node('summary','Finalized pool reserves · Slot '+d.slot));
    for(const [i,v] of d.vaults.entries()){
     panel.append(node('p',v.mint+' · '+D.tokenUnits(v.reserve_raw,v.decimals)+' · Vault '+v.address));
     if(v.balance_raw!==undefined)panel.append(node('p','Gross vault balance '+D.tokenUnits(v.balance_raw,v.decimals)+
      ' · Fees excluded from usable reserves '+D.tokenUnits(v.fee_raw,v.decimals)));
     if(d.prior){
      const delta=BigInt(v.reserve_raw)-BigInt(d.prior.vaults[i].reserve_raw);
      panel.append(node('p','Usable reserve change since '+time(d.prior.observed)+' · '+delta+' raw units'));
      const prior=d.prior.vaults[i];
      if(v.balance_raw!==undefined&&prior.balance_raw!==undefined){
       const gross=BigInt(v.balance_raw)-BigInt(prior.balance_raw);
       const fees=BigInt(v.fee_raw)-BigInt(prior.fee_raw);
       panel.append(node('p','Vault change '+gross+' · Excluded fee change '+fees+' raw units.'));
       if(gross!==0n&&delta===0n)panel.append(node('strong','The vault change matches the change in excluded fees. No net change to usable reserves. Transaction cause unverified.'));
      }
     }
    }
    panel.append(node('p','Reserve changes can reflect swaps or other activity. Deposits and withdrawals require separate transaction evidence.'));
    movements.append(panel);
   }
   const history=root.RadarMintHistory?.(address);
   if(!history)return;
   const diff=D.balanceChanges(history.holders);
   if(!diff||diff.end!==d.slot)return;
   const panel=node('details');
   panel.append(node('summary',diff.rows.length+' owner balances changed · Slots '+diff.start+' → '+diff.end),
    node('p',['Entered','Departed','Increased','Decreased'].map(k=>k+' '+diff.rows.filter(r=>r.change===k).length).join(' · ')),
    node('p','Supply change · '+diff.supplyChange+' raw units. Largest 20 movements, including infrastructure. Balance changes alone cannot identify buyers or sellers.'));
   for(const r of diff.rows.slice(0,20)){
    const row=node('p',r.change+' · '+r.address+' · '+(r.delta>0n?'+':'')+r.delta+' raw ');
    const copy=node('button','Copy address');copy.type='button';copy.className='btn';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(r.address);copy.textContent='Copied';}catch{copy.textContent='Select address to copy';}};
    row.append(copy);panel.append(row);
   }
   movements.append(panel);
  }
  function walletGraph(d,owners){
   graph.replaceChildren();
   if(!d.flows?.length)return;
   const people=[...new Set(d.flows.flatMap(f=>[f.source_owner,f.destination_owner]))];
   const menu=node('select'),links=node('div'),info=node('p');
   menu.setAttribute('aria-label','Inspect a wallet');menu.style.maxWidth='100%';
   for(const a of people){const option=node('option',a);option.value=a;menu.append(option);}
   function draw(){
    const a=menu.value,owner=owners.find(o=>o.owner===a);
    info.textContent=a+' · '+(owner?owner.balance_raw+' raw · '+D.percent(owner.balance_raw,d.supply)+' of supply':'Balance unavailable')+' · Slot '+d.slot;
    links.replaceChildren();
    const neighborhood=new Set([a]);
    let received=0n,sent=0n;
    for(const f of d.flows){
     if(f.source_owner===a){neighborhood.add(f.destination_owner);sent+=BigInt(f.amount_raw);}
     if(f.destination_owner===a){neighborhood.add(f.source_owner);received+=BigInt(f.amount_raw);}
    }
    links.append(node('p','Shown transfers · Received '+received+' · Sent '+sent+' · Net '+(received-sent)+' raw units. This sample is not a full balance history.'));
    const combined=d.directExposure?.find(r=>r.owner===a);
    const members=owners.filter(r=>neighborhood.has(r.owner));
    if(combined&&owner&&members.length===combined.peers+1&&!members.some(r=>r.kind==='liquidity_pool')&&
       members.reduce((sum,r)=>sum+BigInt(r.balance_raw),0n)===BigInt(combined.balance_raw)){
     links.append(node('strong','Selected owner and '+combined.peers+' direct transfer peers with balances · '+
      D.percent(combined.balance_raw,d.supply)+' of supply'),node('p','Each address counted once. Shared control is unverified.'));
    }
    for(const f of d.flows){
     if(![f.source_owner,f.destination_owner].includes(a))continue;
     const incoming=f.destination_owner===a,peer=incoming?f.source_owner:f.destination_owner;
     const line=node('p'),jump=node('button',(incoming?'← From ':'→ To ')+peer.slice(0,6)+'…'+peer.slice(-5));
     jump.type='button';jump.className='btn';jump.title=peer;
     jump.onclick=()=>{menu.value=peer;draw();menu.focus();};
     line.append(jump,node('span',' · '+f.amount_raw+' raw units'));
     links.append(line);explorer(links,f.signature,new Date(f.timestamp*1000).toISOString());
    }
   }
   menu.onchange=draw;
   graph.append(node('h4','Wallet DNA · '+people.length+' observed addresses'),menu,info,links,
    node('p','Partial transfer history · Select a connected address to explore it. Common ownership unverified.'));
   draw();
  }
  async function sample(holder){
   if(!active()||paused)return;
   if(doc.hidden){sampleTimer=setTimeout(()=>sample(holder),30000);return;}
   try{
    const response=await coldFetch('/api/radar/intelligence',{method:'POST',cache:'no-store',signal,
     headers:{'X-Radar-Research':'1','Content-Type':'application/json'},body:JSON.stringify({chain:'solana',address,phase:holder.scheduled?'latest_activity':'activity'})},activity);
    const d=await response.json();
    if(!active())return;
    const history=root.RadarMintHistory(address);
    const prior=D.historicalActivity(d,holder,history?.holders);
    if(d.status!=='SAMPLED'||d.pool!==holder.pool||d.address!==address||
       (!prior&&(d.slot!==holder.slot||d.supply!==holder.supply)))throw Error();
    const details=node('details');
    details.append(node('summary',(prior?'Historical · ':'')+'Wallet DNA and liquidity · Partial transaction sample · Slot '+d.slot));
    if(prior)details.append(node('p','Transaction evidence from '+time(d.observed)+' · Holder snapshot '+holder.slot+
     ' is newer. All wallet balances below belong to slot '+d.slot+'.'));
    if(d.birdeye?.hints!==undefined)details.append(node('p','Birdeye · '+d.birdeye.matched+' of '+d.birdeye.hints+' scoped transaction references also in saved evidence. This does not verify trade type or coverage.'));
    if(d.indexed){
     const x=d.indexed;
     const reason={
      OPENING_REQUIRED:'A comparable opening reserve observation is needed before two five-minute intervals can be verified.',
      SIGNATURE_COVERAGE:'The pool and both vault histories do not yet cover the same complete interval.',
      PAGINATION_PENDING:'More indexed transactions are needed to check missing wallet movements.',
      ATTRIBUTION_GAP:'At least one pool transaction lacks independent classification or transfer proof.',
      NO_VERIFIED_SWAPS:'No swaps could be verified for this comparison. Buyer totals remain unavailable.',
      RESERVE_GAP:'Observed movements could not reconcile both reserve balances.',
      INCOMPLETE_PROOF:'The available records cannot establish continuous transaction coverage.'
     }[x.gap];
     if(reason&&!d.window)details.append(node('p',reason));
     if(x.reused)details.append(node('p','Empty continuation · Showing prior verified records for '+x.reused+' transaction signatures at this slot.'));
     details.append(node('p','Helius · '+x.transactions+' candidate transactions · '+x.pages+' indexed pages · '+
      x.elapsed_ms+' ms index time · '+x.requests+' total RPC requests · '+
      (x.more?'Additional pages pending':'Index page range exhausted. Independent coverage checks still apply.')));
    }
    const completed=d.matched?d.buyers+' buying owners · '+d.sellers+' selling owners':'No independently matched swaps in the sample';
    details.append(node('p',completed+' · '+d.unresolved+' unresolved'+(d.window?'':' · Five-minute coverage and buyer growth unverified.')));
    if(d.funder){
     const f=d.funder;
     details.append(node('strong','Mint creation · Signing funder and initial mint authority'),
      node('p',f.owner+' · '+f.lamports+' lamports funded at slot '+f.creation_slot+' · '+f.balance_raw+
      ' raw token units at slot '+d.slot+' · '+D.percent(f.balance_raw,d.supply)+' of supply. Developer identity unverified.'));
     explorer(details,f.signature,new Date(f.timestamp*1000).toISOString());
    }
    if(d.window){
     const w=d.window;
     if(w.liquidityCount!==undefined)details.append(node('p','Verified deposits and withdrawals across both five-minute windows · '+w.liquidityCount));
     details.append(node('strong','Closed five-minute intervals · '+time(w.start)+' to '+time(w.end)+' · Pool and two vaults'));
     for(const [label,x] of [['Buyers',w.buyers],['Sellers',w.sellers]]){
      details.append(node('p',label+' · '+x.previous+' → '+x.current+' distinct addresses · Growth '+(x.growth_pct===null?'undefined':x.growth_pct.toFixed(2)+'%')+
       ' · Returning '+x.returning+' · New to interval '+x.new_to_window+' · Repeat '+x.repeated+' · Transactions '+x.transactions));
     }
     if(w.participants?.length===2){
      const [prior,current]=w.participants;
      details.append(node('p','Distinct trading addresses · '+prior.distinct+' → '+current.distinct+
       ' · Latest interval · Buy only '+current.buy_only+' · Sell only '+current.sell_only+
       ' · Both sides '+current.both+' (counted once)'));
     }
     const ratio=n=>Number.isFinite(n)?n.toFixed(2)+' : 1':'undefined (no sells)';
     details.append(node('p','Latest five minutes · Unique buyer / seller wallets '+ratio(w.walletRatio)+
      ' · Buy / sell swaps '+ratio(w.swapRatio)));
     details.append(node('p','Historical on-chain activity. Organic activity and common control remain unverified.'));
     for(const f of w.claims||[]){
      details.append(node('p','Raydium creator fee collected · Slot '+f.slot+' · Excluded from swaps and LP exits'));
      for(const [vault,amount] of f.amounts)details.append(node('p','Vault '+vault+' · '+amount+' raw units'));
      explorer(details,f.signature,f.time);
     }
     for(const t of w.proof){
      details.append(node('p',t.direction+' · '+t.owner+' · Slot '+t.slot));
      explorer(details,t.signature,t.chain_time_utc);
     }
    }
    if(d.trades?.length){
     const buys=d.trades.filter(t=>t.direction==='BUY'),sells=d.trades.length-buys.length;
     details.append(node('p','Sample buys / sells · '+buys.length+' / '+sells+' · Ratio '+(sells?(buys.length/sells).toFixed(2):'undefined')+
      ' · Repeat buying wallets '+[...new Set(buys.map(t=>t.owner))].filter(o=>buys.filter(t=>t.owner===o).length>1).length));
     for(const t of d.trades){
      details.append(node('p',t.direction+' · '+t.owner+' · '+t.token_amount_raw+' raw token units · Slot '+t.slot));
      explorer(details,t.signature,t.chain_time_utc);
     }
    }
    for(const e of d.events){
     details.append(node('p',e.kind+' · Slot '+e.slot+' · '+e.signature));
     if(e.vaults){
      for(const v of e.vaults){
       const change=v.before_raw===undefined?'':' · Vault '+v.before_raw+' → '+v.after_raw+
        (e.kind==='WITHDRAW'?' · '+D.percent(v.amount_raw,v.before_raw)+' of the pre-withdrawal balance removed':
         ' · '+D.percent(v.amount_raw,v.after_raw)+' of the post-deposit balance added');
       details.append(node('p',v.mint+' · '+v.amount_raw+' raw units'+change));
      }
      explorer(details,e.signature,e.observed);
     }
    }
    for(const f of d.flows||[]){
     details.append(node('p',f.source_owner+' → '+f.destination_owner+' · '+f.amount_raw+' raw units · Common ownership unverified'));
     explorer(details,f.signature,new Date(f.timestamp*1000).toISOString());
    }
    if(d.flows_truncated)details.append(node('p','First 64 movements shown.'));
    if(!d.events.length)details.append(node('p','No verified liquidity event in this sample. Activity outside the sample is unknown.'));
    const owners=history?.holders.find(h=>h.slot===d.slot)?.owner_distribution?.owners||[];
    walletGraph(d,owners);
    for(const edge of d.links){
     const rows=owners.filter(r=>edge.members.includes(r.owner));
     if(rows.length!==2||rows.some(r=>r.kind==='liquidity_pool')||rows.reduce((v,r)=>v+BigInt(r.balance_raw),0n)!==BigInt(edge.balance_raw))continue;
     const sales=(d.window?.proof||d.trades||[]).filter(t=>t.direction==='SELL'&&edge.members.includes(t.owner));
     const close=sales.some(a=>sales.some(b=>a.owner!==b.owner&&a.signature!==b.signature&&
      Math.abs(Date.parse(a.chain_time_utc)-Date.parse(b.chain_time_utc))<=60000));
     if(close)details.append(node('strong','Review · Both transfer-linked addresses sold within 60 seconds. Timing alone cannot establish coordination.'));
     details.append(node('p','Transfer relationship · '+edge.members.join(' ↔ ')+' · Combined supply '+D.percent(edge.balance_raw,d.supply)+' · Common control unverified · '+edge.reference));
    }
    if(prior){
     graph.prepend(node('strong','Historical wallet evidence · Slot '+d.slot+' · '+time(d.observed)));
    }else{
     observedSample=d;
     bindSample?.();
    }
    activity.replaceChildren(details);activity.dataset.state=prior?'HISTORICAL':'SAMPLED';
   }catch{if(active()){activity.textContent='Transaction sample unavailable. No zero activity inferred.';activity.dataset.state='HELD';}}
  }
  async function coldFetch(url,options,display){
   const waits=[0,2500,7500];
   for(const [index,wait] of waits.entries()){
    if(signal.aborted||!active()||!navigator.onLine)throw Error('Cancelled');
    if(wait){
     display.textContent='Research service starting · Retrying '+index+' of 2…';
     await new Promise(resolve=>setTimeout(resolve,wait));
    }
    if(!active()||signal.aborted)throw Error('Cancelled');
    const attempt=new AbortController();
    const abort=()=>attempt.abort();
    signal.addEventListener('abort',abort,{once:true});
    const deadline=setTimeout(abort,54000);
    try{
     const response=await fetch(url,{...options,signal:attempt.signal});
     if(![502,503,504].includes(response.status)||index===2)return response;
     if(display===risk&&response.headers.get('content-type')?.includes('application/json'))return response;
    }catch(error){if(index===2||signal.aborted)throw error;}
    finally{clearTimeout(deadline);signal.removeEventListener('abort',abort);}
   }
  }
  async function collect(chain,pool){
   chainInfo.textContent=chain+' · Checking finalized blockchain evidence…';
   try{
    let response=await coldFetch('/api/radar/intelligence',{method:'POST',cache:'no-store',signal,
     headers:{'X-Radar-Research':'1','Content-Type':'application/json'},body:JSON.stringify({chain,address,...(readOnly?{phase:'latest'}:pool?{pool}:{})})},chainInfo);
    let d=await response.json();
    // A competing scheduler may have reserved this job but not committed it yet.
    // Only re-read its journal. A real admission denial must never start another job.
    if(active()&&response.ok&&d.cached===true&&d.status==='RETRY_LATER'&&
       d.chain===chain&&M.same(chain,d.address,address)){
     chainInfo.textContent='Acquisition deferred · Checking saved results…';
     for(const wait of [3000,9000]){
      await new Promise(resolve=>setTimeout(resolve,wait));
      if(!active()||signal.aborted)return;
      response=await fetch('/api/radar/intelligence',{method:'POST',cache:'no-store',
       signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
       headers:{'X-Radar-Research':'1','Content-Type':'application/json'},
       body:JSON.stringify({chain,address,phase:'latest'})});
      d=await response.json();
      if(!response.ok||d.chain!==chain||!M.same(chain,d.address,address)||d.status!=='UNAVAILABLE')break;
     }
    }
    if(!active())return;
    if(!response.ok||d.chain!==chain||!M.same(chain,d.address,address))throw Error();
    observation=d;
    if(['FINALIZED','CONTRACT','PARTIAL'].includes(d.status)){
     context={address,chain};
     const scopedPool=d.pool||pool;
     root.RadarReviewScope?.remember(M.valid(chain,scopedPool)?{address,chain,pool:scopedPool}:null);
    }
    scheduled=d.scheduled===true;
    chainInfo.dataset.state=d.status;
    chainInfo.dataset.scheduled=String(scheduled);
    const prefix=d.cached?'Saved observation · ':'';
    if(d.status==='FINALIZED'){
     chainInfo.textContent=prefix+'Solana · '+d.count+' positive owners · Finalized slot '+d.slot+' · '+time(d.observed)+' · Supply '+d.supply+' raw'+
      (d.pool?' · Verified CPMM '+d.pool:' · Pool attribution unverified');
     await root.RadarMintLookup?.(address,'solana',true);
     if(active()){
      showMovements(d);
      const history=root.RadarMintHistory?.(address);
      root.RadarWatchReview?.(d,history?.holders);
     }
     if(active()&&!paused&&d.pool){
      if(d.cached||readOnly)void sample({...d,scheduled:true});
      activity.textContent=readOnly?'Reading saved transaction evidence…':scheduled?'Server transaction check scheduled · Results pending.':'A bounded transaction sample will follow while this view remains open.';
      if(!readOnly||scheduled)sampleTimer=setTimeout(()=>sample(d),scheduled?125000:65000);
     }
    }else if(d.status==='CONTRACT'){
     const events=d.pool&&(d.pool===pool?.toLowerCase()||readOnly&&d.cached)?' · Factory-verified pool '+d.pool+' · Single-block buys / sells '+(d.BUY??'—')+' / '+(d.SELL??'—')+' · Deposits / withdrawals '+(d.DEPOSIT??'—')+' / '+(d.WITHDRAWAL??'—'):' · Pool not verified';
     chainInfo.textContent=prefix+chain+' · Finalized block '+d.block+' · '+time(d.observed)+' · '+d.source+' · Supply '+d.supply+' raw · '+d.decimals+' decimals'+events+' · Holder coverage unavailable';
     if(d.history){
      const {start,low,cumulative}=d.history;
      chainInfo.append(node('p','Partial transfer history · finalized blocks '+low+'–'+start+' · '+cumulative+' returned logs · Holder totals and trader attribution remain unverified.'));
      const cross=d.history.overlap;
      if(cross)chainInfo.append(node('p','Birdeye · '+cross.matched+' of '+cross.hints+' transaction references matched transfer logs for blocks '+cross.low+'–'+cross.high+' · Retrieved '+new Date(cross.retrieved*1000).toLocaleString()+'. A matching hash does not verify a swap or identify a buyer.'));
      const batch=d.history.reconciliation;
      const progress=d.history.balanceProgress;
      if(progress?.changed)chainInfo.append(node('p','Blocks '+progress.low+'–'+progress.high+
       ' · Canonical balances reconciled for '+progress.reconciled+' of '+progress.changed+
       ' addresses with net changes in returned logs. '+(progress.changed===progress.reconciled?
        'This covers this range only.':(progress.changed-progress.reconciled)+' pending before older blocks.')));
      else if(batch?.checked)chainInfo.append(node('p','Canonical balance changes reconciled for '+batch.checked+
       ' sampled address'+(batch.checked===1?'':'es')+' · Blocks '+batch.low+'–'+batch.high+' only.'));
      else chainInfo.append(node('p',d.history.checkHeld?'Balance reconciliation held. Transfer logs alone cannot verify balances.':'No reconciled participant balances in this batch.'));
      const transitions=d.history.transitions;
      if(transitions)chainInfo.append(node('p','Verified address changes in blocks '+progress.low+'–'+progress.high+
       ' · Became positive '+transitions.entered+' · Reached zero '+transitions.exited+
       ' · Remaining positive balances increased '+transitions.increased+' / decreased '+transitions.decreased+
       ' · Reconciled addresses only. Overall holder growth unavailable.'));
     }else if(d.historyHeld)chainInfo.append(node('p','Historical collection paused. The previous checkpoint is retained.'));
     if(d.transfers){
      const panel=node('details');
      panel.append(node('summary','Finalized transfer sample · '+d.transfers.length+' returned logs · '+d.balances.length+' balances checked'));
      panel.append(node('p','Block '+d.block+' · '+d.hash+' · One block only. Transfers do not establish purchases, full holder counts or personal identity.'));
      for(const row of d.balances){
       const hundredths=BigInt(d.supply)?BigInt(row.balance_raw)*10000n/BigInt(d.supply):null;
       const pct=hundredths===null?'undefined':hundredths===0n&&BigInt(row.balance_raw)>0n?'<0.01%':Number(hundredths)/100+'% (truncated)';
       panel.append(node('p',row.owner+' · '+row.balance_raw+' raw units · '+pct));
      }
      const base={ethereum:'etherscan.io',base:'basescan.org',bsc:'bscscan.com'}[chain];
      for(const t of d.transfers.slice(-20)){
       const link=node('a','Inspect log '+t.index+' ↗');link.href='https://'+base+'/tx/'+t.transaction;
       link.target='_blank';link.rel='noopener noreferrer';
       panel.append(node('p',t.sender+' → '+t.recipient+' · '+t.amount+' raw'),link);
      }
      if(d.transfers.length>20)panel.append(node('p','Latest 20 returned logs shown.'));
      movements.append(panel);
     }
    }else if(d.status==='PARTIAL'){
     chainInfo.textContent='Partial index coverage · Pages '+d.first+'–'+d.last+' · '+d.accounts+' account records returned'+
      (d.missing===null?'':' · '+d.missing+' balances withheld for missing amounts')+
      (d.distinct_accounts===undefined?'':' · Indexed traversal: '+d.distinct_accounts+' distinct accounts, '+d.duplicates+' repeats, '+d.conflicts+' conflicts')+
      ' · Finalized holder count unavailable'+(d.more?' · More pages pending':'');
     if(d.indexed_owners!==undefined){
      chainInfo.append(node('p','Partial index · '+d.indexed_owners.toLocaleString()+' distinct owner addresses across '+
       d.positive_accounts.toLocaleString()+' positive token accounts on pages 1–'+d.last+
       '. Conflicting accounts and missing balances excluded. Pages may come from different slots. Holder growth unavailable.'));
     }
     if(d.comparison){
      const {index_slot,index_raw,supply_raw}=d.comparison;
      const diff=BigInt(index_raw)-BigInt(supply_raw);
      chainInfo.append(node('p','Index watermark '+index_slot+' · Indexed balance '+index_raw+' raw · Finalized supply '+supply_raw+' raw · Difference '+diff+' raw · Index completeness unverified.'));
     }
    }else chainInfo.textContent=chain+' · '+({HELD:'Evidence did not reconcile or provider unavailable',UNAVAILABLE:'Provider unavailable',RETRY_LATER:'Request budget or cooldown active',LIMIT_EXCEEDED:'Account coverage exceeds current budget',SAVED:'Saved ledger only'}[d.status]||'Evidence unavailable')+'.';
    if(active()&&d.birdeye?.kind==='overview'){
     const b=d.birdeye,items=[];
     for(const [key,label] of [['price','Price $'],['liquidity','Liquidity $'],['holder','Holders '],['uniqueBuyer5m','5m buyers '],['uniqueSeller5m','5m sellers ']]){
      if(b[key]!==undefined)items.push(label+b[key].toLocaleString('en-US',{maximumSignificantDigits:9}));
     }
     if(items.length){
      const report=node('details');
      report.append(node('summary','Birdeye · provider report · retrieved '+new Date(b.retrieved*1000).toLocaleString()),
        node('span',items.join(' · ')+' · Independent verification pending. Excluded from alerts and PVI.'));
      chainInfo.append(report);
     }
    }
   }catch{if(active())chainInfo.textContent='On-chain refresh unavailable. Saved observations retain their original timestamps.';}
  }
  async function scanRisk(chain){
   if(readOnly||round>0)return;
   risk.textContent='Checking market and liquidity risk…';
   try{
    const response=await coldFetch('/api/radar/token-scan',{method:'POST',signal,cache:'no-store',
     headers:{'X-Radar-Scan':'1','Content-Type':'application/json'},body:JSON.stringify({chain,address})},risk);
    const data=await response.json();
    if(!active())return;
    if(!response.ok||data.status!=='OBSERVED'||data.identity.chain!==chain||
       !M.same(chain,address,data.identity.token)||!M.valid(chain,data.identity.pool))throw Error();
    const panel=node('details'),review=data.liquidity_review;
    panel.append(node('summary',review?'Liquidity risk · '+review.findings.length+' findings':'Risk review · Insufficient verified evidence'),
     node('p',data.source+' · '+time(data.observed_at_utc)+' · Pool '+data.identity.pool),
     node('p','Security clearance unavailable · PVI unissued'));
    if(review){
     panel.open=true;
     panel.append(node('p','Assessment · '+time(review.evaluated)));
     for(const f of review.findings){
      panel.append(node('p',f.kind==='reserve'?'Quote reserve fell '+f.percent.toFixed(2)+'% between slots '+f.start+' and '+f.end+'. Withdrawal unverified.':
       'Sell removed '+f.percent.toFixed(2)+'% of quote reserves at slot '+f.slot));
      if(f.kind==='sell')explorer(panel,f.signature,f.observed);
     }
    }
    risk.replaceChildren(panel);
   }catch{if(active())risk.textContent='Risk assessment unavailable · No security clearance.';}
  }
  if(sol)void scanRisk('solana');
  const parallel=sol?collect('solana'):null;
  let found,report;
  if(readOnly&&round===0){
   market.textContent='Saved token context · Submit to refresh market and risk observations.';
   pause.hidden=true;
  }else try{
   const r=await coldFetch('/api/public/market?'+new URLSearchParams({chain:network,address}),{headers:{'X-Radar-Public-Market':'1'},cache:'no-store',signal},market);
   const d=await r.json();if(!active())return;
   if(r.status===409&&d.status==='NETWORK_REQUIRED')choose.hidden=false;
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
  else if(found||network!=='auto'){void scanRisk(found?.chain||network);await collect(found?.chain||network,found?.pool);}
  else{
   chainInfo.textContent=choose.hidden?'Network not established. No indexed match or provider unavailable.':'Multiple networks matched. Choose a blockchain.';return;
  }
  if(!active())return;
  const scope=doc.getElementById('savedHistoryResults')?.dataset.researchScope;
  if((scope==='passport'||scope==='pvi'||legacy)&&root.RadarCachedHistory?.demandPassport){
   const history=sol&&root.RadarMintHistory?.(address);
   const summary=history?D.finalizedSummary(history.holders):null;
   const identity=found||{chain:network,token:address,pool:observation?.pool||'unavailable'};
   const panel=root.RadarCachedHistory.demandPassport(identity,summary,report,scope==='pvi');
   if(history?.holders?.length){
    const timeline=node('details');
    timeline.append(node('summary','Finalized holder timeline'));
    for(const point of history.holders.filter(h=>h.verification==='VERIFIED').sort((a,b)=>b.slot-a.slot).slice(0,20)){
     timeline.append(node('p',time(point.block_time_utc)+' · Slot '+point.slot+' · '+point.holder_count+' owners · '+point.source));
    }
    panel.append(timeline);
   }
   if(scope==='pvi'){
    panel.append(node('p','Qualification withheld · No approved score, independent attestation or trusted revocation decision.'));
   }
   if(summary&&observation?.slot===summary.slot){
    panel.append(node('p','Evidence version · Solana slot '+summary.slot+' · Raw top ten '+summary.top+
     ' · Largest owner '+summary.largest+' · Verified pool share '+(summary.pool??'unavailable')+
     ' · Unclassified '+(summary.unknown??'unavailable')));
    const totals=history.holders.find(h=>h.slot===summary.slot)?.owner_distribution;
    if(totals&&BigInt(totals.top_10_balance_raw)*100n>15n*BigInt(totals.total_supply_raw)){
     panel.append(node('p','Raw concentration exceeds the 15% positive monitoring ceiling. No security clearance.'));
    }
    bindSample=()=>panel.bindEvidence(summary,{observedSample});
    if(observedSample)bindSample();
   }else if(observation?.status==='CONTRACT'){
    panel.append(node('p','Evidence version · '+observation.chain+' finalized block '+observation.block+' · '+
     time(observation.observed)+' · '+observation.source+' · '+observation.supply+' raw supply · '+observation.decimals+
     ' decimals. A contract response alone cannot establish holder coverage or sellability.'));
    const h=observation.history,range=h?.balanceProgress;
    if(h)panel.append(node('p','Partial historical ledger · Blocks '+h.low+'–'+h.start+' · '+h.cumulative+
      ' returned transfer logs. This is separate from the finalized contract snapshot.'));
    if(range?.changed)panel.append(node('p','Canonical balance checks · '+range.reconciled+' of '+range.changed+
      ' addresses with net changes in blocks '+range.low+'–'+range.high+'. Full holder distribution unavailable.'));
    if(observation.historyHold)panel.append(node('p','Historical balance check held · '+observation.historyHold.reason+
      ' · '+observation.historyHold.calls+' RPC calls. The prior checkpoint is retained.'));
   }
   if(scope==='passport'||scope==='pvi')passport.append(panel);
   else{
    const compact=node('details');
    compact.append(node('summary','Living Token Passport · Evidence details'),panel);
    passport.append(compact);
   }
  }
  if(!active())return;
  if(context&&found?.chain===context.chain&&M.same(context.chain,found.token,context.address)){
   const pool=observation?.pool||found.pool;
   if(M.valid(context.chain,pool))root.RadarReviewScope?.remember({...context,pool});
  }
  if(!observation||!['FINALIZED','CONTRACT','PARTIAL'].includes(observation.status)){
   pause.hidden=true;progress.textContent='Automatic follow-up paused · Retry research manually.';
   return;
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
  later(follow,scheduled?(round===1&&sol?420000:355000):305000);
 }
 let context=null;
 const handoff='radar.research.next.v1';
 doc.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link||link.target||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  try{
   sessionStorage.removeItem(handoff);
   if(!context||context.address!==field.value.trim())return;
   const dest=new URL(link.href);
   if(dest.origin!==location.origin||dest.search||dest.hash||
     !/^\/frontend-v4-review\/pages\/(terminal|wallet|holders|liquidity|risk|passport|pvi|monitor)\.html$/.test(dest.pathname))return;
   sessionStorage.setItem(handoff,JSON.stringify({...context,path:dest.pathname,at:Date.now()}));
  }catch{ /* Storage disabled. Manual submissions remain available. */ }
 });
 function reset(){root.RadarReviewScope?.remember(null);root.RadarWatchReview?.(null);context=null;cancel();paused=false;round=0;choose.value='';delete chainInfo.dataset.state;}
 field.addEventListener('input',()=>{reset();later(()=>start(),700);});
 choose.onchange=()=>{if(choose.value)start(true);};
 form.addEventListener('submit',event=>{
  if(event.submitter===saved){
   clearTimeout(timer);
   if(!legacy&&root.RadarSavedLookup){
    event.preventDefault();
    root.RadarSavedLookup(field.value.trim(),D.ownerAddress(field.value.trim())?'solana':choose.value);
   }
   return;
  }
  event.preventDefault();event.stopImmediatePropagation();
  clearTimeout(timer);paused=false;round=0;
  if(!D.ownerAddress(field.value.trim())&&!M.valid('ethereum',field.value.trim())){
   reset();box.hidden=false;title.textContent='Enter a valid token address';
   market.textContent=chainInfo.textContent=progress.textContent='';
   passport.replaceChildren();activity.replaceChildren();pause.hidden=choose.hidden=true;return;
  }
  start(true);
 },true);
 // Reviewer-only metadata. Never merge cache candidates into fictional examples.
 if(doc.getElementById('radarRows')&&typeof root.renderRadarTable==='function'){
  const chains={solana:'SOL',base:'BASE',ethereum:'ETH',bsc:'BNB'};
  let state='Loading cached discovery…',rows=[],until=0,pending=false,cooldown=0;
  root.renderCachedDiscovery=(body,chain,risk)=>{
   const line=body.insertRow().insertCell();line.colSpan=8;
   const expired=until>0&&Date.now()>=until;
   line.textContent=(expired?'Historical · ':'' )+state;
   const reload=node('button','Refresh discovery');reload.type='button';reload.className='btn btn-outline';
   reload.disabled=pending||Date.now()<cooldown;reload.onclick=()=>load();line.append(' ',reload);
   if(expired||!rows.length)return;
   if(risk!=='ALL'){line.prepend('No verified risk classifications. ');return;}
   const seen=new Set();
   for(const asset of rows){
    if(asset?.source!=='CACHED_CANDIDATE_METADATA_ONLY'||asset.safety_status!=='UNVERIFIED'||
       !Object.hasOwn(chains,asset.chain)||!M.valid(asset.chain,asset.address)||
       (chain!=='ALL'&&chains[asset.chain]!==chain))continue;
    const address=asset.address,key=asset.chain+':'+(asset.chain==='solana'?address:address.toLowerCase());
    if(seen.has(key))continue;
    seen.add(key);
    const tr=body.insertRow();
    const label=tr.insertCell();label.textContent=asset.symbol+' · '+address.slice(0,6)+'…'+address.slice(-5);label.title=address;
    for(const text of [chains[asset.chain],'Unavailable','Unavailable','Unavailable','Unissued','Unverified'])
     tr.insertCell().textContent=text;
    const inspect=node('button','Research');inspect.type='button';inspect.className='btn btn-outline';
    inspect.onclick=()=>{
     if(Date.now()>=until)return root.renderRadarTable();
     clearTimeout(timer);reset();field.value=address;
     if(asset.chain!=='solana')choose.value=asset.chain;
     form.requestSubmit(scan);form.scrollIntoView({block:'start'});
    };
    tr.insertCell().append(inspect);
   }
   if(!seen.size)line.prepend('No matching candidates. ');
  };
  let retryTimer;
  async function load(retried=false){
   if(!navigator.onLine||pending||Date.now()<cooldown)return;
   clearTimeout(retryTimer);
   pending=true;rows=[];until=0;state='Checking discovery…';root.renderRadarTable();
   try{
    const response=await fetch('/api/radar/snapshot',{cache:'no-store',signal:AbortSignal.timeout(12500)});
    if(response.status===504)throw new DOMException('Discovery timeout','TimeoutError');
    const d=await response.json();
    if(response.status===429){
     const seconds=Number(response.headers.get('Retry-After'));
     cooldown=Date.now()+1000*(Number.isSafeInteger(seconds)&&seconds>0&&seconds<=86400?seconds:60);
     setTimeout(()=>root.renderRadarTable(),cooldown-Date.now()+100);
    }
    if(!navigator.onLine)throw Error('Offline');
    const at=Date.parse(d.scan_completed_at_utc),expires=Date.parse(d.expires_at_utc);
    const stamp=Number.isFinite(at)?' · '+new Date(at).toISOString():'';
    if(d.status==='EMPTY'&&response.ok){root.RadarFeed?.snapshot(d);state='No cached candidates';return;}
    if(d.status==='STALE'){root.RadarFeed?.snapshot(d);state='Expired discovery'+stamp;return;}
    if(!response.ok||d.status!=='READY'||d.security_clearance!==false||d.transaction_authorized!==false||
       !['AUTHENTICATED_RADAR_CACHE_NOT_INDEPENDENT_CHAIN_VERIFICATION','DEXSCREENER_PROFILE_METADATA_ONLY'].includes(d.source)||
       !Array.isArray(d.tokens)||d.tokens.length>100||!(at<=Date.now()&&expires>Date.now()&&expires-at<=300000))
     throw Error('DISCOVERY_HELD');
    root.RadarFeed?.snapshot(d);rows=d.tokens;until=expires;state=(d.source==='DEXSCREENER_PROFILE_METADATA_ONLY'?'DexScreener profiles · Unverified leads · Retrieved':'Cached candidates · Metadata only')+stamp;
    setTimeout(()=>root.renderRadarTable(),until-Date.now()+50);
   }catch(error){
    state='Standby — Live Feed Disconnected';
    root.RadarFeed?.disconnect();
    if(navigator.onLine&&!retried&&error.name==='TimeoutError'){
     state+=' · One retry scheduled';
     retryTimer=setTimeout(()=>{
      if(!doc.hidden)load(true);
      else{state='Standby — Live Feed Disconnected';root.renderRadarTable();}
     },11000);
    }
   }
   finally{pending=false;root.renderRadarTable();}
  }
  root.RadarRefreshDiscovery=()=>load();
  root.addEventListener('offline',()=>{clearTimeout(retryTimer);rows=[];until=0;state='Standby — Live Feed Disconnected';root.renderRadarTable();});
  if(navigator.onLine)load();else root.dispatchEvent(new Event('offline'));
 }
 try{
  const fromScanner='radar.staging.next.v1';
  const intent=sessionStorage.getItem(fromScanner);
  sessionStorage.removeItem(fromScanner);
  if(intent&&location.pathname==='/frontend-v4-review/pages/terminal.html'&&!field.value){
   const item=JSON.parse(intent),elapsed=Date.now()-item.at;
   if(Number.isSafeInteger(item.at)&&elapsed>=0&&elapsed<60000&&typeof item.address==='string'&&
      ['auto','solana','ethereum','base','bsc'].includes(item.chain)&&
      M.valid(item.chain==='auto'?'ethereum':item.chain,item.address)){
    sessionStorage.removeItem(handoff);
    field.value=item.address;
    if(!['auto','solana'].includes(item.chain))choose.value=item.chain;
    start(true,false);
    return;
   }
  }
  const raw=sessionStorage.getItem(handoff);
  sessionStorage.removeItem(handoff);
  const c=JSON.parse(raw);
  if(c&&c.path===location.pathname&&!field.value&&Number.isSafeInteger(c.at)&&
    Date.now()>=c.at&&Date.now()-c.at<60000&&typeof c.address==='string'&&
    ['solana','ethereum','base','bsc'].includes(c.chain)&&M.valid(c.chain,c.address)){
   field.value=c.address;
   if(c.chain!=='solana')choose.value=c.chain;
   start(true,true);
  }
 }catch{ /* No trusted handoff. */ }
})(window);
