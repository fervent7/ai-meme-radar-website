(function(root){
 'use strict';
 const doc=root.document,button=doc?.getElementById('savedHistorySearch'),status=doc?.getElementById('savedHistoryStatus'),host=doc?.getElementById('savedHistoryResults');
 if(!button||!status||!host)return;
 let generation=0,controller=null,retryAt=0;
 const valid=(chain,value)=>typeof value==='string'&&(chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[a-fA-F0-9]{40}$/).test(value);
 const same=(chain,a,b)=>chain==='solana'?a===b:a.toLowerCase()===b.toLowerCase();
 const element=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
 async function lookup(preferredPool){
  if(!root.RADAR_CACHED_HISTORY_ENABLED){status.textContent='Saved research requires the authenticated test gateway.';return;}
  const chain=doc.getElementById('network').value,address=doc.getElementById('address').value.trim();
  if(!['bsc','solana','base','ethereum'].includes(chain)||!valid(chain,address)){status.textContent='Select one supported network and enter its exact token address for saved history.';return;}
  if(preferredPool&&!valid(chain,preferredPool)){status.textContent='Requested pool address is malformed. No pool was substituted or requested.';return;}
  if(Date.now()<retryAt){status.textContent='Saved-history cooldown remains active. Retry after '+Math.ceil((retryAt-Date.now())/1000)+' seconds.';return;}
  const run=++generation;controller?.abort();const activeController=new AbortController();controller=activeController;const signal=activeController.signal;
  button.disabled=true;host.replaceChildren();status.textContent='Loading saved pool identities; market refresh is not required…';
  const timer=setTimeout(()=>activeController.abort(),8500);
  try{
   const response=await fetch('/api/radar/history-pools?'+new URLSearchParams({chain,address}),{credentials:'same-origin',cache:'no-store',signal});
   if(response.status===429){const diagnostic=(await response.json().catch(()=>null))?.diagnostic;
    const origin={GATEWAY_COOLDOWN:'gateway cooldown',UPSTREAM_UNATTRIBUTED:'upstream layer unconfirmed',RADAR_APPLICATION:'Radar application'}[diagnostic?.origin]||'origin unconfirmed';
    const header=response.headers.get('Retry-After')||'';const raw=/^\d+$/.test(header)?Number(header):Math.ceil((Date.parse(header)-Date.now())/1000);retryAt=Date.now()+(Number.isSafeInteger(raw)&&raw>0?raw:30)*1000;status.textContent='Saved-history service returned HTTP429. No market-provider cause is established. Retry after '+Math.ceil((retryAt-Date.now())/1000)+' seconds. Source: '+origin+'.'+(typeof diagnostic?.request_id==='string'&&/^[a-f0-9-]{36}$/.test(diagnostic.request_id)?' Request: '+diagnostic.request_id+'.':'');return;}
   if(response.status===401||response.status===403){status.textContent='Sign in to the authenticated test gateway to read saved history.';return;}
   const data=await response.json();if(run!==generation)return;
   if(!response.ok||!['READY','EMPTY'].includes(data.status))throw Error('Unavailable');
   if(data.status==='EMPTY'){status.textContent='No saved pools returned for '+chain+' · '+address+'. This does not establish current market or security status.';return;}
   if(data.chain!==chain||!same(chain,data.token_address,address)||!Array.isArray(data.pools)||!data.pools.length||data.pools.length>200||data.pools.some(p=>!valid(chain,p.pool_address)))throw Error('Wrong identity');
   const select=element('select'),label=element('label','Saved pool (original evidence only)');select.id='savedPoolSelect';label.htmlFor=select.id;
   for(const pool of data.pools){const option=element('option',pool.pool_address+' · '+pool.status+' · '+pool.returned_observations+' returned observations');option.value=pool.pool_address;select.append(option);}
   if(preferredPool){const found=data.pools.find(p=>same(chain,p.pool_address,preferredPool));if(!found){status.textContent='The exact requested pool has no returned saved evidence. Another pool was not substituted.';return;}select.value=found.pool_address;}
   const detail=element('div');host.append(label,select,detail);
   function show(){
    const card=element('article');card.className='research-pool';card.dataset.chain=chain;card.dataset.token=address;card.dataset.pool=select.value;
    card.append(element('h3','Saved evidence context'),element('p',chain+' · Token '+address+' · Pool '+select.value),element('p','Historical records only. Returned observations are a bounded window, not a total SQL count or current verification.'));
    detail.replaceChildren(card);root.RadarCachedHistory.mount(card,{auto:true});
   }
   select.addEventListener('change',()=>{const query=new URLSearchParams({source:'saved',chain,address,pool:select.value});root.history.replaceState(null,'',root.location.pathname+'?'+query+root.location.hash);show();});show();status.textContent='Saved pools loaded independently of market refresh. Selected pool identity is shown below.';
  }catch{if(run===generation)status.textContent=signal.aborted?'Saved-history request timed out. No empty result is inferred.':'Saved-history retrieval is unavailable or its identity could not be validated.';}
  finally{clearTimeout(timer);if(run===generation)button.disabled=false;}
 }
 button.addEventListener('click',()=>lookup());
 const query=new URLSearchParams(root.location?.search||'');
 if(query.get('source')==='saved'){
  doc.getElementById('address').value=query.get('address')||'';doc.getElementById('network').value=query.get('chain')||'';lookup(query.get('pool')||undefined);
 }
})(window);
