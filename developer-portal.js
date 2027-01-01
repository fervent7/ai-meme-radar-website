(function(root){
'use strict';
const CHAINS=['solana','bsc','base','ethereum','arbitrum'];
function target(chain,address,pool){
 const valid=v=>typeof v==='string'&&(chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[a-fA-F0-9]{40}$/).test(v);
 if(!CHAINS.includes(chain)||!valid(address)||!valid(pool))throw Error('Choose a supported chain and complete token and pool addresses.');
 return {chain,address:chain==='solana'?address:address.toLowerCase(),pool:chain==='solana'?pool:pool.toLowerCase()};
}
function path(scope){return '/api/radar/history?'+new URLSearchParams(target(scope.chain,scope.address,scope.pool));}
function project(data,scope){
 const request_scope=target(scope.chain,scope.address,scope.pool);
 if(!data||!['READY','EMPTY','EVIDENCE_HELD'].includes(data.status)||!Array.isArray(data.observations)||data.observations.length>24)throw Error('Saved response unavailable.');
 if((data.status==='READY')!==(data.observations.length>0))throw Error('Contradictory saved response.');
 const observations=data.observations.map(row=>{
  if(!row||typeof row.observed_at_utc!=='string'||!Number.isFinite(Date.parse(row.observed_at_utc)))throw Error('Source timestamp unavailable.');
  const market=row.market_source==='DexScreener token-pairs API';
  const number=v=>Number.isFinite(v)&&v>=0?v:null;
  const holder=Number.isSafeInteger(row.holder_count)&&row.holder_count>=0&&typeof row.holder_observed_at_utc==='string'&&Number.isFinite(Date.parse(row.holder_observed_at_utc));
  return {observed_at_utc:row.observed_at_utc,market_source:market?row.market_source:null,
   liquidity_usd:market?number(row.liquidity_usd):null,volume_5m_usd:market?number(row.volume_5m_usd):null,
   holder_count:holder?row.holder_count:null,holder_observed_at_utc:holder?row.holder_observed_at_utc:null};
 });
 return {contract:'GATEWAY_REVIEW_CONTRACT_V1',request_scope,status:data.status,basis:'SAVED_HISTORY_ONLY',transaction_authorized:false,pvi_issued:false,observations};
}
async function read(response){
 const reader=response.body?.getReader();if(!reader)throw Error('Missing response.');let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>131072){await reader.cancel();throw Error('Response exceeds preview limit.');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function mount(doc,win){
 const form=doc.getElementById('developer-form');if(!form)return;
 const status=doc.getElementById('developer-status'),preview=doc.getElementById('developer-request'),output=doc.getElementById('developer-response'),run=doc.getElementById('developer-run');
 const fields=['chain','address','pool'].map(k=>doc.getElementById('developer-'+k));let sequence=0,controller=null,busy=false,cooldown=0;
 function scope(){return target(...fields.map(x=>x.value.trim()));}
 function clear(){sequence++;controller?.abort();output.textContent='No saved response loaded.';try{preview.textContent='GET '+path(scope())+'\nCredentials: existing website session (same origin)';status.textContent='Request prepared locally. No network request made.';}catch(error){preview.textContent='Complete the exact research context.';status.textContent=error.message;}}
 const query=new URLSearchParams(win.location.search);fields.forEach((f,i)=>{const v=query.get(['chain','address','pool'][i]);if(v)f.value=v;f.addEventListener('input',clear);f.addEventListener('change',clear);});clear();
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;output.textContent='No saved response loaded.';
  if(Date.now()<cooldown){status.textContent='Cooldown active. Wait before requesting saved history again.';return;}
  let selected;try{selected=scope();}catch(error){status.textContent=error.message;return;}
  if(win.RADAR_CACHED_HISTORY_ENABLED!==true){status.textContent='Authenticated saved gateway unavailable in this build. No request sent.';return;}
  const ticket=++sequence;controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8000);busy=true;run.disabled=true;status.textContent='Reading saved history only…';
  try{
   const response=await win.fetch(path(selected),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
   if(ticket!==sequence)return;
   if(response.status===429){const raw=response.headers.get('Retry-After')||'';const seconds=/^\d+$/.test(raw)?Number(raw):Math.ceil((Date.parse(raw)-Date.now())/1000);cooldown=Date.now()+1000*(Number.isFinite(seconds)&&seconds>0?Math.min(seconds,86400):30);throw Error('Saved gateway cooldown. No automatic retry.');}
   if(!response.ok)throw Error([401,403].includes(response.status)?'Website authentication required. Sign in through the existing test gateway.':'Saved history unavailable. No provider refresh or fallback requested.');
   const result=project(await read(response),selected);if(ticket!==sequence)return;
   output.textContent=JSON.stringify(result,null,2);status.textContent=result.status==='READY'?'Saved response loaded with original source times. This is historical research, not live API or safety acceptance.':result.status==='EMPTY'?'No saved observations returned for this exact context.':'Saved evidence held. No usable observations.';
  }catch(error){if(ticket===sequence){output.textContent='No saved response loaded.';status.textContent=error.name==='AbortError'?'Saved request timed out. No automatic retry.':error.message;}}
  finally{clearTimeout(timeout);busy=false;run.disabled=false;}
 });
}
const api={CHAINS,target,path,project,read,mount};if(typeof module==='object'&&module.exports)module.exports=api;else{root.RadarDeveloperPortal=api;mount(root.document,root);}
})(typeof window==='object'?window:globalThis);
