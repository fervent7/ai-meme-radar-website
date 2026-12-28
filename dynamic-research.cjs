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
function project(d,q){
 if(d.chain!==q.chain||d.address!==q.address||d.transaction_authorized!==false||d.notification_enabled!==false||
    d.security_clearance!==false||d.pvi_status!=='NOT_ISSUED')throw Error('SCOPE');
 const result={chain:q.chain,address:q.address,status:d.status,cached:d.cached===true,scheduled:d.scheduled===true,pvi_status:'NOT_ISSUED'};
 if(['RETRY_LATER','UNAVAILABLE','LIMIT_EXCEEDED','HELD','SAVED'].includes(d.status))return result;
 if(['activity','latest_activity'].includes(q.phase)&&d.status!=='SAMPLED')throw Error('ACTIVITY');
 if(d.status==='PARTIAL'&&q.chain==='solana'){
  const {first_page:a,last_page:b,accounts_read:n,next_page:c}=d.coverage;
  if(![a,b,n].every(integer)||a<1||b<a||b>6||b-a>2||n>1000*(b-a+1)||(c!==null&&(c!==b+1||c>6)))throw Error('COVERAGE');
  const missing=d.coverage.missing_amount;
  if(missing!==undefined&&(!integer(missing)||missing>n))throw Error('MISSING_AMOUNTS');
  if(d.index_stats){
   const {distinct_accounts,duplicates,conflicts}=d.index_stats;
   if(![distinct_accounts,duplicates,conflicts].every(integer)||distinct_accounts+duplicates>6000||
      distinct_accounts+duplicates<n||conflicts>distinct_accounts||conflicts>duplicates)throw Error('INDEX_SCOPE');
   Object.assign(result,{distinct_accounts,duplicates,conflicts});
  }
  return {...result,first:a,last:b,accounts:n,missing:missing??null,more:c!==null};
 }
 if(typeof d.supply!=='string'||!/^\d{1,78}$/.test(d.supply)||BigInt(d.supply)>=2n**256n||
    typeof d.observed!=='string'||!/(Z|\+00:00)$/.test(d.observed)||!Number.isFinite(Date.parse(d.observed))||
    Date.parse(d.observed)>Date.now()+30000)throw Error('ANCHOR');
 Object.assign(result,{supply:d.supply,observed:d.observed});
 if(['activity','latest_activity'].includes(q.phase)&&d.status==='SAMPLED'&&integer(d.slot)&&d.slot>0&&ownerAddress(d.pool)){
  const c=d.coverage;
  if(c.anchor_slot!==d.slot||c.complete!==false||c.buyer_growth_verified!==false||
     ![c.matched,c.sampled_buying_owners,c.sampled_selling_owners,c.unresolved].every(integer)||
     c.matched+c.unresolved>3||c.sampled_buying_owners+c.sampled_selling_owners>c.matched||
     !Array.isArray(d.events)||d.events.length+c.matched+c.unresolved>3||!Array.isArray(d.links)||d.links.length>128)
    throw Error('SAMPLE');
  const signature=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
  const seen=new Set();
  const events=d.events.map(({signature:s,kind,slot})=>{
   if(!signature(s)||seen.has(s)||!['DEPOSIT','WITHDRAW'].includes(kind)||!integer(slot)||slot<1||slot>d.slot)throw Error('EVENT');
   seen.add(s);return {signature:s,kind,slot};
  });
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
  return {...result,slot:d.slot,count:d.count,pool:d.pool||null};
 }
 if(q.chain!=='solana'&&d.status==='CONTRACT'&&integer(d.block)&&/^0x[0-9a-f]{64}$/i.test(d.block_hash)&&
    integer(d.decimals)&&d.decimals<=255&&typeof d.source==='string'&&/^[a-z0-9.-]{3,70}$/.test(d.source)){
  Object.assign(result,{block:d.block,hash:d.block_hash,source:d.source,decimals:d.decimals});
  if(d.pool&&(d.pool===q.pool||(q.phase==='latest'&&d.cached===true&&M.valid(q.chain,d.pool)))&&d.reserves?.block_number===d.block&&d.reserves.protocol==='uniswap-v2'&&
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
     (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')||
     (req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))return json(403,{status:'REJECTED'});
  let q;
  try{
   const chunks=[];let size=0;
   for await(const part of req){size+=part.length;if(size>512)throw Error();chunks.push(part);}
   q=target(JSON.parse(Buffer.concat(chunks).toString()));
  }catch{return json(400,{status:'INVALID_INPUT'});}
  try{
   const r=await request(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Radar-Test-Key':key},
    redirect:'error',body:JSON.stringify(q),signal:AbortSignal.timeout(48000)});
   if(!r.ok)throw Error();
   const chunks=[];let size=0;
   for await(const part of r.body){size+=part.length;if(size>1500000)throw Error();chunks.push(part);}
   return json(200,project(JSON.parse(Buffer.concat(chunks).toString()),q));
  }catch{return json(503,{status:'UNAVAILABLE'});}
 };
}
module.exports={target,project,createDynamic};
