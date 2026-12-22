(()=>{'use strict';const $=id=>document.getElementById(id);const base=String(window.RADAR_API_BASE||'').trim().replace(/\/+$/,'');const configured=/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base);const set=(id,v)=>{const e=$(id);if(e)e.textContent=v};const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:0}):'Unavailable';const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e};let loading=false;async function load(){
 if(window.RADAR_READONLY_SNAPSHOT_ENABLED!==true){
  set('healthBadge','GATEWAY REQUIRED');set('connection','Static test website');
  set('statusText','Unavailable');set('radarNotice','Authenticated research requires the server-backed test gateway. This static preview does not connect to production Radar.');return;
 }
 if(loading)return;loading=true;
 const oldRows=$('tokenRows');if(oldRows)oldRows.replaceChildren();
 set('updated','No current result while reading cached research');
 set('connection','Reading cached research…');set('healthBadge','CONNECTING');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('/api/radar/snapshot',{signal:controller.signal,cache:'no-store',credentials:'same-origin'});
  const data=await response.json();
  const ready=response.ok&&data.status==='READY';
  set('connection',ready?'Authenticated cache connected':'Research unavailable');
  set('healthBadge',ready?'CACHE RECENT':String(data.status||'UNAVAILABLE'));
  set('statusText',ready?'Cached discovery':'Unavailable');
  for(const id of ['scansText','alertsText','fresh','candidates','eligible'])set(id,'—');
  set('updated',data.scan_completed_at_utc?'Scan completed '+data.scan_completed_at_utc:'No verified scan time');
  const notices={
   BACKEND_AUTH_REQUIRED:'The gateway cannot authenticate to the Radar test service. Only the service owner can correct server-side access.',
   BACKEND_ROUTE_UNAVAILABLE:'The Radar test service does not expose the required cached research route.',
   BACKEND_TIMEOUT:'Radar test service timed out. No fresh result is available.',
   RETRY_LATER:'Shared provider cooldown is active. Retry later; repeated clicks will not start new requests.',
   STALE:'The original scan has expired. Historical metadata is withheld from current discovery.',
   EMPTY:'No completed scan is available. Reading this page does not start a scanner.',
   DEGRADED:'The cached scan is degraded. Current discovery is withheld.'
  };
  set('radarNotice',ready?'Cached candidate metadata only. Scan freshness does not verify token-specific liquidity, holders or security; those fields remain unavailable.':notices[data.status]||'Research is unavailable. No current result can be verified.');
  const tbody=$('tokenRows');if(!tbody)return;tbody.replaceChildren();
  const tokens=ready&&Array.isArray(data.tokens)?data.tokens.slice(0,12):[];
  if(!tokens.length){const tr=node('tr'),td=node('td','No current authenticated candidates available.');td.colSpan=6;td.className='empty';tr.append(td);tbody.append(tr);}
  for(const t of tokens){
   const tr=node('tr'),identity=node('td',t.symbol||'Unknown');
   identity.append(node('small',t.name&&t.name!==t.symbol?' · '+t.name:''));
   tr.append(identity,node('td',t.chain||'—'),node('td','Unavailable'),node('td','Unavailable'),node('td','UNVERIFIED'));
   const td=node('td'),link=node('a','View ↗');link.className='tablelink';link.href='research.html?'+new URLSearchParams({address:t.address||'',chain:t.chain||''})+'#research';td.append(link);tr.append(td);tbody.append(tr);
  }
 }catch(error){set('connection','Unavailable');set('healthBadge','UNAVAILABLE');set('statusText','Unavailable');set('radarNotice',error.name==='AbortError'?'Cached research request timed out.':'Cached research could not be read.');}
 finally{clearTimeout(timer);loading=false;}
}
const refresh=$('refresh');if(refresh){refresh.addEventListener('click',load);load()}
const results=$('researchResults');if(!results)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>!Number.isFinite(n)||n<0?'Unavailable':n>0&&n<0.01?'Less than $0.01':'$'+n.toLocaleString('en-US',{maximumFractionDigits:2});
const short=s=>String(s||'—').length>22?String(s).slice(0,10)+'…'+String(s).slice(-8):String(s||'—');
const valid=s=>/^0x[a-fA-F0-9]{40}$/.test(s)||(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s));
let researchController;
const LIVE_INTERVAL_MS=30000;
const LIVE_RATE_LIMIT_COOLDOWN_MS=60000;
let liveTimer=null;
let liveRun=null;
let liveRetryAt=0;
const savedOnlyEntry = typeof window !== 'undefined' && typeof window.location?.search === 'string' &&
 new URLSearchParams(window.location.search).get('source') === 'saved';
