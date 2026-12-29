'use strict';
const M=require('./unified-search.js');
const ENDPOINT='https://ai-meme-radar-verify-test.onrender.com/api/research/token-scan';
const CHAINS=new Set(['solana','bsc','base','ethereum']);
function instant(value,now,maxAge){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(value))return false;
 const t=Date.parse(value);
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,19)===value.slice(0,19)&&t<=now&&now-t<=maxAge;
}
// Match original UTC lookup timestamps, including the provider's microseconds.
function lookupInstant(value,now,maxAge){
 if(!instant(value,now,maxAge))return null;
 const fraction=/\.(\d{1,6})/.exec(value)?.[1]||'';
 return BigInt(Date.parse(value))*1000n+BigInt(fraction.padEnd(6,'0').slice(3));
}
function projectScan(data,target,now=Date.now()){
 if(data?.status!=='MARKET_ONLY'||data.scan_scope!=='USER_REQUESTED_BOUNDED_RESEARCH'||data.chain!==target.chain||
  !M.same(target.chain,data.contract_address,target.address)||!M.valid(target.chain,data.pool?.address)||
  data.source!=='DexScreener token-pairs API'||!instant(data.observed_at_utc,now,120000)||
  data.notification_enabled!==false||data.transaction_authorized!==false||data.security_clearance!==false||data.pvi_status!=='NOT_ISSUED')throw Error('INVALID_SCAN_EVIDENCE');
 const market=data.market||{},v=data.verification||{},risk=data.risk_monitor||{};
 const number=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e18?x:null;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const holder=target.chain==='solana'&&v.holder_status==='VERIFIED'&&v.holder_source==='Helius getTokenAccounts'&&count(v.holder_count)!==null&&instant(v.holder_observed_at_utc,now,600000);
 const trend=risk.holder_trend||{};
 const delta=count(trend.first_holder_count)!==null&&count(trend.latest_holder_count)!==null?trend.latest_holder_count-trend.first_holder_count:null;
 const expectedGrowth=delta!==null&&trend.first_holder_count>0?Math.round(delta/trend.first_holder_count*10000)/100:null;
 const firstInstant=lookupInstant(trend.first_observed_at_utc,now,900000);
 const lastInstant=lookupInstant(trend.latest_observed_at_utc,now,300000);
 const holderInstant=lookupInstant(v.holder_observed_at_utc,now,300000);
 const direction=delta===0?'UNCHANGED':delta>0?'INCREASING':'DECLINING';
 const growth=expectedGrowth!==null&&expectedGrowth===risk.holder_growth_pct&&trend.latest_holder_count===v.holder_count&&
  trend.status===direction&&holder&&holderInstant!==null&&Number.isSafeInteger(trend.verified_observations)&&trend.verified_observations>=2&&
  (trend.growth_count===undefined||trend.growth_count===delta)&&
  trend.holder_source===v.holder_source&&firstInstant!==null&&lastInstant!==null&&firstInstant<lastInstant&&
  lastInstant===holderInstant?number(risk.holder_growth_pct):null;
 const comparison=growth===null?null:{first_count:trend.first_holder_count,latest_count:trend.latest_holder_count,
  first_observed_at_utc:trend.first_observed_at_utc,latest_observed_at_utc:trend.latest_observed_at_utc,
  verified_observations:trend.verified_observations,net_change:delta,elapsed_seconds:Number(lastInstant-firstInstant)/1e6};
 const alerts=data.research_alerts;
 if(!alerts||alerts.scope!=='RESEARCH_ONLY'||alerts.external_notifications_enabled!==false||
  alerts.target?.chain!==target.chain||!M.same(target.chain,alerts.target.token_address,target.address)||
  !M.same(target.chain,alerts.target.pool_address,data.pool.address))throw Error('INVALID_ALERT_SCOPE');
 // This producer supplies no organic-window or concentration bundle. Positive
 // alerts are rejected instead of promoted from market counts.
 if(alerts.categories?.QUALIFIED_ORGANIC_VOLUME?.decision!=='UNVERIFIED')throw Error('UNSUPPORTED_POSITIVE_ALERT');
 const findings=[];
 const liquidity=alerts.categories?.LIQUIDITY_RISK;
 if(target.chain==='solana'&&liquidity?.decision==='MATCHED'&&instant(alerts.evaluated_at_utc,now,120000)&&Array.isArray(liquidity.findings)){
  const uint=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,19})$/.test(v)&&BigInt(v)<2n**64n;
  for(const f of liquidity.findings.slice(0,20)){
   if(f?.type==='QUOTE_RESERVE_DRAWDOWN'&&Number.isSafeInteger(f.before_slot)&&Number.isSafeInteger(f.after_slot)&&
      f.before_slot>0&&f.before_slot<f.after_slot&&[f.before_raw,f.after_raw,f.drop_raw].every(uint)&&
      BigInt(f.before_raw)-BigInt(f.after_raw)===BigInt(f.drop_raw)&&BigInt(f.drop_raw)>0n&&
      f.cause==='UNVERIFIED'&&f.liquidity_withdrawal==='UNVERIFIED'){
    findings.push({kind:'reserve',start:f.before_slot,end:f.after_slot,percent:100*Number(f.drop_raw)/Number(f.before_raw)});
   }else if(f?.type==='VERIFIED_SELL_QUOTE_OUTFLOW'&&Number.isSafeInteger(f.slot)&&f.slot>0&&
     typeof f.signature==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(f.signature)&&
     instant(f.observed_at_utc,now,300000)&&Number.isFinite(f.quote_outflow_pct)&&f.quote_outflow_pct>0&&f.quote_outflow_pct<=100){
    findings.push({kind:'sell',slot:f.slot,signature:f.signature,percent:f.quote_outflow_pct,observed:f.observed_at_utc});
   }
  }
 }
 const text=x=>typeof x==='string'?x.slice(0,80):'Unknown';
 return {...(findings.length?{liquidity_review:{evaluated:alerts.evaluated_at_utc,findings}}:{}),status:'OBSERVED',identity:{chain:target.chain,token:target.address,pool:data.pool.address},
  token:{name:text(data.token?.name),symbol:text(data.token?.symbol)},source:data.source,observed_at_utc:data.observed_at_utc,
  market:{liquidity_usd:M.amount(market.liquidity_usd),volume_5m_usd:M.amount(market.volume_5m_usd),
   buys_5m:count(market.buys_5m),sells_5m:count(market.sells_5m)},
  holders:{count:holder?v.holder_count:null,status:holder?'VERIFIED':['INCOMPLETE','UNAVAILABLE'].includes(v.holder_status)?v.holder_status:'UNVERIFIED',
   source:holder?v.holder_source:null,observed_at_utc:holder?v.holder_observed_at_utc:null,
   freshness:holder?(instant(v.holder_observed_at_utc,now,300000)?'RECENT':'STALE'):'UNAVAILABLE',
   lookup_mode:holder&&['NEW','CACHED'].includes(v.holder_lookup_mode)?v.holder_lookup_mode:'UNREPORTED',growth_pct:growth,comparison},
  unique_buyers:null,buyer_growth:null,wallet_dna:'UNAVAILABLE',liquidity_events:'UNAVAILABLE',token_security:'UNVERIFIED',
  alert_preview:{decision:'INSUFFICIENT_EVIDENCE',evaluator:'SHARED_RISK_MONITOR',dispatch_enabled:false},
  persistence:risk.storage_error?'UNAVAILABLE':risk.history_persistence==='SUPABASE_POSTGRESQL'?'SUPABASE_POSTGRESQL':'UNCONFIRMED',
  pvi_status:'NOT_ISSUED',transaction_authorized:false,security_clearance:false};
}
function bounded(promise,signal){
 return new Promise((resolve,reject)=>{
  const abort=()=>reject(Error('TIMEOUT'));
  if(signal.aborted)return abort();
  signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(x=>{signal.removeEventListener('abort',abort);resolve(x);},e=>{signal.removeEventListener('abort',abort);reject(e);});
 });
}
async function readScanJson(response,signal,limit){
 const reader=response.body?.getReader();
 if(!reader)throw Error('BODY_MISSING');
 const chunks=[];let size=0;
 try{
  for(;;){
   const part=await bounded(reader.read(),signal);
   if(part.done)break;
   size+=part.value.length;
   if(size>limit){void reader.cancel().catch(()=>{});throw Error('BODY_LIMIT');}
   chunks.push(part.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }finally{reader.releaseLock();}
}
function createTokenScan({key,request=fetch,clock=Date.now,timeoutMs=50000}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>50000)throw Error('INVALID_TIMEOUT');
 const pending=new Map(),cache=new Map();let until=0;
 return async function(req,res,url,json){
  if(req.method!=='POST')return json(405,{status:'METHOD_NOT_ALLOWED'});
  if(url.search||req.headers['x-radar-scan']!=='1'||String(req.headers['content-type']||'').split(';')[0]!=='application/json')return json(400,{status:'INVALID_SCAN_REQUEST'});
  try{const o=new URL(req.headers.origin);if(o.host!==req.headers.host||!['http:','https:'].includes(o.protocol)||
    req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return json(403,{status:'ORIGIN_REJECTED'});}catch{return json(403,{status:'ORIGIN_REJECTED'});}
  let target;
  try{
   let size=0;const chunks=[];req.setTimeout(5000,()=>req.destroy());
   for await(const chunk of req){size+=chunk.length;if(size>1024)throw Error('BODY_LIMIT');chunks.push(chunk);}req.setTimeout(0);
   target=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!target||Object.keys(target).sort().join()!=='address,chain'||!CHAINS.has(target.chain)||!M.valid(target.chain,target.address))throw Error('TARGET');
   if(target.chain!=='solana')target.address=target.address.toLowerCase();
  }catch{return json(400,{status:'INVALID_TARGET'});}
  const id=target.chain+':'+target.address;
  for(const [k,v]of cache)if(v.until<=clock())cache.delete(k);
  if(clock()<until)return json(429,{status:'RETRY_LATER'},{'Retry-After':String(Math.ceil((until-clock())/1000))});
  if(cache.has(id)){
   const old=cache.get(id),data=structuredClone(old.data);
   if(data.status==='OBSERVED'){
    data.gateway_response_mode='CACHED';
    if(!instant(data.observed_at_utc,clock(),120000))return json(503,{status:'SCAN_EVIDENCE_STALE'});
    if(data.holders.count!==null&&!instant(data.holders.observed_at_utc,clock(),300000)){data.holders.freshness='STALE';data.holders.growth_pct=null;data.holders.comparison=null;}
   }
   return json(old.code,data,old.headers);
  }
  const joined=pending.has(id);
  if(!joined){
   if(pending.size>=2||cache.size>=128)return json(429,{status:'RETRY_LATER'},{'Retry-After':'60'});
   pending.set(id,(async()=>{
    const signal=AbortSignal.timeout(timeoutMs);
    try{
     const response=await bounded(request(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','X-Radar-Test-Key':key},
      body:JSON.stringify(target),redirect:'manual',signal}),signal);
     const revision=response.headers.get('X-Radar-Backend-Revision');
     const backendRevision=/^[a-f0-9]{40}$/.test(revision||'')?revision:null;
     const report=status=>console.info(JSON.stringify({
      event:'RADAR_TOKEN_SCAN_RESPONSE',upstream_http_status:response.status,backend_revision:backendRevision,status
     }));
     if(!response.ok){
      if(response.status===404){
       let body;
       try{body=await readScanJson(response,signal,2048);}catch(error){if(signal.aborted)throw error;}
       if(body?.status==='UNAVAILABLE'&&body.reason==='not_found'){
        report('SCAN_MARKET_NOT_FOUND');
        return {code:404,data:{status:'SCAN_MARKET_NOT_FOUND',backend_revision:backendRevision}};
       }
       if(body?.status==='NOT_AVAILABLE'){
        report('BACKEND_SCAN_DISABLED');
        return {code:503,data:{status:'BACKEND_SCAN_DISABLED',backend_revision:backendRevision}};
       }
      }else{
       await response.body?.cancel();
      }
      if(response.status===429){const raw=response.headers.get('Retry-After')||'',n=/^\d+$/.test(raw)?Number(raw):Math.ceil((Date.parse(raw)-clock())/1000);const seconds=Number.isSafeInteger(n)&&n>0?n:60;until=clock()+seconds*1000;report('RETRY_LATER');return{code:429,data:{status:'RETRY_LATER'},headers:{'Retry-After':String(seconds)}};}
      const status=[401,403].includes(response.status)?'BACKEND_AUTH_REQUIRED':[404,405].includes(response.status)?'BACKEND_ROUTE_UNAVAILABLE':response.status===504?'BACKEND_TIMEOUT':'SCAN_UNAVAILABLE';
      report(status);
      return {code:response.status===504?504:503,data:{status,backend_revision:backendRevision}};
     }
     const data=projectScan(await readScanJson(response,signal,262144),target,clock());
     data.backend_revision=backendRevision;
     data.gateway_response_mode='UPSTREAM';
     report('OBSERVED');
     return {code:200,data};
    }catch{return{code:signal.aborted?504:503,data:{status:signal.aborted?'BACKEND_TIMEOUT':'SCAN_EVIDENCE_UNAVAILABLE'}};}
   })());
  }
  try{const out=await pending.get(id);if(cache.size<128||cache.has(id))cache.set(id,{...out,until:clock()+60000});return json(out.code,joined&&out.data.status==='OBSERVED'?{...out.data,gateway_response_mode:'COALESCED'}:out.data,out.headers);}finally{pending.delete(id);}
 };
}
module.exports={ENDPOINT,projectScan,createTokenScan};

