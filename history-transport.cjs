'use strict';
const {randomUUID,createHash}=require('node:crypto');
const PATHS=new Set(['/api/research/holder-history','/api/research/risk-history','/api/research/onchain-history','/api/research/saved-targets']);
const SHA=/^[a-f0-9]{40}$/;
const ID=/^[a-f0-9-]{36}$/;
function createHistoryTransport({request=fetch,clock=Date.now,cacheMs=3000,log=()=>{}}={}){
 const pending=new Map(),cache=new Map();let cooldown=null;
 const reply=value=>new Response(value.body,{status:value.status,headers:value.headers});
 return async function shared(url,options){
  url=new URL(url);if(url.origin!=='https://ai-meme-radar-verify-test.onrender.com'||!PATHS.has(url.pathname))throw Error('Invalid history upstream');
  const identity=createHash('sha256').update(String(options.headers['X-Radar-Test-Key']||'')).digest('hex');
  const key=identity+url.href;
  if(cooldown&&cooldown.identity===identity&&clock()<cooldown.until){
   return reply({...cooldown.value,headers:{...cooldown.value.headers,'Retry-After':String(Math.ceil((cooldown.until-clock())/1000)),'X-Radar-History-Hop':'GATEWAY_COOLDOWN'}});
  }
  if(pending.has(key))return reply(await pending.get(key));
  const saved=cache.get(key);if(saved&&clock()<saved.until)return reply({...saved.value,headers:{...saved.value.headers,'X-Radar-History-Cache':'HIT'}});
  if(pending.size>=2)return new Response('',{status:503,headers:{'X-Radar-History-Hop':'GATEWAY_BUDGET','Retry-After':'1'}});
  const id=randomUUID(),started=clock();
  const task=(async()=>{
   const response=await request(url,{...options,headers:{...options.headers,'X-Radar-Request-Id':id}});
   const echoed=response.headers.get('X-Radar-Request-Id');
   const application=response.headers.get('X-Radar-History-Origin')==='APPLICATION_SAVED_HISTORY'&&echoed===id;
   const revision=response.headers.get('X-Radar-Backend-Revision');
   const headers={'X-Radar-Request-Id':id,'X-Radar-History-Hop':application?'RADAR_APPLICATION':'UPSTREAM_UNATTRIBUTED',
    'X-Radar-Backend-Revision':SHA.test(revision||'')?revision:'UNREPORTED'};
   let body='';
   if(response.ok||(response.status===503&&application&&response.body)){
    if(!response.body)throw Error('No history response');
    const reader=response.body.getReader(),chunks=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>(response.ok?1048576:4096)){await reader.cancel();throw Error('History too large');}chunks.push(value);}}
    finally{reader.releaseLock();}
    body=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size));
    if(!response.ok){
     let failure;try{failure=JSON.parse(body);}catch{}
     const allowed=['/api/research/holder-history','/api/research/onchain-history'].includes(url.pathname)?['ONCHAIN_JOURNAL_NOT_CONFIGURED','ONCHAIN_JOURNAL_UNAVAILABLE']:['SAVED_HISTORY_UNAVAILABLE'];
     body=allowed.includes(failure?.status)?JSON.stringify({status:failure.status}):'';
    }
   }else await response.body?.cancel();
   const value={status:response.status,headers,body};
   if(response.status===429||(response.status===504&&response.headers.has('Retry-After'))){
    const text=response.headers.get('Retry-After')||'',number=/^\d+$/.test(text)?Number(text):Math.ceil((Date.parse(text)-clock())/1000);
    const seconds=Number.isSafeInteger(number)&&number>0?number:30;
    headers['Retry-After']=String(seconds);cooldown={identity,until:clock()+seconds*1000,value};
   }
   if(response.ok&&cacheMs>0){
    for(const [k,v] of cache)if(v.until<=clock())cache.delete(k);
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(key,{value,until:clock()+cacheMs});
   }
   log({component:'saved_history_transport',request_id:ID.test(id)?id:null,status:response.status,origin:headers['X-Radar-History-Hop'],backend_revision:headers['X-Radar-Backend-Revision'],elapsed_ms:clock()-started});
   return value;
  })().catch(error=>{
   const timedOut=options.signal?.reason?.name === 'TimeoutError' || error?.name === 'TimeoutError';
   log({component:'saved_history_transport',request_id:id,status:timedOut?504:503,
    origin:timedOut?'GATEWAY_UPSTREAM_TIMEOUT':'GATEWAY_UPSTREAM_FAILURE',
    backend_revision:'UNREPORTED',elapsed_ms:clock()-started});
   throw error;
  });
  pending.set(key,task);try{return reply(await task);}finally{pending.delete(key);}
 };
}
module.exports={createHistoryTransport};