let livePaused = savedOnlyEntry;
function stopLive(){
 if(liveTimer){clearInterval(liveTimer);liveTimer=null}
 const previous=liveRun;
 liveRun=null;
 previous?.controller?.abort();
}
const liveStatus=()=>document.getElementById('liveResearchStatus');
function liveMessage(message){const el=liveStatus();if(el)el.textContent=message}
async function refreshLive(){
 if(livePaused||liveRun||document.hidden||Date.now()<liveRetryAt)return;
 const cards=[...results.querySelectorAll('.research-primary[data-pool][data-chain]')];
 if(!cards.length){stopLive();return}
 const run={controller:null};
 liveRun=run;
 try{
  let successful=0;
  for(const [index,card] of cards.entries()){
   const chain=card.dataset.chain,pool=card.dataset.pool;
   if(liveRun!==run)return;
   const controller=new AbortController();
   run.controller=controller;
   const timer=setTimeout(()=>controller.abort(),12000);
   try{
    const url='https://api.dexscreener.com/latest/dex/pairs/'+encodeURIComponent(chain)+'/'+encodeURIComponent(pool);
    const res=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(liveRun!==run)return;
    if(res.status===429){
     liveRetryAt=Date.now()+LIVE_RATE_LIMIT_COOLDOWN_MS;
     for(const pending of cards.slice(index))pending.dataset.stale='true';
     liveMessage('⚠ Market provider rate limited live updates · showing last available prices');
     return;
    }
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=await res.json();
    if(liveRun!==run)return;
    if(controller.signal.aborted)throw Error('Refresh timed out');
    const pair=(Array.isArray(data.pairs)?data.pairs:[]).find(p=>String(p.chainId).toLowerCase()===chain.toLowerCase()&&window.RadarIdentity.sameAddress(chain,String(p.pairAddress),pool));
    if(!pair)throw Error('Exact pool not returned');
    const token=card.dataset.token;
    if(!window.RadarIdentity.matchesToken(pair,token))throw Error('Token mismatch');
    const replacement=renderLivePair(pair,token);
    const history = card.querySelector?.('.cached-research');
    const nextHistory = replacement.querySelector?.('.cached-research');
    if (history && nextHistory) nextHistory.replaceWith(history);
    card.replaceWith(replacement);successful++;
   }catch(e){if(liveRun!==run)return;card.dataset.stale='true'}finally{clearTimeout(timer)}
  }
  liveMessage(successful===cards.length?'● Live market snapshots · updated '+new Date().toLocaleTimeString()+' · refresh every 30s':
   '⚠ Some prices are stale · '+successful+'/'+cards.length+' pools updated · retrying in 30s');
 }finally{if(liveRun===run)liveRun=null}
}
let renderLivePair=()=>{throw Error('Research card renderer not ready')};
function syncLiveControl(){
 const control=document.getElementById('liveRefreshToggle');
 if(!control)return;
 control.textContent=livePaused?'Resume automatic refresh':'Pause automatic refresh';
 control.setAttribute?.('aria-pressed',String(livePaused));
}
function pausedLiveMessage(){
 liveMessage('Automatic market refresh paused · showing last available snapshots. Token searches and saved history remain available.');
}
function startLive(){
 stopLive();syncLiveControl();
 if(livePaused){pausedLiveMessage();return}
 liveMessage('● Live updates enabled · refresh every 30s');
 liveTimer=setInterval(refreshLive,LIVE_INTERVAL_MS);
}
function setLivePaused(paused){
 if(livePaused===paused)return;
 livePaused=paused;stopLive();syncLiveControl();
 if(livePaused){
  for(const card of results.querySelectorAll('.research-primary[data-pool][data-chain]'))card.dataset.stale='true';
  pausedLiveMessage();return;
 }
 startLive();
 return refreshLive(); // User-requested refresh still respects the shared429 cooldown.
}
const liveToggle=document.getElementById('liveRefreshToggle');
if(liveToggle?.addEventListener){
 liveToggle.addEventListener('click',()=>setLivePaused(!livePaused));
 syncLiveControl();
 if (savedOnlyEntry) pausedLiveMessage();
}

