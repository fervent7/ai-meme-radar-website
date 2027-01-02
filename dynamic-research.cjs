'use strict';
const M=require('./unified-search.js');
const {ownerAddress}=require('./holder-distribution.js');
const endpoint='https://ai-meme-radar-verify-test.onrender.com/api/research/intelligence';
const integer=x=>Number.isSafeInteger(x)&&x>=0;
function target(data){
 const {chain,address,pool,phase}=data;
 if(phase!==undefined&&(!['latest','activity','latest_activity'].includes(phase)||(phase!=='latest'&&chain!=='solana')||pool!==undefined))throw Error('PHASE');
 if(!['solana','ethereum','base','bsc'].includes(chain)||typeof address!=='string'||!M.valid(chain,address)||
    (chain==='solana'&&!ownerAddress(address))||Object.keys(data).some(k=>!['chain','address','pool','phase'].includes(k))||
    (pool!==undefined&&(chain==='solana'||typeof pool!=='string'||!M.valid(chain,pool))))throw Error('TARGET');
 return {chain,...(phase?{phase}:{}),address:chain==='solana'?address:address.toLowerCase(),...(pool?{pool:pool.toLowerCase()}:{})};
}
const raw=v=>typeof v==='string'&&/^\d{1,20}$/.test(v)&&BigInt(v)<2n**64n;
function vaultPair(rows,mint,balances){
 if(!Array.isArray(rows)||rows.length!==2||rows[0].address===rows[1].address||
    rows[0].mint===rows[1].mint||!rows.some(r=>r.mint===mint))throw Error('PAIR');
 return rows.map(({address,mint,decimals,reserve_raw,amount_raw,balance_raw})=>{
  if(!ownerAddress(address)||!ownerAddress(mint))throw Error('VAULT');
  if(!balances){
   if(!raw(amount_raw)||!BigInt(amount_raw))throw Error('AMOUNT');
   return {address,mint,amount_raw};
  }
  if(!integer(decimals)||decimals>255||!raw(reserve_raw))throw Error('RESERVE');
  if(balance_raw===undefined)return {address,mint,decimals,reserve_raw};
  if(!raw(balance_raw)||BigInt(balance_raw)<BigInt(reserve_raw))throw Error('VAULT_BALANCE');
  return {address,mint,decimals,reserve_raw,balance_raw,fee_raw:String(BigInt(balance_raw)-BigInt(reserve_raw))};
 });
}
function project(d,q){
 if(d.chain!==q.chain||d.address!==q.address||d.transaction_authorized!==false||d.notification_enabled!==false||
    d.security_clearance!==false||d.pvi_status!=='NOT_ISSUED')throw Error('SCOPE');
 const result={chain:q.chain,address:q.address,status:d.status,cached:d.cached===true,scheduled:d.scheduled===true,pvi_status:'NOT_ISSUED'};
 if(['RETRY_LATER','UNAVAILABLE','LIMIT_EXCEEDED','HELD','SAVED'].includes(d.status))return result;
 const b=d.birdeye;
 if(b?.source==='Birdeye'&&b.verified===false&&b.address===q.address&&b.chain===q.chain&&
    b.kind===(d.status==='SAMPLED'?'trades':'overview')&&integer(b.retrieved)&&b.retrieved>0&&b.retrieved<=Date.now()/1000+60){
  const report={kind:b.kind,retrieved:b.retrieved,verified:false};
  for(const key of ['price','liquidity'])if(Number.isFinite(b[key])&&b[key]>=0&&b[key]<1e25)report[key]=b[key];
  for(const key of ['holder','uniqueBuyer5m','uniqueSeller5m'])if(Number.isSafeInteger(b[key])&&b[key]>=0)report[key]=b[key];
  if(integer(b.unique_hints)&&integer(b.matched_signatures)&&b.matched_signatures<=b.unique_hints&&b.unique_hints<=50){
   report.matched=b.matched_signatures;report.hints=b.unique_hints;
  }
  result.birdeye=report;
 }
 if(['activity','latest_activity'].includes(q.phase)&&d.status!=='SAMPLED')throw Error('ACTIVITY');
 if(d.status==='PARTIAL'&&q.chain==='solana'){
  const {first_page:a,last_page:b,accounts_read:n,next_page:c}=d.coverage;
  if(![a,b,n].every(integer)||a<1||b<a||b-a>2||n>1000*(b-a+1)||(c!==null&&(!integer(c)||c!==b+1)))throw Error('COVERAGE');
  const missing=d.coverage.missing_amount;
  if(missing!==undefined&&(!integer(missing)||missing>n))throw Error('MISSING_AMOUNTS');
  if(d.index_stats){
   const {distinct_accounts,duplicates,conflicts}=d.index_stats;
   if(![distinct_accounts,duplicates,conflicts].every(integer)||distinct_accounts+duplicates>1000*b||
      distinct_accounts+duplicates<n||conflicts>distinct_accounts||conflicts>duplicates)throw Error('INDEX_SCOPE');
   Object.assign(result,{distinct_accounts,duplicates,conflicts});
   const {indexed_owners,positive_accounts}=d.index_stats;
   if(integer(indexed_owners)&&integer(positive_accounts)&&indexed_owners<=positive_accounts&&
      !!indexed_owners===!!positive_accounts&&positive_accounts<=distinct_accounts-conflicts&&
      distinct_accounts+duplicates===1000*(a-1)+n){
    result.indexed_owners=indexed_owners;
    result.positive_accounts=positive_accounts;
   }
   if(d.index_stats.comparison){
    const {index_slot,index_raw,supply_raw}=d.index_stats.comparison;
    const u64=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,19})$/.test(v)&&BigInt(v)<2n**64n;
    if(c!==null||missing!==0||duplicates||!distinct_accounts||!integer(index_slot)||!index_slot||
       !u64(index_raw)||!BigInt(index_raw)||!u64(supply_raw))throw Error('INDEX_SUPPLY');
    result.comparison={index_slot,index_raw,supply_raw};
   }
  }
  return {...result,first:a,last:b,accounts:n,missing:missing??null,more:c!==null};
 }
 if(typeof d.supply!=='string'||!/^\d{1,78}$/.test(d.supply)||BigInt(d.supply)>=2n**256n||
    typeof d.observed!=='string'||!/(Z|\+00:00)$/.test(d.observed)||!Number.isFinite(Date.parse(d.observed))||
    Date.parse(d.observed)>Date.now()+30000)throw Error('ANCHOR');
 Object.assign(result,{supply:d.supply,observed:d.observed});
 if(['activity','latest_activity'].includes(q.phase)&&d.status==='SAMPLED'&&integer(d.slot)&&d.slot>0&&ownerAddress(d.pool)){
  const c=d.coverage;
  let cap=3;
  if(d.indexed){
   const {method,pages,transactions,elapsed_ms,more,requests}=d.indexed;
   if(method!=='getTransactionsForAddress'||![pages,transactions,elapsed_ms,requests].every(integer)||
      pages<1||pages>2||requests<pages||requests>4||transactions>32||typeof more!=='boolean'||
      !Array.isArray(d.trades))throw Error('INDEX_METADATA');
   const reused=d.indexed.reused??0;
   if(!integer(reused)||reused>32||(reused&&transactions))throw Error('INDEX_REPLAY');
   cap=transactions+reused;
   result.indexed={method,pages,transactions,elapsed_ms,more,requests,reused};
   const gap=d.indexed.gap;
   if(!d.trader_window&&['OPENING_REQUIRED','SIGNATURE_COVERAGE','PAGINATION_PENDING','ATTRIBUTION_GAP',
       'NO_VERIFIED_SWAPS','RESERVE_GAP','INCOMPLETE_PROOF'].includes(gap)){
    result.indexed.gap=gap;
   }
  }
  if(c.anchor_slot!==d.slot||c.complete!==false||c.buyer_growth_verified!==false||
     ![c.matched,c.sampled_buying_owners,c.sampled_selling_owners,c.unresolved].every(integer)||
     c.matched+c.unresolved>cap||c.sampled_buying_owners+c.sampled_selling_owners>c.matched||
     !Array.isArray(d.events)||d.events.length+c.matched+c.unresolved>cap||!Array.isArray(d.links)||d.links.length>128)
    throw Error('SAMPLE');
  const signature=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
  if(d.creation_funder){
   const {role,owner,signature:s,creation_slot,timestamp,lamports,snapshot_slot,balance_raw}=d.creation_funder;
   if(role!=='SIGNING_MINT_FUNDER_AND_INITIAL_AUTHORITY'||!ownerAddress(owner)||owner===q.address||
      !signature(s)||!integer(creation_slot)||!creation_slot||creation_slot>d.slot||snapshot_slot!==d.slot||
      !integer(timestamp)||!timestamp||timestamp*1000>Date.parse(d.observed)||!raw(lamports)||!BigInt(lamports)||
      !raw(balance_raw)||BigInt(balance_raw)>BigInt(d.supply)||!BigInt(d.supply))throw Error('MINT_FUNDER');
   result.funder={owner,signature:s,creation_slot,timestamp,lamports,balance_raw};
  }
  if(d.trader_window)result.window=traderWindow(d.trader_window,d.slot,d.observed,signature);
  const seen=new Set();
  const anchored=(slot,stamp)=>integer(slot)&&slot>0&&slot<=d.slot&&typeof stamp==='string'&&
   /(Z|\+00:00)$/.test(stamp)&&Date.parse(stamp)<=Date.parse(d.observed);
  const parseEvent=({signature:s,kind,slot,observed,owner,vaults})=>{
   if(!signature(s)||seen.has(s)||!['DEPOSIT','WITHDRAW'].includes(kind)||!integer(slot)||slot<1||slot>d.slot)throw Error('EVENT');
   seen.add(s);
   if(vaults===undefined)return {signature:s,kind,slot};
   if(!anchored(slot,observed)||!ownerAddress(owner))throw Error('LIQUIDITY');
   const pair=vaultPair(vaults,q.address,false);
   if(vaults.some(v=>v.before_raw!==undefined||v.after_raw!==undefined)){
    for(const [i,{before_raw,after_raw}] of vaults.entries()){
     if(!raw(before_raw)||!raw(after_raw)||BigInt(after_raw)-BigInt(before_raw)!==
        (kind==='DEPOSIT'?1n:-1n)*BigInt(pair[i].amount_raw))throw Error('VAULT_MOVEMENT');
     Object.assign(pair[i],{before_raw,after_raw});
    }
   }
   return {signature:s,kind,slot,observed,owner,vaults:pair};
  };
  const events=d.events.map(parseEvent);
  if(result.window&&d.trader_window.liquidity!==undefined){
   const w=d.trader_window,lp=w.liquidity;
   if(!Array.isArray(lp)||lp.length+w.attribution.length>64)throw Error('WINDOW_EVENTS');
   const swaps=new Set([...w.attribution,...(w.fee_claims||[])].map(t=>t.signature));
   if(events.some(e=>swaps.has(e.signature)))throw Error('EVENT_SWAP');
   const known=new Map(events.map(e=>[e.signature,e]));
   const included=new Set();
   for(const row of lp){
    const prev=known.get(row.signature);
    if(prev)seen.delete(row.signature);
    const e=parseEvent(row);
    if(included.has(e.signature)||swaps.has(e.signature)||e.slot<=w.opening_slot||
       !e.vaults?.every(v=>v.before_raw!==undefined&&v.after_raw!==undefined)||
       Date.parse(e.observed)<Date.parse(w.start)||Date.parse(e.observed)>=Date.parse(w.end)||
       (prev&&JSON.stringify(prev)!==JSON.stringify(e)))throw Error('WINDOW_EVENT');
    included.add(e.signature);
    if(!prev)events.push(e);
   }
   result.window.liquidityCount=included.size;
  }
  if(d.trades!==undefined){
   if(!Array.isArray(d.trades)||d.trades.length!==c.matched)throw Error('TRADES');
   result.trades=d.trades.map(({signature:s,owner,direction,slot,chain_time_utc,token_amount_raw,quote_mint,quote_amount_raw})=>{
    if(!signature(s)||seen.has(s)||!anchored(slot,chain_time_utc)||!ownerAddress(owner)||
       !['BUY','SELL'].includes(direction)||!ownerAddress(quote_mint)||quote_mint===q.address||
       ![token_amount_raw,quote_amount_raw].every(v=>raw(v)&&BigInt(v)>0n))throw Error('TRADE');
    seen.add(s);
    return {signature:s,owner,direction,slot,chain_time_utc,token_amount_raw,quote_mint,quote_amount_raw};
   });
   const distinct=side=>new Set(result.trades.filter(t=>t.direction===side).map(t=>t.owner)).size;
   if(distinct('BUY')!==c.sampled_buying_owners||distinct('SELL')!==c.sampled_selling_owners)throw Error('OWNERS');
  }
  if(d.flows!==undefined){
   if(!Array.isArray(d.flows)||d.flows.length>64)throw Error('FLOWS');
   const keys=new Set();
   result.flows=d.flows.map(({signature:s,source_owner,destination_owner,slot,timestamp,amount_raw,outer_index,inner_index})=>{
    const key=[s,outer_index,inner_index].join(':');
    if(!signature(s)||keys.has(key)||!integer(timestamp)||!timestamp||timestamp*1000>Date.parse(d.observed)||
       !integer(slot)||slot<1||slot>d.slot||!integer(outer_index)||(inner_index!==null&&!integer(inner_index))||
       !ownerAddress(source_owner)||!ownerAddress(destination_owner)||source_owner===destination_owner||
       !raw(amount_raw)||!BigInt(amount_raw))throw Error('FLOW');
    keys.add(key);
    return {signature:s,source_owner,destination_owner,slot,timestamp,amount_raw};
   });
   result.flows_truncated=d.flows_truncated===true;
   if(d.direct_exposure!==undefined){
    const unique=new Set();
    if(!Array.isArray(d.direct_exposure)||d.direct_exposure.length>64)throw Error('DIRECT_SCOPE');
    result.directExposure=d.direct_exposure.map(({owner,peers,balance_raw})=>{
     const adjacent=new Set();
     for(const f of result.flows){
      if(f.source_owner===owner)adjacent.add(f.destination_owner);
      if(f.destination_owner===owner)adjacent.add(f.source_owner);
     }
     if(unique.has(owner)||!integer(peers)||peers<2||peers>adjacent.size||
        !raw(balance_raw)||!BigInt(balance_raw)||BigInt(balance_raw)>BigInt(d.supply))throw Error('DIRECT_SCOPE');
     unique.add(owner);
     return {owner,peers,balance_raw};
    });
   }
  }
  const links=d.links.map(({members,reference,balance_raw})=>{
   if(!Array.isArray(members)||members.length!==2||members[0]===members[1]||!members.every(ownerAddress)||
      !signature(reference)||typeof balance_raw!=='string'||!/^\d{1,20}$/.test(balance_raw)||
      BigInt(balance_raw)>BigInt(d.supply))throw Error('LINK');
   return {members,reference,balance_raw};
  });
  return {...result,slot:d.slot,pool:d.pool,buyers:c.sampled_buying_owners,sellers:c.sampled_selling_owners,
   matched:c.matched,unresolved:c.unresolved,events,links};
 }
 if(q.chain==='solana'&&d.status==='FINALIZED'&&integer(d.slot)&&d.slot>0&&integer(d.count)&&d.count>0&&d.count<=2000&&
    BigInt(d.supply)>0n&&BigInt(d.supply)<2n**64n&&(!d.pool||ownerAddress(d.pool))){
  if(d.reserves&&d.pool){
   const {current,previous,previous_time,previous_slot}=d.reserves;
   result.vaults=vaultPair(current,q.address,true);
   if(previous){
    const old=vaultPair(previous,q.address,true);
    if(!integer(previous_slot)||previous_slot<=0||previous_slot>=d.slot||
       !/(Z|\+00:00)$/.test(previous_time)||!(Date.parse(previous_time)<=Date.parse(d.observed))||
       old.some((v,i)=>['address','mint','decimals'].some(k=>v[k]!==result.vaults[i][k])))throw Error('HISTORY');
    result.prior={vaults:old,slot:previous_slot,observed:previous_time};
   }
  }
  return {...result,slot:d.slot,count:d.count,pool:d.pool||null};
 }
 if(q.chain!=='solana'&&d.status==='CONTRACT'&&integer(d.block)&&/^0x[0-9a-f]{64}$/i.test(d.block_hash)&&
    integer(d.decimals)&&d.decimals<=255&&typeof d.source==='string'&&/^[a-z0-9.-]{3,70}$/.test(d.source)){
  Object.assign(result,{block:d.block,hash:d.block_hash,source:d.source,decimals:d.decimals});
  if(d.history){
   const {coverage,start,high,low,logs,cumulative,parent}=d.history;
   if(coverage!=='PARTIAL_LINKED_BLOCKS'||![start,high,low,logs,cumulative].every(integer)||
      start>d.block||high>start||low>high||high-low>2||logs>512*(high-low+1)||
      cumulative<logs||cumulative>logs+512*(start-high)||!/^0x[0-9a-f]{64}$/i.test(parent))
    throw Error('EVM_HISTORY');
   result.history={start,low,cumulative};
   const overlap=d.birdeye_overlap??d.birdeye;
   if(overlap?.kind==='trades'&&overlap.chain===q.chain&&overlap.address===q.address&&
      overlap.source==='Birdeye'&&overlap.scope==='TRANSACTION_OVERLAP_ONLY'&&
      overlap.verified===false&&overlap.complete===false&&integer(overlap.retrieved)&&
      overlap.retrieved>0&&overlap.retrieved<=Date.now()/1000+60&&integer(overlap.unique_hints)&&
      overlap.unique_hints<=50&&integer(overlap.matched_signatures)&&
      overlap.matched_signatures<=Math.min(logs,overlap.unique_hints))
    result.history.overlap={hints:overlap.unique_hints,matched:overlap.matched_signatures,
                            retrieved:overlap.retrieved,low,high};
   const {checked,balance_check_held:held,changed,reconciled}=d.history;
   if(changed!==undefined||reconciled!==undefined){
    if(integer(changed)&&integer(reconciled)&&reconciled<=changed&&changed<=2*logs&&low>0&&
       (checked===undefined||checked===reconciled)&&(!held||reconciled===0))
     result.history.balanceProgress={changed,reconciled,low,high};
    else result.history.checkHeld=true;
   }
   if(d.history.transitions!==undefined&&result.history.balanceProgress&&reconciled>0){
    const t=d.history.transitions,keys=['entered','exited','increased','decreased'];
    if(keys.every(k=>integer(t?.[k])&&t[k]<=reconciled)&&keys.reduce((sum,k)=>sum+t[k],0)===reconciled)
     result.history.transitions=Object.fromEntries(keys.map(k=>[k,t[k]]));
   }
   if(checked!==undefined||held!==undefined){
    if(held===true&&checked===undefined)result.history.checkHeld=true;
    else if(held===undefined&&integer(checked)&&checked<=Math.min(2,2*logs)&&low>0)
     result.history.reconciliation={checked,high,low};
    else result.history.checkHeld=true;
   }
  }
  if(d.history_held===true){
   result.historyHeld=true;
   if(['HISTORICAL_STATE_UNAVAILABLE','HASH_PARAMETER_REJECTED','BACKOFF','BALANCE_CONFLICT',
       'BALANCE_CURSOR','BALANCE_DELTA_MISMATCH','BALANCE_SCOPE','ENVELOPE','BALANCE_REPLY_COUNT',
       'SIZE','TIMEOUT','BALANCE_READ_FAILED'].includes(d.history_reason)&&integer(d.history_calls)&&d.history_calls<=14)
    result.historyHold={reason:d.history_reason,calls:d.history_calls};
  }
  if(d.holder_sample){
   const {coverage,block_hash,balances,transfers}=d.holder_sample;
   const addr=v=>typeof v==='string'&&/^0x[0-9a-f]{40}$/.test(v);
   const uint=v=>typeof v==='string'&&/^\d{1,78}$/.test(v)&&BigInt(v)<2n**256n;
   if(coverage!=='ONE_BLOCK_PARTIAL'||block_hash!==d.block_hash||
      !Array.isArray(balances)||balances.length>2||!Array.isArray(transfers)||transfers.length>512)
    throw Error('EVM_COVERAGE');
   const seen=new Set(),participants=new Set(),owners=new Set();
   result.transfers=transfers.map(({transaction,index,sender,recipient,amount})=>{
    if(!/^0x[a-f0-9]{64}$/.test(transaction)||!integer(index)||seen.has(index)||!addr(sender)||!addr(recipient)||!uint(amount))
     throw Error('EVM_LOG');
    seen.add(index);
    if(BigInt(amount)>0n){participants.add(sender);participants.add(recipient);}
    return {transaction,index,sender,recipient,amount};
   });
   let total=0n;
   result.balances=balances.map(({owner,balance_raw})=>{
    if(!participants.has(owner)||!BigInt(owner)||owners.has(owner)||!uint(balance_raw))throw Error('EVM_OWNER');
    owners.add(owner);total+=BigInt(balance_raw);
    return {owner,balance_raw};
   });
   if(total>BigInt(d.supply))throw Error('EVM_SUPPLY');
  }
  if(d.pool&&(d.pool===q.pool||(q.phase==='latest'&&d.cached===true&&M.valid(q.chain,d.pool)))&&d.reserves?.block_number===d.block&&(d.reserves.protocol==='uniswap-v2'||(q.chain==='bsc'&&d.reserves.protocol==='pancakeswap-v2'&&
     d.reserves.factory_address==='0xca143ce32fe78f1f7019d7d551a6402fc5350c73'))&&
    [d.reserves.token0_address,d.reserves.token1_address].includes(q.address)){
   result.pool=d.pool;
   for(const [name,field,key,types] of [['liquidity','events','kind',['DEPOSIT','WITHDRAWAL']],['swaps','swaps','direction',['BUY','SELL','COMPLEX']]]){
    const evidence=d[name];
    if(!evidence)continue;
    const rows=evidence[field],seen=new Set();
    if(evidence.block_number!==d.block||!Array.isArray(rows)||rows.length>2048)throw Error('EVENTS');
    for(const row of rows){
     if(!integer(row.log_index)||seen.has(row.log_index)||!/^0x[a-f0-9]{64}$/.test(row.transaction_hash)||!types.includes(row[key]))throw Error('LOG');
     seen.add(row.log_index);
    }
    for(const type of types)result[type]=rows.filter(r=>r[key]===type).length;
   }
  }
  return result;
 }
 throw Error('EVIDENCE');
}
function createDynamic(key,request=fetch){
 return async(req,res,url,json)=>{
  if(req.method!=='POST'||url.search||req.headers['x-radar-research']!=='1'||req.headers['content-type']!=='application/json'||
     (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return json(403,{status:'REJECTED'});
  if(req.headers.origin!==undefined){
   try{
    const origin=new URL(req.headers.origin);
    if(origin.origin!==req.headers.origin||!['https:','http:'].includes(origin.protocol)||origin.host!==req.headers.host)
     return json(403,{status:'REJECTED'});
   }catch{return json(403,{status:'REJECTED'});}
  }
  let q;
  try{
   const chunks=[];let size=0;
   for await(const part of req){size+=part.length;if(size>512)throw Error();chunks.push(part);}
   q=target(JSON.parse(Buffer.concat(chunks).toString()));
  }catch{return json(400,{status:'INVALID_INPUT'});}
  let r;
  try{
   r=await request(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Radar-Test-Key':key},
    redirect:'error',body:JSON.stringify(q),signal:AbortSignal.timeout(48000)});
  }catch{return json(503,{status:'UNAVAILABLE'});}
  if(!r.ok){
   await r.body?.cancel().catch(()=>{});
   if(r.status===429)return json(200,{chain:q.chain,address:q.address,status:'RETRY_LATER',pvi_status:'NOT_ISSUED'});
   return [502,503,504].includes(r.status)
    ?json(503,{status:'UNAVAILABLE'}):json(422,{status:'UPSTREAM_REJECTED'});
  }
  try{
   const chunks=[];let size=0;
   for await(const part of r.body){size+=part.length;if(size>1500000)throw Error();chunks.push(part);}
   return json(200,project(JSON.parse(Buffer.concat(chunks).toString()),q));
  }catch{return json(422,{status:'INVALID_EVIDENCE'});}
 };
}
module.exports={target,project,createDynamic};

// Independently derive address sets. A complete scoped window never grants eligibility.
function traderWindow(w,slot,observed,signature){
 const start=Date.parse(w.start),end=Date.parse(w.end),rows=w.attribution;
 if(w.scope!=='POOL_AND_TWO_VAULTS'||w.organic_verified!==false||w.closing_slot!==slot||
    !integer(w.opening_slot)||!w.opening_slot||w.opening_slot>=slot||
    ![w.start,w.end].every(v=>typeof v==='string'&&/(Z|\+00:00)$/.test(v))||
    end-start!==600000||end%60000||end!==Math.floor(Date.parse(observed)/60000)*60000||
    !Array.isArray(rows)||!rows.length||rows.length>64)throw Error('WINDOW_SCOPE');
 const seen=new Set(),proof=[];
 for(const t of rows){
  const at=Date.parse(t.chain_time_utc);
  if(!signature(t.signature)||seen.has(t.signature)||!ownerAddress(t.owner)||!integer(t.slot)||
     t.slot<=w.opening_slot||t.slot>slot||!['BUY','SELL'].includes(t.direction)||
     !Number.isFinite(at)||!/(Z|\+00:00)$/.test(t.chain_time_utc)||at>Date.parse(observed))throw Error('WINDOW_TRADE');
  seen.add(t.signature);
  if(at>=start&&at<end)proof.push({owner:t.owner,direction:t.direction,slot:t.slot,signature:t.signature,chain_time_utc:t.chain_time_utc});
 }
 function side(direction,given){
  const selected=proof.filter(t=>t.direction===direction);
  const old=new Set(selected.filter(t=>Date.parse(t.chain_time_utc)<end-300000).map(t=>t.owner));
  const recent=selected.filter(t=>Date.parse(t.chain_time_utc)>=end-300000).map(t=>t.owner);
  const now=new Set(recent),delta=now.size-old.size,returning=[...now].filter(o=>old.has(o)).length;
  const out={previous:old.size,current:now.size,transactions:recent.length,delta,returning,
   repeated:[...now].filter(o=>recent.filter(x=>x===o).length>1).length,new_to_window:now.size-returning,
   growth_pct:old.size?100*delta/old.size:null};
  if(Object.keys(out).some(k=>given?.[k]!==out[k]))throw Error('WINDOW_TOTAL');
  return out;
 }
 const buyers=side('BUY',w.buyers),sellers=side('SELL',w.sellers);
 const fees=w.fee_claims===undefined?[]:w.fee_claims;
 if(!Array.isArray(fees)||fees.length+rows.length+(w.liquidity?.length||0)>64)throw Error('WINDOW_FEES');
 const claims=[];
 for(const f of fees){
  const at=Date.parse(f.chain_time_utc);
  const amounts=Object.entries(f.amounts_raw||{});
  if(!signature(f.signature)||seen.has(f.signature)||!integer(f.slot)||f.slot<=w.opening_slot||f.slot>slot||
     !Number.isFinite(at)||!/(Z|\+00:00)$/.test(f.chain_time_utc)||at>Date.parse(observed)||
     !amounts.length||amounts.length>2||amounts.some(([address,v])=>!ownerAddress(address)||!raw(v)||BigInt(v)===0n))
   throw Error('WINDOW_FEE');
  seen.add(f.signature);
  if(at>=start&&at<end)claims.push({signature:f.signature,slot:f.slot,time:f.chain_time_utc,amounts});
 }
 const participants=[start,start+300000].map(left=>{
  const active=new Map();
  for(const t of proof){
   const at=Date.parse(t.chain_time_utc);
   if(at>=left&&at<left+300000)active.set(t.owner,(active.get(t.owner)||0)|(t.direction==='BUY'?1:2));
  }
  const count=mask=>[...active.values()].filter(x=>x===mask).length;
  return {distinct:active.size,both:count(3),buy_only:count(1),sell_only:count(2)};
 });
 if(w.participants!==undefined&&(!Array.isArray(w.participants)||w.participants.length!==2||
    participants.some((v,i)=>Object.keys(v).some(k=>v[k]!==w.participants[i]?.[k]))))throw Error('WINDOW_PARTICIPANTS');
 return {start:w.start,end:w.end,buyers,sellers,proof,claims,participants,
  walletRatio:sellers.current?buyers.current/sellers.current:null,
  swapRatio:sellers.transactions?buyers.transactions/sellers.transactions:null};
}
