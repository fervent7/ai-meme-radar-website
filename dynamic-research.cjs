'use strict';
const M=require('./unified-search.js');
const {ownerAddress}=require('./holder-distribution.js');
const endpoint='https://ai-meme-radar-verify-test.onrender.com/api/research/intelligence';
const integer=x=>Number.isSafeInteger(x)&&x>=0;
function target(data){
 const {chain,address,pool}=data;
 if(!['solana','ethereum','base','bsc'].includes(chain)||typeof address!=='string'||!M.valid(chain,address)||
    (chain==='solana'&&!ownerAddress(address))||Object.keys(data).some(k=>!['chain','address','pool'].includes(k))||
    (pool!==undefined&&(chain==='solana'||typeof pool!=='string'||!M.valid(chain,pool))))throw Error('TARGET');
 return {chain,address:chain==='solana'?address:address.toLowerCase(),...(pool?{pool:pool.toLowerCase()}:{})};
}
function project(d,q){
 if(d.chain!==q.chain||d.address!==q.address||d.transaction_authorized!==false||d.notification_enabled!==false||
    d.security_clearance!==false||d.pvi_status!=='NOT_ISSUED')throw Error('SCOPE');
 const result={chain:q.chain,address:q.address,status:d.status,cached:d.cached===true,pvi_status:'NOT_ISSUED'};
 if(['RETRY_LATER','UNAVAILABLE','LIMIT_EXCEEDED','HELD','SAVED'].includes(d.status))return result;
 if(d.status==='PARTIAL'&&q.chain==='solana'){
  const {first_page:a,last_page:b,accounts_read:n,next_page:c}=d.coverage;
  if(![a,b,n].every(integer)||a<1||b<a||b>6||b-a>2||n>1000*(b-a+1)||(c!==null&&(c!==b+1||c>6)))throw Error('COVERAGE');
  return {...result,first:a,last:b,accounts:n,more:c!==null};
 }
 if(typeof d.supply!=='string'||!/^\d{1,78}$/.test(d.supply)||BigInt(d.supply)>=2n**256n||
    typeof d.observed!=='string'||!/(Z|\+00:00)$/.test(d.observed)||!Number.isFinite(Date.parse(d.observed))||
    Date.parse(d.observed)>Date.now()+30000)throw Error('ANCHOR');
 Object.assign(result,{supply:d.supply,observed:d.observed});
 if(q.chain==='solana'&&d.status==='FINALIZED'&&integer(d.slot)&&d.slot>0&&integer(d.count)&&d.count>0&&d.count<=2000&&
    BigInt(d.supply)>0n&&BigInt(d.supply)<2n**64n&&(!d.pool||ownerAddress(d.pool))){
  return {...result,slot:d.slot,count:d.count,pool:d.pool||null};
 }
 if(q.chain!=='solana'&&d.status==='CONTRACT'&&integer(d.block)&&/^0x[0-9a-f]{64}$/i.test(d.block_hash)&&
    integer(d.decimals)&&d.decimals<=255&&typeof d.source==='string'&&/^[a-z0-9.-]{3,70}$/.test(d.source)){
  Object.assign(result,{block:d.block,hash:d.block_hash,source:d.source,decimals:d.decimals});
  if(d.pool&&d.pool===q.pool&&d.reserves?.block_number===d.block&&d.reserves.protocol==='uniswap-v2'&&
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