function radarPreviewLink(chain,address,pool){
 const supported=['solana','base','ethereum','bsc','robinhood','arbitrum','polygon','avalanche','optimism','linea','zksync_era','fantom','mantle','cronos'];
 const radarChain=chain==='zksync'?'zksync_era':chain;
 const addressPattern=radarChain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[a-fA-F0-9]{40}$/;
 if(!supported.includes(radarChain)||typeof address!=='string'||typeof pool!=='string'||!addressPattern.test(address)||!addressPattern.test(pool))return null;
 const url=new URL('https://ai-meme-radar-research-gateway-test.onrender.com/frontend-v4-review/pages/terminal.html');
 url.searchParams.set('source','saved');
 url.searchParams.set('chain',radarChain);
 url.searchParams.set('address',address);
 url.searchParams.set('pool',pool);
 const link=node('a','Open authenticated Research Terminal (TEST)');
 link.href=url.href;
 link.target='_blank';
 link.rel='noopener noreferrer';
 return link;
}

let unifiedSequence=0;
const indexedReader=typeof window!=='undefined'&&window.RadarUnifiedSearch?window.RadarUnifiedSearch.createIndexedReader():null;
function reportUnified(detail){
 if(typeof window==='undefined')return null;
 if(detail.phase==='loading')detail.seq=++unifiedSequence;
 window.RadarUnifiedMarketState=detail;
 if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('radar:market-search',{detail}));
 return detail.seq;
}
if(typeof window!=='undefined')window.addEventListener?.('radar:saved-only',()=>{
 const pending = researchController;
 if (pending) {
  researchController = null;
  pending.abort();
  $('searchBtn').disabled = false;
 }
 setLivePaused(true);
});

