'use strict';
const {createHash}=require('node:crypto');
const {ruleModel,projectResult}=require('./rule-model.cjs');
const URL_FIXED='https://ai-meme-radar-verify-test.onrender.com/api/research/rules/evaluate';
async function body(req){req.setTimeout(5000,()=>req.destroy());let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw Error('BODY_LIMIT');chunks.push(chunk);}req.setTimeout(0);return Buffer.concat(chunks).toString('utf8');}
function bounded(promise,signal){
 if(signal.aborted)return Promise.reject(Error('PREVIEW_TIMEOUT'));
 return new Promise((resolve,reject)=>{const abort=()=>reject(Error('PREVIEW_TIMEOUT'));signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});});
}
function createRulePreview({key,request=fetch,clock=Date.now,timeoutMs=7000}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>7000)throw Error('INVALID_PREVIEW_TIMEOUT');
 const pending=new Map(),cache=new Map();let cooldown=0;
 return async function(req,res,url,json){
  if(req.method!=='POST')return json(405,{status:'METHOD_NOT_ALLOWED'});
  if(url.search||req.headers['x-radar-research-preview']!=='1'||String(req.headers['content-type']||'').split(';')[0]!=='application/json')return json(400,{status:'INVALID_PREVIEW_REQUEST'});
  try{const origin=new URL(req.headers.origin);if(origin.host!==req.headers.host||!['http:','https:'].includes(origin.protocol)||
    req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return json(403,{status:'ORIGIN_REJECTED'});}catch{return json(403,{status:'ORIGIN_REJECTED'});}
  let raw,rule;try{raw=await body(req);rule=ruleModel(JSON.parse(raw));}catch(e){return json(e.message==='BODY_LIMIT'?413:400,{status:'INVALID_RULE'});}
  const hash=createHash('sha256').update(raw).digest('hex');
  for(const[id,x]of cache)if(clock()-x.time>=5000)cache.delete(id);
  if(clock()<cooldown)return json(429,{status:'RETRY_LATER'},{'Retry-After':String(Math.ceil((cooldown-clock())/1000))});
  if(cache.has(hash))return json(200,cache.get(hash).result);
  if(pending.has(hash)){const x=await pending.get(hash);return json(x.code,x.data,x.headers);}
  if(pending.size>=2)return json(429,{status:'PREVIEW_BUDGET'},{'Retry-After':'2'});
  const task=(async()=>{
   const signal=AbortSignal.timeout(timeoutMs);
   try{
    const response=await bounded(request(URL_FIXED,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','X-Radar-Test-Key':key},body:raw,redirect:'manual',signal}),signal);
    if(!response.ok){await bounded(response.body?.cancel(),signal);
     if(response.status===429){const h=response.headers.get('Retry-After')||'';const parsed=/^\d+$/.test(h)?Number(h):Math.ceil((Date.parse(h)-clock())/1000);const seconds=Number.isSafeInteger(parsed)&&parsed>0?parsed:30;cooldown=clock()+seconds*1000;return{code:429,data:{status:'RETRY_LATER'},headers:{'Retry-After':String(seconds)}};}
     return {code:response.status===400?400:503,data:{status:[401,403].includes(response.status)?'BACKEND_AUTH_REQUIRED':response.status===400?'INVALID_RULE':'SAVED_HISTORY_UNAVAILABLE'}};
    }
    const reader=response.body.getReader(),chunks=[];let size=0;
    for(;;){const x=await bounded(reader.read(),signal);if(x.done)break;size+=x.value.length;if(size>65536){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(x.value);}
    const data=projectResult(JSON.parse(Buffer.concat(chunks).toString('utf8')),rule);
    if(cache.size>=16)cache.delete(cache.keys().next().value);cache.set(hash,{time:clock(),result:data});
    return{code:200,data};
   }catch{return{code:signal.aborted?504:503,data:{status:signal.aborted?'BACKEND_TIMEOUT':'EVALUATION_UNAVAILABLE'}};}
  })();pending.set(hash,task);
  try{const x=await task;return json(x.code,x.data,x.headers);}finally{pending.delete(hash);}
 };
}
module.exports={createRulePreview};
