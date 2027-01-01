'use strict';
const M=require('./unified-search.js');
const CHAINS=new Set(['solana','bsc','base','ethereum']);
function createPublicMarketGateway({endpoint,key,request=fetch,clock=Date.now}){
 const target=new URL(endpoint);
 if(target.protocol!=='https:'||target.username||target.password||target.search||target.hash||target.pathname!=='/api/research/public-market'||typeof key!=='string'||key.length<32)throw Error('INVALID_MARKET_GATEWAY_CONFIG');
 const pending=new Map(),cache=new Map();let next=0,attempts=[];
 const result=(code,data,retry)=>({code,data,headers:retry?{'Retry-After':String(retry)}:{}});
 const fresh=data=>{
  const stamp=data?.observed_at_utc,t=Date.parse(stamp);
  return typeof stamp==='string'&&/Z$|\+00:00$/.test(stamp)&&Number.isFinite(t)&&t<=clock()&&clock()-t<=120000;
 };
 const metric=x=>M.amount(x),count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const clean=(d,chain,address)=>{
  const auto=chain==='auto';
  if(auto){
   chain=d?.identity?.chain;
   if(!['bsc','ethereum','base'].includes(chain))throw Error('INVALID_NETWORK');
  }
  if(d?.status!=='OBSERVED'||d.scope!=='PUBLIC_MARKET_ONLY'||d.identity?.chain!==chain||!M.same(chain,d.identity.token,address)||
    !M.valid(chain,d.identity.pool)||d.source!==(auto?'DexScreener search API':'DexScreener token-pairs API')||!fresh(d)||d.transaction_authorized!==false||
    d.security_clearance!==false||d.notification_enabled!==false||d.pvi_status!=='NOT_ISSUED')throw Error('INVALID_EVIDENCE');
  const label=v=>typeof v==='string'?v.slice(0,80):'Unknown';
  const creation=count(d.venue?.pool_created_at_ms);
  const venue={dex:label(d.venue?.dex),indexed_pairs:count(d.venue?.indexed_pairs),
   pool_created_at_ms:creation>=1230768000000&&creation<=Date.parse(d.observed_at_utc)?creation:null};
  return {venue,status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',identity:{chain,token:address,pool:d.identity.pool},
   source:d.source,observed_at_utc:d.observed_at_utc,token:{name:label(d.token?.name),symbol:label(d.token?.symbol)},
   market:{liquidity_usd:metric(d.market?.liquidity_usd),volume_5m_usd:metric(d.market?.volume_5m_usd),price_usd:metric(d.market?.price_usd),
    buys_5m:count(d.market?.buys_5m),sells_5m:count(d.market?.sells_5m)},holder_intelligence:'UNAVAILABLE',wallet_dna:'UNAVAILABLE',
    security_clearance:false,pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false};
 };
 async function read(response){
  const reader=response.body?.getReader();if(!reader)throw Error('NO_BODY');
  const chunks=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>32768){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  finally{reader.releaseLock();}
 }
 return async function(req,res,url,json){
  if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
  if(req.headers['x-radar-public-market']!=='1'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return json(403,{status:'ORIGIN_REJECTED'});
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)throw Error('ORIGIN');}catch{return json(403,{status:'ORIGIN_REJECTED'});}}
  let chain=url.searchParams.get('chain'),address=url.searchParams.get('address');
  if(chain==='auto'&&M.valid('solana',address))chain='solana';
  if(url.searchParams.size!==2||url.searchParams.getAll('chain').length!==1||url.searchParams.getAll('address').length!==1||(!CHAINS.has(chain)&&chain!=='auto')||!M.valid(chain,address))return json(400,{status:'INVALID_TARGET'});
  if(chain!=='solana')address=address.toLowerCase();const id=chain+':'+address,now=clock();
  for(const [k,v]of cache)if(v.until<=now)cache.delete(k);
  attempts=attempts.filter(t=>now-t<3600000);
  const old=cache.get(id);
  if(old?.out.code===404)return json(404,old.out.data);
  if(old?.out.code===200&&fresh(old.out.data))return json(200,{...old.out.data,response_mode:'CACHED'});
  if(!pending.has(id)){
   const remaining=Math.max(next-now,attempts.length>=60?attempts[0]+3600000-now:0);
   if(remaining>0||pending.size||cache.size>=128)return json(429,{status:'RETRY_LATER'},{'Retry-After':String(Math.max(1,Math.ceil(remaining/1000),pending.size?30:0))});
   next=now+30000;attempts.push(now);
   pending.set(id,(async()=>{
    const upstream=new URL(target.href);upstream.searchParams.set('chain',chain);upstream.searchParams.set('address',address);
    const signal=AbortSignal.timeout(22000);
    try{
     const r=await request(upstream,{method:'GET',headers:{Accept:'application/json','X-Radar-Public-Market-Key':key},redirect:'error',signal});
     if(r.status===429){const raw=r.headers.get('Retry-After')||'',wait=/^\d+$/.test(raw)?Number(raw):60,seconds=Number.isSafeInteger(wait)&&wait>0&&wait<=86400?wait:60;next=Math.max(next,clock()+seconds*1000);await r.body?.cancel();return result(429,{status:'RETRY_LATER'},seconds);}
     if(r.status===409&&chain==='auto'){
      const d=await read(r);
      return d?.status==='NETWORK_REQUIRED'?result(409,{status:'NETWORK_REQUIRED'}):result(503,{status:'MARKET_UNAVAILABLE'});
     }
     if(r.status===404){const d=await read(r);return d?.status==='NO_INDEXED_POOL'?result(404,{status:'NO_INDEXED_POOL'}):result(503,{status:'MARKET_UNAVAILABLE'});}
     if(!r.ok){await r.body?.cancel();return result(r.status===504?504:503,{status:r.status===504?'MARKET_TIMEOUT':'MARKET_UNAVAILABLE'});}
     const upstreamData=await read(r);
     return result(200,{...clean(upstreamData,chain,address),response_mode:upstreamData.response_mode==='CACHED'?'CACHED':'UPSTREAM'});
    }catch{return result(signal.aborted?504:503,{status:signal.aborted?'MARKET_TIMEOUT':'MARKET_UNAVAILABLE'});}
   })());
  }
  try{const out=await pending.get(id);if(out.code===200||out.code===404)cache.set(id,{out,until:clock()+30000});return json(out.code,out.data,out.headers);}
  finally{pending.delete(id);}
 };
}
module.exports={createPublicMarketGateway};