async function research({chain: selectedChain} = {}){const address=$('address').value.trim();if(!valid(address)){set('searchHelp','Paste a valid 0x EVM address (42 characters) or Solana-style base58 mint (32–44 characters).');return}
if(selectedChain && !window.RadarIdentity.addressMatchesNetwork(selectedChain,address)){
 $('address').setAttribute?.('aria-invalid','true');
 set('searchHelp','Address format does not match the selected network. Choose a matching network or All indexed networks.');
 return;
}
$('address').setAttribute?.('aria-invalid','false');
const unifiedId=typeof reportUnified==='function'?reportUnified({phase:'loading',address,chain:selectedChain||''}):null;
stopLive();
researchController?.abort();
const controller = new AbortController();
researchController = controller;
const {signal} = controller;
let timedOut = false;
let rateLimited = false;
const deadline = setTimeout(() => {
 timedOut = true;
 controller.abort();
}, 12000);
set('searchHelp','Searching indexed trading pairs across networks…');results.replaceChildren();liveMessage('Searching…');$('searchBtn').disabled=true;
try{const response=await (typeof indexedReader==='function'?indexedReader(address):fetch('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(address),{signal,cache:'no-store'}));if(!response.ok){rateLimited=response.status===429;throw Error('Market provider request failed');}const data=await response.json();
if(researchController!==controller)return;
if(signal.aborted)throw new Error('Market research timed out');
const matches=(Array.isArray(data.pairs)?data.pairs:[]).filter(x=>(!selectedChain||x.chainId===selectedChain||(window.RadarUnifiedSearch&&window.RadarUnifiedSearch.canonical(x.chainId)===window.RadarUnifiedSearch.canonical(selectedChain)))&&window.RadarIdentity.matchesToken(x,address));
if(typeof reportUnified==='function')reportUnified({phase:'complete',address,chain:selectedChain||'',seq:unifiedId,pairs:matches.slice(0,200)});
if(!matches.length){set('searchHelp','No exact-address indexed trading pool found. This does NOT prove the contract does not exist or that liquidity is zero.');results.innerHTML='<div class="research-note">No indexed pool matched this exact address. Contract existence, holder count and sellability remain unverified.</div>';return}
const groups=new Map();const seen=new Set();for(const pair of matches){const chain=String(pair.chainId||'unknown');const key=window.RadarIdentity.poolKey(pair);if(seen.has(key))continue;seen.add(key);if(!groups.has(chain))groups.set(chain,[]);groups.get(chain).push(pair)}
const total=[...groups.values()].reduce((n,arr)=>n+arr.length,0);
set('searchHelp',total+' exact-address indexed pool(s) on '+groups.size+' network(s). Showing the strongest reported-liquidity pool on each network; other pools are collapsed.');
const num=x=>{if(typeof x==='number')return Number.isFinite(x)?x:null;if(typeof x!=='string')return null;const value=x.trim();return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)&&Number.isFinite(Number(value))?Number(value):null;};
const stat=(label,value)=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>';
const pairPrice=x=>num(x)===null||num(x)<0?'Unavailable':'$'+String(x).trim();
const poolCreated=x=>{const value=num(x);return value!==null&&Number.isSafeInteger(value)&&value>=0&&value<=8640000000000000?new Date(value).toLocaleString():'Unavailable';};
const reserveAmount=(raw,symbol)=>{
 const amount=num(raw);
 if((typeof raw!=='number'&&typeof raw!=='string')||String(raw).trim()===''||amount===null||amount<0)return 'Unavailable';
 return amount.toLocaleString('en-US',{maximumSignificantDigits:8})+(symbol?' '+symbol:'');
};
function liquidityEvidence(pair){
 const section=document.createElement('section');
 section.className='research-note';
 section.append(node('h5','Liquidity and execution risk'));
 const reserves=document.createElement('div');
 reserves.className='research-stats';
 reserves.innerHTML=stat('Base balance (reported)',reserveAmount(pair.liquidity?.base,pair.baseToken?.symbol))
  +stat('Quote balance (reported)',reserveAmount(pair.liquidity?.quote,pair.quoteToken?.symbol))
  +stat('Price impact for a trade size','Quote required');
 section.append(reserves);
 const fetched=node('p','Market source: DexScreener · Fetched '+new Date().toLocaleString());
 fetched.className='research-mini';
 section.append(fetched,node('p','The reported pool balances give market context. A size-specific route quote is needed to estimate executable depth, fees and price impact.'));
 return section;
}
const pairCard=(pair,primary)=>{const dex=window.RadarIdentity.dexDisplay(pair);const tx=pair.txns?.m5||{};const name=(pair.baseToken?.symbol||'?')+' / '+(pair.quoteToken?.symbol||'?');const age=poolCreated(pair.pairCreatedAt);const tokenMetrics=window.RadarIdentity.tokenMetrics(pair,address);const marketCap=num(tokenMetrics.marketCap);const fdv=num(tokenMetrics.fdv);const tokenSide=window.RadarIdentity.sameAddress(pair.chainId,pair.baseToken?.address,address)?pair.baseToken:pair.quoteToken;const el=document.createElement('article');el.className='research-pool'+(primary?' research-primary':'');if(primary){el.dataset.chain=String(pair.chainId||'');el.dataset.pool=String(pair.pairAddress||'');el.dataset.token=address};el.innerHTML='<div class="research-pool-head"><strong>'+esc(tokenSide?.name||tokenSide?.symbol||'Token')+' · '+esc(name)+'</strong>'+(primary?'<span class="research-pill">Top liquidity pool</span>':'')+'</div><div class="research-mini">DEX: '+esc(dex.label)+' · Network: '+esc(pair.chainId||'Unknown')+'</div><div class="research-mini">Token: <code>'+esc(tokenSide?.address||'Unavailable')+'</code></div><div class="research-mini">Pool: <code>'+esc(pair.pairAddress||'Unavailable')+'</code></div><div class="research-stats">'+stat('Liquidity (reported)',fmt(pair.liquidity?.usd))+stat('Market cap (reported)',marketCap===null?'Unavailable':fmt(marketCap))+stat('Price USD',tokenMetrics.isBase?pairPrice(tokenMetrics.priceUsd):'Unavailable for quote token')+stat('5m price change',!tokenMetrics.isBase?'Unavailable for quote token':num(tokenMetrics.priceChange5mPct)===null?'Unavailable':(num(tokenMetrics.priceChange5mPct)>0?'+':'')+num(tokenMetrics.priceChange5mPct)+'%')+stat('5m volume',fmt(pair.volume?.m5))+stat('5m buy / sell transactions',tokenMetrics.isBase?(tokenMetrics.buys5m??'—')+' / '+(tokenMetrics.sells5m??'—'):'Unavailable for quote token')+stat('24h volume',fmt(pair.volume?.h24))+stat('Unique buyers / sellers','Not verified')+stat('Unique traders','Not verified')+stat('Token holders','Not verified')+stat('Holder growth','Not verified')+stat('FDV (reported)',fdv===null?'Unavailable':fmt(fdv))+stat('Pool created',age)+'</div><p class="research-warning">Liquidity and market cap are provider-reported snapshots, not independently verified reserves. Buy/sell figures count transactions, not unique wallets. Holders, wallet activity, sellability and contract safety require separate on-chain checks. No safety guarantee.</p>';if(dex.fullId){const identifier=node('details');identifier.className='research-other';identifier.append(node('summary','Full DEX identifier'),node('code',dex.fullId));el.append(identifier)}el.append(liquidityEvidence(pair));window.RadarResearchCopy?.mount(el,pair,tokenSide);if(primary&&!document.getElementById?.('savedHistoryResults'))window.RadarCachedHistory?.mount(el);return el};
renderLivePair=(pair)=>pairCard(pair,true);for(const [chain,pairs] of groups){pairs.sort((a,b)=>(num(b.liquidity?.usd)??-1)-(num(a.liquidity?.usd)??-1));const section=document.createElement('section');section.className='research-chain';const heading=document.createElement('h4');heading.textContent=chain.toUpperCase()+' · '+pairs.length+' indexed pool(s)';section.append(heading);section.append(pairCard(pairs[0],true));const preview=radarPreviewLink(chain,address,pairs[0].pairAddress);if(preview){const handoff=node('p');handoff.append(preview);section.append(handoff)}if(pairs.length>1){const details=document.createElement('details');details.className='research-other';const summary=document.createElement('summary');summary.textContent='View other '+(pairs.length-1)+' pools';details.append(summary);const note=document.createElement('p');note.className='research-mini';note.textContent='These are other indexed markets for this exact address. They may be inactive, illiquid or duplicated by data providers.';details.append(note);for(const pair of pairs.slice(1)){const row=document.createElement('button');row.type='button';row.className='research-other-row';row.textContent=(pair.baseToken?.symbol||'?')+' / '+(pair.quoteToken?.symbol||'?')+' · '+window.RadarIdentity.dexDisplay(pair).label+' · '+fmt(pair.liquidity?.usd);row.addEventListener('click',()=>{const old=section.querySelector('.research-primary');old.replaceWith(pairCard(pair,true));if(preview){const exact=radarPreviewLink(chain,address,pair.pairAddress);if(exact){preview.href=exact.href;preview.hidden=false}else preview.hidden=true}section.scrollIntoView({behavior:'smooth',block:'start'})});details.append(row)}section.append(details)}results.append(section)}startLive();
} catch {
 if (researchController !== controller) return;
 if(typeof reportUnified==='function')reportUnified({phase:'complete',address,chain:selectedChain||'',seq:unifiedId,pairs:[],market_status:rateLimited?'RETRY_LATER':'UNAVAILABLE'});
 stopLive();
 liveMessage('⚠ Live updates unavailable');
 set('searchHelp', timedOut ? 'Market research timed out. Tap Research token to retry.' :
  'Market research unavailable. Try again later. No safety conclusion can be drawn.');
 const message = timedOut ? 'The market provider did not respond in time.' :
  rateLimited ? 'The market provider is rate limiting requests. Try again later.' :
  'Indexed trading pools could not be retrieved. Try again later.';
 const note = node('div', message);
 note.className = 'research-note';
 results.replaceChildren(note);
} finally {
 clearTimeout(deadline);
 if (researchController === controller) $('searchBtn').disabled = false;
}}
$('searchBtn').addEventListener('click',()=>research({chain:$('network')?.value || undefined}));
$('address').addEventListener('keydown',e=>{if(e.key==='Enter')research({chain:$('network')?.value || undefined})});
if (typeof window.location?.search === 'string' && !savedOnlyEntry) {
 const params = new URLSearchParams(window.location.search);
 const address = params.get('address');
 const chain = params.get('chain');
 if (address && valid(address)) {
  $('address').value = address;
  if (chain && /^[a-z0-9_-]{1,32}$/.test(chain)) {
   const network=$('network');
   if(network){
    if(![...network.options].some(option=>option.value===chain)){
     const option=node('option',chain + ' (from research link)');option.value=chain;network.append(option);
    }
    network.value=chain;
   }
   research({chain});
  } else {
   research();
  }
 }
}
})();

