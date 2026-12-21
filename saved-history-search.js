(function(root){
 'use strict';
 const doc=root.document,button=doc?.getElementById('savedHistorySearch'),status=doc?.getElementById('savedHistoryStatus'),host=doc?.getElementById('savedHistoryResults'),M=root.RadarUnifiedSearch;
 if(!button||!status||!host||!M)return;
 const automaticPool=host.dataset?.poolSelection==='automatic';
 const walletOnly=['wallet-dna','monitor'].includes(host.dataset?.researchScope);
 const holdersOnly=host.dataset?.researchScope==='holders';
 const solanaOnly=walletOnly||holdersOnly;
 const savedView=['liquidity','risk','passport','pvi'].find(view=>view===host.dataset?.researchScope);
 let generation=0,controller=null,retryAt=0,state=null;
 const element=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
 const fallbackMessage='No indexed or returned saved pools matched this exact address. Missing evidence does not mean zero liquidity or a safe contract.';
 function render(){
  if(!state||state.marketPending||state.savedPending)return;
  const current=state;
  const restoreNetworkFocus=doc.activeElement?.id==='savedChainSelect';
  host.replaceChildren();
  const savedNote=current.savedStatus==='RETRY_LATER'?' Saved-history HTTP429 cooldown remains active for '+Math.max(0,Math.ceil((retryAt-Date.now())/1000))+' seconds.':'';
  let rows;try{rows=M.merge(current.address,current.pairs,current.targets);}catch{status.textContent='Discovery identities conflict or exceed the request budget. Evidence is unavailable.';return;}
  const choice=automaticPool?M.automaticSavedPool(rows,current.chosenChain||current.chain,current.preferredPool):M.choose(rows,current.chosenChain||current.chain);
  if(!rows.length){status.textContent=(current.savedOK?(current.savedOnly||current.marketStatus==='READY'?fallbackMessage:'No saved pools returned. Indexed discovery is unavailable, so no complete search result or zero value is inferred.'):'Saved evidence is unavailable; no complete discovery result can be established.')+savedNote;return;}
  let chainChoice=null;
  if(!current.chain&&choice.chains.length>1){
   const label=element('label','Matching networks — choose one evidence context');chainChoice=element('select');chainChoice.id='savedChainSelect';label.htmlFor=chainChoice.id;
   const empty=element('option','Choose a network');empty.value='';chainChoice.append(empty);
   for(const chain of choice.chains){const option=element('option',chain);option.value=chain;chainChoice.append(option);}
   chainChoice.value=choice.chain;host.append(label,chainChoice);
   if(restoreNetworkFocus)chainChoice.focus();
   chainChoice.addEventListener('change',()=>{current.chosenChain=chainChoice.value;current.preferredPool=null;render();});
  }
  if(choice.requires_choice){status.textContent='This address matches '+choice.chains.length+' networks. Choose a network; histories are never merged across chains.'+savedNote;return;}
  if(!choice.pools.length){status.textContent='No matching pool returned for the selected network. Other chains were not substituted.'+savedNote;return;}
  if(automaticPool){
   const selected=choice.selected;
   if(!selected){
    const message=choice.reason==='EXACT_POOL_MISSING'?'The exact requested pool has no returned saved evidence. Another pool was not substituted.':'Saved evidence HELD: conflicting or unvalidated records cannot be loaded automatically.';
    status.textContent=message+savedNote;return;
   }
   const card=element('article');card.className='research-pool selected-evidence-context v4-auto-pool-context';
   card.dataset.chain=choice.chain;card.dataset.token=current.address;card.dataset.pool=selected.pool_address;
   const identities=element('dl');
   identities.append(element('dt','Network'),element('dd',choice.chain),
    element('dt','Token address'),element('dd',current.address),
    element('dt','Automatically selected pool address'),element('dd',selected.pool_address));
   card.append(element('h3','Saved token research'),identities);
   card.append(element('p',choice.reason==='HISTORICAL_REPORTED_LIQUIDITY'?'Automatically selected using the highest available saved, provider-reported liquidity. Historical liquidity is not current or executable liquidity.':choice.reason==='EXACT_SAVED_TARGET'?'Loaded the exact saved report identity from this bookmark.':'Liquidity ranking unavailable. Automatically selected the most recent eligible saved context; liquidity remains unverified.'));
   if(selected.observed_at_utc)card.append(element('p','Historical market observation · Original saved metadata time: '+selected.observed_at_utc));
   if(selected.saved_window)card.append(element('p','Returned saved window: '+selected.saved_window.observations+' observations · '+selected.saved_window.first+' → '+selected.saved_window.last+'. This cache window is not the total database history.'));
   host.append(card);
   root.RadarCachedHistory?.mount(card,{auto:current.savedOK&&selected.saved});
   status.textContent='Automatic saved liquidity pool detection completed. Original timestamps and verification states remain authoritative. No fresh scan was started.'+savedNote;
   return;
  }
  const select=element('select'),label=element('label','Selected pool — ranked by available reported liquidity');select.id='savedPoolSelect';label.htmlFor=select.id;
  for(const pool of choice.pools){
   const value=pool.liquidity_usd===null?'Liquidity unknown':'$'+pool.liquidity_usd.toLocaleString('en-US',{maximumFractionDigits:2});
   const option=element('option',pool.pool_address+' · '+value+' · '+pool.liquidity_basis+(pool.saved_held?' · saved evidence HELD':pool.saved?' · saved':' · indexed only'));
   option.value=pool.pool_address;select.append(option);
  }
  if(current.preferredPool){
   const match=choice.pools.find(x=>M.same(choice.chain,x.pool_address,current.preferredPool));
   if(!match){status.textContent='The exact requested pool has no returned saved evidence. Another pool was not substituted.';host.replaceChildren();return;}
   select.value=match.pool_address;
  }else{
   const usable=choice.pools.find(pool=>pool.saved&&!pool.saved_held);
   if(usable)select.value=usable.pool_address;
  }
  const detail=element('div');
  const readOnly=host.dataset?.poolDisplay==='readonly';
  const indicator=element('output');
  if(readOnly){
   select.hidden=true;
   select.style.display='none';
   indicator.className='selected-pool-indicator';
   indicator.setAttribute('aria-label','Selected liquidity pool');
   host.append(indicator,select,detail);
  }else host.append(label,select,detail);
  function show(){
   const selected=choice.pools.find(x=>M.same(choice.chain,x.pool_address,select.value));if(!selected)return;
   if(readOnly)indicator.textContent=(current.preferredPool?'Saved link':'Auto-selected')+' · '+choice.chain+' · '+selected.pool_address;
   const card=element('article');card.className='research-pool selected-evidence-context';card.dataset.chain=choice.chain;card.dataset.token=current.address;card.dataset.pool=selected.pool_address;
   card.append(element('h3','Selected evidence context'),element('p',choice.chain+' · Token '+current.address+' · Pool '+selected.pool_address),element('p','Available liquidity is provider-reported and may be historical. Unknown is not zero. Saved windows do not establish current holders, buyer growth, security or a passport.'));
   if(selected.observed_at_utc)card.append(element('p','Historical market observation · Original saved metadata time: '+selected.observed_at_utc));
   if(selected.saved_window)card.append(element('p','Returned saved window: '+selected.saved_window.observations+' observations · '+selected.saved_window.first+' → '+selected.saved_window.last+'. This cache window is not the total database history.'));
   detail.replaceChildren(card);
   if(!selected.saved)card.append(element('p',current.savedOK?'No returned saved observations match this exact pool. An indexed listing is not saved evidence.':'Saved evidence could not be checked for this pool; it is not labelled empty.'));
   if(selected.saved_held){
    const held=element('p','Saved evidence HELD: conflicting or unvalidated records cannot be loaded automatically. Any indexed liquidity shown is a separate provider-reported observation, not clearance.');
    held.className='history-held';held.setAttribute('role','alert');card.append(held);
   }else root.RadarCachedHistory?.mount(card,{auto:!walletOnly&&current.savedOK&&selected.saved,walletOnly,holdersOnly,savedView});
   status.textContent=(selected.saved_held?'Discovery completed; saved evidence HELD for this exact chain and pool.':current.savedOnly?'Saved pools loaded independently of market refresh.':current.marketStatus==='READY'?'Indexed and saved discovery completed for the selected evidence context.':'Saved target discovery completed; indexed discovery remains unavailable.')+(current.savedOK?' Original times remain authoritative.':' Saved evidence remains unavailable.')+savedNote;
  }
  select.addEventListener('change',()=>{const query=new URLSearchParams({source:current.savedOnly?'saved':'unified',chain:choice.chain,address:current.address,pool:select.value});root.history.replaceState(null,'',root.location.pathname+'?'+query+(root.location.hash||''));current.preferredPool=select.value;show();});
  show();
 }
 // A mint is sufficient for owner balances, even when no pool is indexed.
 let ledger;
 function clearLedger(){ledger?.abort();ledger=null;doc.getElementById('mintLedger')?.remove();}
 // Allow a sleeping TEST engine to start across two 16s gateway deadlines.
 async function savedRead(url,options,isCurrent,message){
  for(let attempt=0;;attempt++){
   const response=await fetch(url,options);
   if(response.status!==504||response.headers.get('Retry-After')||attempt===2)return response;
   await response.body?.cancel().catch(()=>{});
   if(!isCurrent()||options.signal.aborted)throw Error('Cancelled');
   message.textContent='Saved service is starting or slow. Retrying read '+(attempt+1)+' of 2. No scan started.';
   await new Promise(resolve=>setTimeout(resolve,attempt?2000:750));
   if(!isCurrent()||options.signal.aborted)throw Error('Cancelled');
  }
 }
 async function lookupMint(address,chain){
  clearLedger();
  const D=root.RadarHolderDistribution;
  if(!root.RADAR_CACHED_HISTORY_ENABLED||!D?.ownerAddress(address)||(chain&&chain!=='solana')||
     host.dataset?.researchScope==='monitor'||(savedView&&!['passport','risk'].includes(savedView)))return;
  const control=ledger=new AbortController();
  control.address=address;
  const box=element('section');box.id='mintLedger';
  box.setAttribute('data-research-views','overview holders wallet-dna passport risk');
  const message=element('p','Reading finalized mint evidence…');
  box.append(element('h3','Holder intelligence · Solana'),element('p',address),
   element('p','Research executed · '+D.utc(new Date())),message);
  if(savedView==='passport')host.after(box);else host.before(box);
  const timeout=setTimeout(()=>control.abort(),55000);
  try{
   const url='/api/radar/holder-history?'+new URLSearchParams({chain:'solana',address});
   const response=await savedRead(url,{credentials:'same-origin',cache:'no-store',signal:control.signal},()=>control===ledger,message);
   const data=await response.json();
   if(control!==ledger)return;
   if(!response.ok||data.chain!=='solana'||data.token_address!==address||data.status!=='READY')throw Error();
   const summary=D.finalizedSummary(data.holders);
   if(!summary)throw Error();
   message.textContent='Finalized observation · '+D.utc(summary.blockTime)+' · Independent of market indexing';
   const details=element('details');
   details.append(element('summary','Inspect '+summary.count+' wallets, token accounts, balances and supply shares'));
   D.mount(details,data);
   details.querySelector('.holder-distribution-workspace').removeAttribute('data-research-views');
   box.append(D.summaryPanel(data),details);
   box.dataset.ready='true';
   control.data=data;
   root.dispatchEvent(new CustomEvent('radar:mint-loaded',{detail:address}));
  }catch{
   if(control===ledger)message.textContent='Finalized mint evidence unavailable. No zero balance inferred.';
  }finally{clearTimeout(timeout);}
 }
 root.RadarMintLookup=lookupMint;
 root.RadarMintHistory=address=>ledger?.address===address?ledger.data:null;
 doc.getElementById('address')?.addEventListener?.('input',clearLedger);
 doc.getElementById('network')?.addEventListener?.('change',clearLedger);
 async function begin({address,chain='',seq=null,pairs=[],marketPending=false,savedOnly=true,preferredPool=null,marketStatus='READY'}){
  if(!root.RADAR_CACHED_HISTORY_ENABLED){status.textContent='Saved research requires the authenticated test gateway.';return;}
  chain=M.canonical(chain);
  lookupMint(address,chain);
  if(solanaOnly&&chain!=='solana'){status.textContent='Select Solana for this saved evidence workspace.';return;}
  if(!M.CHAINS.some(c=>M.valid(c,address))||(chain&&!M.CHAINS.includes(chain))){status.textContent='Enter an exact supported token address or choose a supported network.';return;}
  if(chain&&!M.valid(chain,address)){status.textContent='Address format does not match the selected network.';return;}
  if(preferredPool&&!M.CHAINS.some(c=>M.valid(c,preferredPool))){status.textContent='Requested pool address is malformed. No pool was substituted or requested.';return;}
  if(Date.now()<retryAt){++generation;controller?.abort();state=null;host.replaceChildren();button.disabled=false;status.textContent='Saved-history cooldown remains active. Retry after '+Math.ceil((retryAt-Date.now())/1000)+' seconds.';return;}
  const run=++generation;controller?.abort();const activeController=new AbortController();controller=activeController;const signal=activeController.signal;
  state={run,seq,address,chain,pairs,targets:[],marketPending,savedPending:true,savedOK:false,savedOnly,preferredPool,marketStatus,savedStatus:'PENDING'};
  const current=state;button.disabled=true;host.replaceChildren();status.textContent=savedOnly?'Looking up saved pools. No fresh scan is running…':'Discovering exact chain and pool identities with bounded requests…';
  const timer=setTimeout(()=>activeController.abort(),savedOnly?55000:8500);
  try{
   const url=chain?'/api/radar/history-pools?'+new URLSearchParams({chain,address}):'/api/radar/history-targets?'+new URLSearchParams({address});
   const options={credentials:'same-origin',cache:'no-store',signal};
   const response=savedOnly?await savedRead(url,options,()=>run===generation,status):await fetch(url,options);
   if(run!==generation)return;
   if(signal.aborted)throw Error('Deadline exceeded');
   if(response.status===429){const failure=await response.json().catch(()=>null);if(run!==generation)return;current.savedStatus='RETRY_LATER';const text=response.headers.get('Retry-After')||'',seconds=/^\d+$/.test(text)?Number(text):Math.ceil((Date.parse(text)-Date.now())/1000);retryAt=Date.now()+(Number.isSafeInteger(seconds)&&seconds>0?seconds:30)*1000;status.textContent='Saved-history service returned HTTP429. Retry after '+Math.ceil((retryAt-Date.now())/1000)+' seconds. Source: '+({GATEWAY_COOLDOWN:'gateway cooldown',RADAR_APPLICATION:'Radar application'}[failure?.diagnostic?.origin]||'upstream layer unconfirmed')+'.';return;}
   if(response.status===504){current.savedStatus='BACKEND_TIMEOUT';status.textContent='Saved-pool lookup timed out. Try Saved History again. No fresh scan was started by this lookup.';return;}
   if(response.status===401||response.status===403){current.savedStatus='BACKEND_AUTH_REQUIRED';status.textContent='Sign in to the authenticated test gateway to read saved history.';return;}
   const data=await response.json();if(run!==generation)return;
   if(!response.ok||!['READY','EMPTY'].includes(data.status)){current.savedStatus='UNAVAILABLE';throw Error('Unavailable');}
   if(chain){
    if(data.chain!==chain||!M.same(chain,data.token_address,address)||!Array.isArray(data.pools)||data.pools.length>200)throw Error('Wrong identity');
    current.targets=data.pools.map(x=>({...x,chain,asset_address:address,status:x.status==='EVIDENCE_HELD'?'EVIDENCE_HELD':'SAVED'}));
   }else{
    if(data.asset_address!==address||!Array.isArray(data.targets)||data.targets.length>200)throw Error('Wrong identity');current.targets=data.targets;
   }
   M.merge(address,[],current.targets);current.savedOK=true;current.savedStatus=data.status;
  }catch{current.savedStatus=signal.aborted?'BACKEND_TIMEOUT':'UNAVAILABLE';if(run===generation)status.textContent=signal.aborted?'Saved-history request timed out. No empty result is inferred.':'Saved-history retrieval is unavailable or its identity could not be validated.';}
  finally{clearTimeout(timer);if(run===generation){current.savedPending=false;button.disabled=false;if(current.savedOK||current.pairs.length)render();}}
 }
 function manual(){
  if(typeof root.dispatchEvent==='function'&&typeof Event==='function')root.dispatchEvent(new Event('radar:saved-only'));
  return begin({address:doc.getElementById('address').value.trim(),chain:automaticPool?'':doc.getElementById('network').value,savedOnly:true});
 }
 function market(detail){
  if(detail.phase==='loading')return begin({address:detail.address,chain:detail.chain,seq:detail.seq,marketPending:true,savedOnly:false});
  if(!state||state.savedOnly||state.seq!==detail.seq)return;
  state.pairs=detail.pairs||[];state.marketStatus=detail.market_status||'READY';state.marketPending=false;render();
 }
 if(!solanaOnly&&!savedView){
  const form=doc.getElementById('savedHistoryForm');
  if(form)form.addEventListener('submit',event=>{event.preventDefault();return manual();});
  else button.addEventListener('click',manual);
  root.addEventListener?.('radar:market-search',event=>market(event.detail));
 }
 const query=new URLSearchParams(root.location?.search||'');
 if(query.get('source')==='saved'){
  const address=query.get('address')||'',chain=query.get('chain')||'',preferredPool=query.get('pool');
  doc.getElementById('address').value=address;doc.getElementById('network').value=chain;
  const walletPool=doc.getElementById('walletPool');
  if(walletOnly&&walletPool&&preferredPool){
   walletPool.value=preferredPool;
   lookupMint(address,chain);
   if(!root.RADAR_CACHED_HISTORY_ENABLED){status.textContent='Saved research requires the authenticated test gateway.';return;}
   if(chain!=='solana'||!M.valid('solana',address)||!M.valid('solana',preferredPool)){
    status.textContent='Enter an exact Solana mint and pool address.';return;
   }
   const card=element('article');
   card.className='research-pool selected-evidence-context';
   card.dataset.chain=chain;card.dataset.token=address;card.dataset.pool=preferredPool;
   card.append(element('h3','Exact saved evidence request'),element('p','Mint '+address+' · Requested pool '+preferredPool),
    element('p','The pool scopes the query. Saved wallet relationships describe mint-level transfers and do not establish pool activity.'));
   host.replaceChildren(card);
   root.RadarCachedHistory?.mount(card,{walletOnly:true});
   status.textContent='Exact addresses selected. Load saved evidence to check this mint and pool.';
   return;
  }
  begin({address,chain,preferredPool,savedOnly:true});
 }else if(!solanaOnly&&!savedView&&root.RadarUnifiedMarketState){const detail=root.RadarUnifiedMarketState;begin({address:detail.address,chain:detail.chain,seq:detail.seq,pairs:detail.pairs||[],marketPending:detail.phase==='loading',savedOnly:false,preferredPool:query.get('pool'),marketStatus:detail.market_status||'READY'});}
})(window);

