'use strict';
const form=document.getElementById('scan'),result=document.getElementById('result'),status=document.getElementById('status'),button=form.querySelector('button');
const set=(id,v)=>{document.getElementById(id).textContent=v;};
const usd=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',...(v>0&&v<1?{maximumSignificantDigits:8}:{minimumFractionDigits:2,maximumFractionDigits:2})}).format(v):'Unavailable';
const count=v=>Number.isSafeInteger(v)&&v>=0?String(v):'Unavailable';
let current=0,refresh=null,automatic=false,remaining=0,blockedUntil=0;
function stop(){clearTimeout(refresh);refresh=null;}
function schedule(delay=65000){
 const live=document.getElementById('liveResearchStatus');
 if(!live)return;
 if(remaining<=0){live.textContent='Automatic checks ended. Scan again for a new observation.';return;}
 live.textContent='Automatic checks remaining: '+remaining+'. Paused while this page is hidden.';
 const target=form.address.value.trim(),network=form.chain.value;
 refresh=setTimeout(()=>{
  if(target!==form.address.value.trim()||network!==form.chain.value)return;
  if(document.hidden){schedule();return;}
  remaining--;automatic=true;
  try{form.requestSubmit();}finally{automatic=false;}
 },delay);
}
function networkChoice(show){
 form.chain.hidden=!show;
 form.querySelector('label[for="chain"]').hidden=!show;
 if(!show)form.chain.value='auto';
}
let resolved=null;
function reset(){remaining=0;resolved=null;stop();current++;result.hidden=true;button.disabled=false;status.textContent='';}
form.address.addEventListener('input',()=>{reset();networkChoice(false);});
form.chain.addEventListener('change',reset);
function age(d){
 const stamp=d.venue?.pool_created_at_ms,ms=Date.parse(d.observed_at_utc)-stamp;
 if(!Number.isSafeInteger(stamp)||!Number.isFinite(ms)||ms<0)return 'Unavailable';
 const minutes=Math.floor(ms/60000);
 return minutes>=1440?Math.floor(minutes/1440)+' days':minutes>=60?Math.floor(minutes/60)+' h':minutes+' min';
}
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(Date.now()<blockedUntil){status.textContent='Scanner cooling down. Try again after '+new Date(blockedUntil).toLocaleTimeString()+'.';return;}
 if(button.disabled)return;
 if(!automatic)remaining=2;
 resolved=null;stop();const n=++current;result.hidden=true;button.disabled=true;status.textContent='Requesting market observation…';
 const q=new URLSearchParams({chain:form.chain.value,address:form.address.value.trim()});
 try{
  const r=await fetch('/api/public/market?'+q,{headers:{'X-Radar-Public-Market':'1'},cache:'no-store',signal:AbortSignal.timeout(25000)});
  const d=await r.json();if(n!==current)return;
  if(!r.ok||d.status!=='OBSERVED'){
   if(r.status===429){
    const value=Number(r.headers.get('Retry-After'));
    const wait=Number.isSafeInteger(value)&&value>0&&value<=86400?value:60;
    blockedUntil=Date.now()+1000*wait;
    status.textContent='Scanner cooling down. Try again after '+new Date(blockedUntil).toLocaleTimeString()+'.';
    if(wait<=120)schedule(1000*wait+500);
    return;
   }
   if(r.status===409&&d.status==='NETWORK_REQUIRED'){
    networkChoice(true);
    status.textContent='Multiple indexed networks match. Choose a network to continue.';
    return;
   }
   status.textContent=d.status==='NO_INDEXED_POOL'?'No indexed pool found for this token and network.':d.status==='RETRY_LATER'?'Research capacity is temporarily limited. Try again later.':d.status==='INVALID_TARGET'?'Check the token address and network.':'Market research is currently unavailable.';
   return;
  }
  const {chain,token,pool}=d.identity||{};
  const requested=q.get('address'),network=q.get('chain');
  const valid=chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[0-9a-f]{40}$/i;
  const ageMs=Date.now()-Date.parse(d.observed_at_utc);
  if(!['ethereum','bsc','base','solana'].includes(chain)||(network!=='auto'&&chain!==network)||
     !valid.test(token)||!valid.test(pool)||(chain==='solana'?token!==requested:token.toLowerCase()!==requested.toLowerCase())||
     d.scope!=='PUBLIC_MARKET_ONLY'||d.pvi_status!=='NOT_ISSUED'||d.security_clearance!==false||
     d.transaction_authorized!==false||d.notification_enabled!==false||!(ageMs>=0&&ageMs<=120000))throw Error('UNVERIFIED_RESPONSE');
  resolved={address:requested,chain};
  setTimeout(()=>{if(n===current&&!result.hidden){
   status.textContent='Historical observation · Refresh to request current data.';
  }},120001-ageMs);
  set('token',d.token.name+' · '+d.token.symbol);set('identity',d.identity.chain+' · Token '+d.identity.token+' · Pool '+d.identity.pool);
  set('source','Provider-reported · '+new Date(d.observed_at_utc).toISOString()+' · '+d.source+(d.response_mode==='CACHED'?' · Cached observation':''));
  set('venue',d.venue?.dex||'Unavailable');set('age',age(d));
  set('liquidity',usd(d.market.liquidity_usd));set('volume',usd(d.market.volume_5m_usd));set('price',usd(d.market.price_usd));set('trades',count(d.market.buys_5m)+' / '+count(d.market.sells_5m));
  status.textContent='Market observation loaded.';result.hidden=false;schedule();
 }catch{if(n===current)status.textContent='Market research is unavailable. Try again later.';}
 finally{if(n===current)button.disabled=false;}
});
document.getElementById('open-intelligence').addEventListener('click',event=>{
 if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 try{
  const key='radar.staging.next.v1',address=form.address.value.trim();
  sessionStorage.removeItem(key);
  sessionStorage.removeItem('radar.research.next.v1');
  const chain=resolved?.address===address?resolved.chain:
    (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)?'solana':form.chain.value||'auto');
  if(address)sessionStorage.setItem(key,JSON.stringify({address,chain,at:Date.now()}));
 }catch{}
});
