'use strict';
const UPSTREAM='https://ai-meme-radar-verify-test.onrender.com/api/research/snapshot';
const STATES=new Set(['READY','STALE','EMPTY','DEGRADED','UNAVAILABLE']);
const CHAINS=new Set(['solana','bsc','base','ethereum']);
function validAddress(chain,value){return typeof value==='string'&&(chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[0-9a-fA-F]{40}$/).test(value);}
function projectSnapshot(data,now=Date.now()){
 if(!data||!STATES.has(data.status)||!Array.isArray(data.tokens)||data.tokens.length>1000)throw Error('Invalid snapshot');
 const base={status:data.status,scan_completed_at_utc:null,scan_age_seconds:null,tokens:[],security_clearance:false,transaction_authorized:false,
  source:'AUTHENTICATED_RADAR_CACHE_NOT_INDEPENDENT_CHAIN_VERIFICATION'};
 if(data.status==='EMPTY'||data.status==='UNAVAILABLE')return base;
 const stamp=data.scan_completed_at_utc;
 const time=typeof stamp==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(stamp)?Date.parse(stamp):NaN;
 const canonical=Number.isFinite(time)?new Date(time).toISOString().slice(0,19):'';
 if(typeof stamp!=='string'||canonical!==stamp.slice(0,19))throw Error('Invalid calendar time');
 const ttl=data.stale_after_seconds;
 if(!Number.isFinite(time)||time>now||!Number.isFinite(ttl)||ttl<=0||ttl>300||typeof data.stale!=='boolean')throw Error('Invalid snapshot clock');
 const age=(now-time)/1000;
 base.scan_completed_at_utc=stamp;base.scan_age_seconds=age;
 if(data.status!=='READY'||data.stale||age>ttl){base.status=data.status==='DEGRADED'?'DEGRADED':'STALE';return base;}
 const safeText=value=>typeof value==='string'&&/^[\p{L}\p{N} ._$+\-]{1,64}$/u.test(value)?value:'Unknown';
 base.expires_at_utc=new Date(time+ttl*1000).toISOString();
 for(const row of data.tokens.slice(0,100)){
  if(!row||!CHAINS.has(row.chain)||!validAddress(row.chain,row.address))continue;
  // Token metadata alone does not establish a fresh token observation.
  // Do not project metrics/holders/security without separate provenance.
  base.tokens.push({chain:row.chain,address:row.address,symbol:safeText(row.symbol),name:safeText(row.name),
   liquidity_usd:null,volume_5m_usd:null,safety_status:'UNVERIFIED',source:'CACHED_CANDIDATE_METADATA_ONLY'});
 }
 return base;
}
function createSnapshotLoader({request=fetch,clock=Date.now}={}){
 let pending=null,cached=null,until=0;
 return async function load(key){
  if(typeof key!=='string'||!key)return {status:'BACKEND_AUTH_REQUIRED',tokens:[]};
  if(pending)return pending;
  if(clock()<until)return {status:'RETRY_LATER',tokens:[],retry_after_seconds:Math.ceil((until-clock())/1000)};
  if(cached&&clock()-cached.at<3000)return {...projectSnapshot(cached.data,clock()),backend_revision:cached.revision};
  pending=(async()=>{
   const signal=AbortSignal.timeout(6500);
   try{
    const response=await request(UPSTREAM,{headers:{Accept:'application/json','X-Radar-Test-Key':key},redirect:'manual',signal});
    if(!response.ok){
     await response.body?.cancel();
     if(response.status===429){
      const text=response.headers.get('Retry-After')||'',number=/^\d+$/.test(text)?Number(text):Math.ceil((Date.parse(text)-clock())/1000);
      const seconds=Number.isSafeInteger(number)&&number>0?number:30;
      until=clock()+seconds*1000;return {status:'RETRY_LATER',tokens:[],retry_after_seconds:seconds};
     }
     until=clock()+10000;
     return {status:[401,403].includes(response.status)?'BACKEND_AUTH_REQUIRED':response.status===404?'BACKEND_ROUTE_UNAVAILABLE':'UNAVAILABLE',tokens:[]};
    }
    if(!response.body)throw Error('No body');
    const reader=response.body.getReader(),chunks=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();throw Error('Too large');}chunks.push(value);}}
    finally{reader.releaseLock();}
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
    const reported = response.headers.get('X-Radar-Backend-Revision');
    const revision = /^[a-f0-9]{40}$/.test(reported || '') ? reported : null;
    const out = projectSnapshot(data, clock());
    cached = {data, revision, at:clock()};
    return {...out, backend_revision:revision};
   }catch(error){until=clock()+10000;return {status:signal.aborted||error?.name==='TimeoutError'?'BACKEND_TIMEOUT':'INVALID_OR_UNAVAILABLE_SNAPSHOT',tokens:[]};}
  })();
  try{return await pending;}finally{pending=null;}
 };
}
module.exports={UPSTREAM,projectSnapshot,createSnapshotLoader};
