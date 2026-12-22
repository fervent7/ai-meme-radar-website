(function(root){
 'use strict';
 const CHAINS=['solana','bsc','base','ethereum','arbitrum','polygon','avalanche','optimism','linea','zksync_era','fantom','mantle','cronos','robinhood'];
 const canonical=chain=>chain==='zksync'?'zksync_era':String(chain||'');
 const valid=(chain,value)=>typeof value==='string'&&(chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[a-fA-F0-9]{40}$/).test(value);
 const same=(chain,a,b)=>typeof a==='string'&&typeof b==='string'&&(chain==='solana'?a===b:a.toLowerCase()===b.toLowerCase());
 const amount=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e18?value:null;
 function merge(address,pairs=[],targets=[]){
  if(!Array.isArray(pairs)||!Array.isArray(targets)||pairs.length>200||targets.length>200)throw Error('Discovery budget exceeded');
  const pools=new Map();
  function get(chain,pool){
   const key=chain+':'+(chain==='solana'?address:address.toLowerCase())+':'+(chain==='solana'?pool:pool.toLowerCase());
   if(!pools.has(key))pools.set(key,{chain,asset_address:address,pool_address:pool,indexed:false,saved:false,saved_held:false,saved_window:null,indexed_liquidity:null,saved_liquidity:null,observed_at_utc:null});
   return pools.get(key);
  }
  for(const pair of pairs){
   const chain=canonical(pair?.chainId),pool=pair?.pairAddress;
   if(!CHAINS.includes(chain)||!valid(chain,address)||!valid(chain,pool)||![pair.baseToken?.address,pair.quoteToken?.address].some(x=>same(chain,x,address)))continue;
   const row=get(chain,pool),value=amount(pair.liquidity?.usd);
   if(row.indexed&&row.indexed_liquidity!==value){row.indexed_liquidity=null;row.indexed_conflict=true;}
   else if(!row.indexed_conflict)row.indexed_liquidity=value;
   row.indexed=true;
  }
  const savedKeys=new Set();
  for(const target of targets){
   const chain=canonical(target?.chain),pool=target?.pool_address;
   if(!CHAINS.includes(chain)||!valid(chain,address)||!valid(chain,pool)||!same(chain,target.asset_address,address))throw Error('Saved identity mismatch');
   const row=get(chain,pool),key=chain+':'+(chain==='solana'?pool:pool.toLowerCase());
   if(savedKeys.has(key))throw Error('Duplicate saved identity');savedKeys.add(key);
   row.saved=true;row.saved_held=target.status!=='SAVED';
   row.saved_liquidity=!row.saved_held&&target.liquidity_source==='HISTORICAL_DEXSCREENER_REPORTED'?amount(target.liquidity_usd):null;
   row.observed_at_utc=row.saved_held?null:target.latest_observed_at_utc||null;row.saved_status=row.saved_held?'EVIDENCE_HELD':'SAVED';
   if(!row.saved_held&&target.window_basis==='RETURNED_CACHE_WINDOW_NOT_TOTAL_DATABASE_HISTORY'&&
      Number.isSafeInteger(target.returned_observations)&&target.returned_observations>0&&target.returned_observations<=24&&
      typeof target.first_observed_at_utc==='string'&&Number.isFinite(Date.parse(target.first_observed_at_utc))&&
      typeof row.observed_at_utc==='string'&&Number.isFinite(Date.parse(row.observed_at_utc))&&
      Date.parse(target.first_observed_at_utc)<=Date.parse(row.observed_at_utc)){
    row.saved_window={observations:target.returned_observations,first:target.first_observed_at_utc,last:row.observed_at_utc};
   }
  }
  for(const row of pools.values()){
   row.liquidity_usd=row.indexed_liquidity!==null?row.indexed_liquidity:row.saved_liquidity;
   row.liquidity_basis=row.indexed_liquidity!==null?'INDEXED_REPORTED':row.saved_liquidity!==null?'HISTORICAL_SAVED_REPORTED':'UNKNOWN';
  }
  return [...pools.values()].sort((a,b)=>a.chain.localeCompare(b.chain)||((a.liquidity_usd===null)-(b.liquidity_usd===null))||((b.liquidity_usd??0)-(a.liquidity_usd??0))||a.pool_address.localeCompare(b.pool_address));
 }
 function choose(rows,override=''){
  const scope=canonical(override),choices=[...new Set(rows.map(x=>x.chain))];
  const selected=scope||(choices.length===1?choices[0]:'');
  return {chains:choices,chain:selected,requires_choice:!scope&&choices.length>1,pools:rows.filter(x=>x.chain===selected)};
 }
 // Deterministic automatic selection for the legacy and specialized evidence views.
 // The existing ordering is retained; saved usable identities beat indexed-only contexts.
 function selectEvidencePool(choice,preferredPool=null){
  if(choice.requires_choice||!choice.pools.length)return null;
  if(preferredPool)return choice.pools.find(row=>same(choice.chain,row.pool_address,preferredPool))||null;
  return choice.pools.find(row=>row.saved&&!row.saved_held)||choice.pools[0];
 }
 // Saved-only ranking never borrows indexed liquidity or mutates retained targets.
 function automaticSavedPool(rows,chain='',preferredPool=null){
  const choice=choose(rows.filter(row=>row.saved),chain);
  if(choice.requires_choice)return {...choice,selected:null,reason:'NETWORK_REQUIRED'};
  if(preferredPool){
   const exact=choice.pools.find(row=>same(choice.chain,row.pool_address,preferredPool));
   return {...choice,selected:exact&&!exact.saved_held?exact:null,reason:!exact?'EXACT_POOL_MISSING':exact.saved_held?'EVIDENCE_HELD':'EXACT_SAVED_TARGET'};
  }
  const usable=choice.pools.filter(row=>!row.saved_held);
  const time=row=>Number.isFinite(Date.parse(row.observed_at_utc))?Date.parse(row.observed_at_utc):0;
  usable.sort((a,b)=>((a.saved_liquidity===null)-(b.saved_liquidity===null))||((b.saved_liquidity??0)-(a.saved_liquidity??0))||(time(b)-time(a))||a.pool_address.localeCompare(b.pool_address));
  const selected=usable[0]||null;
  return {...choice,selected,reason:selected?(selected.saved_liquidity===null?'LATEST_SAVED_CONTEXT':'HISTORICAL_REPORTED_LIQUIDITY'):choice.pools.length?'EVIDENCE_HELD':'EMPTY'};
 }
 function createIndexedReader({request=fetch,clock=Date.now}={}){
  const pending=new Map(),cache=new Map();let until=0;
  const response=value=>new Response(value.body,{status:value.status,headers:value.headers});
  return async function read(address){
   if(!CHAINS.some(chain=>valid(chain,address)))throw Error('Invalid asset address');
   if(clock()<until)return new Response('',{status:429,headers:{'Retry-After':String(Math.ceil((until-clock())/1000))}});
   const key=/^0x/i.test(address)?address.toLowerCase():address;
   if(pending.has(key))return response(await pending.get(key));
   const saved=cache.get(key);if(saved&&clock()<saved.until)return response(saved.value);
   if(pending.size>=2)return new Response('',{status:503});
   const task=(async()=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
    try{
     async function readWindow(url,direct=false){
     const upstream=await request(url,{signal:controller.signal,cache:'no-store',redirect:'error'});
     if(!upstream.ok){
      const headers={};await upstream.body?.cancel();
      if(upstream.status===429){const raw=upstream.headers.get('Retry-After')||'',seconds=/^\d+$/.test(raw)?Number(raw):Math.ceil((Date.parse(raw)-clock())/1000);const wait=Number.isSafeInteger(seconds)&&seconds>0?seconds:60;until=clock()+wait*1000;headers['Retry-After']=String(wait);}
      return {status:upstream.status,body:'',headers};
     }
     const reader=upstream.body?.getReader();if(!reader)throw Error('No indexed response');
     const chunks=[];let length=0;
     try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>1048576){await reader.cancel();throw Error('Indexed response too large');}chunks.push(value);}}
     finally{reader.releaseLock();}
     const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
     const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
     const data=direct?{pairs:parsed}:parsed;
     if(!data||!Array.isArray(data.pairs)||data.pairs.length>200)throw Error('Invalid indexed window');
     const exact=p=>p?.chainId==='solana'&&[p.baseToken?.address,p.quoteToken?.address].includes(address);
     if(!direct&&valid('solana',address)&&!data.pairs.some(exact))
      return readWindow('https://api.dexscreener.com/token-pairs/v1/solana/'+encodeURIComponent(address),true);
     if(direct)data.pairs=data.pairs.filter(exact);
     return {status:200,body:JSON.stringify(data),headers:{'Content-Type':'application/json'}};
     }
     const value=await readWindow('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(address));
     if(value.status!==200)return value;
     for(const [k,v] of cache)if(v.until<=clock())cache.delete(k);
     if(cache.size>=16)cache.delete(cache.keys().next().value);
     cache.set(key,{value,until:clock()+5000});return value;
    }finally{clearTimeout(timer);}
   })();pending.set(key,task);try{return response(await task);}finally{pending.delete(key);}
  };
 }
 const api={CHAINS,canonical,valid,same,amount,merge,choose,selectEvidencePool,automaticSavedPool,createIndexedReader};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RadarUnifiedSearch=api;
})(typeof window!=='undefined'?window:globalThis);

