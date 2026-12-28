'use strict';
const form=document.getElementById('scan'),result=document.getElementById('result'),status=document.getElementById('status'),button=form.querySelector('button');
const set=(id,v)=>{document.getElementById(id).textContent=v;};
const usd=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:8}).format(v):'Unavailable';
const count=v=>Number.isSafeInteger(v)&&v>=0?String(v):'Unavailable';
let current=0,refresh=null;
function stop(){clearTimeout(refresh);refresh=null;}
function schedule(){
 if(!document.getElementById('liveResearchStatus'))return;
 refresh=setTimeout(()=>{if(!document.hidden)form.requestSubmit();else schedule();},31000);
}
function networkChoice(show){
 form.chain.hidden=!show;
 form.querySelector('label[for="chain"]').hidden=!show;
 if(!show)form.chain.value='auto';
}
function reset(){stop();current++;result.hidden=true;button.disabled=false;status.textContent='';}
form.address.addEventListener('input',()=>{reset();networkChoice(false);});
form.chain.addEventListener('change',reset);
function age(d){
 const stamp=d.venue?.pool_created_at_ms,ms=Date.parse(d.observed_at_utc)-stamp;
 if(!Number.isSafeInteger(stamp)||!Number.isFinite(ms)||ms<0)return 'Unavailable';
 const minutes=Math.floor(ms/60000);
 return minutes>=1440?Math.floor(minutes/1440)+' days':minutes>=60?Math.floor(minutes/60)+' h':minutes+' min';
}
form.addEventListener('submit',async e=>{
 e.preventDefault();stop();const n=++current;result.hidden=true;button.disabled=true;status.textContent='Requesting market observation…';
 const q=new URLSearchParams({chain:form.chain.value,address:form.address.value.trim()});
 try{
  const r=await fetch('/api/public/market?'+q,{headers:{'X-Radar-Public-Market':'1'},cache:'no-store',signal:AbortSignal.timeout(25000)});
  const d=await r.json();if(n!==current)return;
  if(!r.ok||d.status!=='OBSERVED'){
   if(d.status==='NETWORK_REQUIRED'||d.status==='NO_INDEXED_POOL'){
    networkChoice(true);
    status.textContent=d.status==='NETWORK_REQUIRED'?'Multiple indexed networks match. Choose a network to continue.':'No indexed match. Check a specific network or try again later.';
    return;
   }
   status.textContent=d.status==='NO_INDEXED_POOL'?'No indexed pool found for this token and network.':d.status==='RETRY_LATER'?'Research capacity is temporarily limited. Try again later.':d.status==='INVALID_TARGET'?'Check the token address and network.':'Market research is currently unavailable.';
   return;
  }
  set('token',d.token.name+' · '+d.token.symbol);set('identity',d.identity.chain+' · Token '+d.identity.token+' · Pool '+d.identity.pool);
  set('source','Provider-reported · '+new Date(d.observed_at_utc).toISOString()+' · '+d.source+(d.response_mode==='CACHED'?' · Cached observation':''));
  set('venue',d.venue?.dex||'Unavailable');set('age',age(d));
  set('liquidity',usd(d.market.liquidity_usd));set('volume',usd(d.market.volume_5m_usd));set('price',usd(d.market.price_usd));set('trades',count(d.market.buys_5m)+' / '+count(d.market.sells_5m));
  status.textContent='Market observation loaded.';result.hidden=false;schedule();
 }catch{if(n===current)status.textContent='Market research is unavailable. Try again later.';}
 finally{if(n===current)button.disabled=false;}
});
