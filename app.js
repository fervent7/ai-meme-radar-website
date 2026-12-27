(()=>{'use strict';const $=id=>document.getElementById(id);const base=String(window.RADAR_API_BASE||'').trim().replace(/\/+$/,'');const configured=/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base);const set=(id,v)=>{const e=$(id);if(e)e.textContent=v};const money=n=>Number.isFinite(Number(n))?'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:0}):'—';const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=String(text);return e};const nav=$('nav');$('menu').addEventListener('click',()=>{const open=nav.classList.toggle('open');$('menu').setAttribute('aria-expanded',String(open))});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>nav.classList.remove('open')));set('year',new Date().getFullYear());async function load(){if(!configured){set('healthBadge','SET API URL');set('connection','Not connected');return}set('connection','Connecting…');set('healthBadge','CONNECTING');try{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),14000);let response;try{response=await fetch(base+'/api/status',{signal:controller.signal,cache:'no-store'})}finally{clearTimeout(timer)}if(!response.ok)throw Error('Backend HTTP '+response.status);const data=await response.json();set('connection','Connected');set('healthBadge','BACKEND ONLINE');set('statusText','Monitoring');set('scansText',data.scans??'—');set('alertsText',data.successes??'—');set('fresh',data.telegram?.discovered_count??data.discovery?.unique_addresses??'—');set('candidates',data.telegram?.candidate_count??'—');set('eligible',data.telegram?.pipeline?.final_eligible_count??'—');set('updated','Updated '+new Date().toLocaleTimeString());set('radarNotice','Live data from the configured Radar backend. Eligibility and safety are determined independently by its verification gates.');const tbody=$('tokenRows');tbody.replaceChildren();const tokens=Array.isArray(data.tokens)?data.tokens.slice(0,12):[];if(!tokens.length){const tr=node('tr','');const td=node('td','No recent token snapshots available.');td.colSpan=6;td.className='empty';tr.append(td);tbody.append(tr)}for(const t of tokens){const tr=document.createElement('tr');const identity=node('td',t.symbol||'Unknown');identity.append(node('small',t.name&&t.name!==t.symbol?' · '+t.name:''));tr.append(identity,node('td',t.chain||'—'),node('td',money(t.liquidity_usd)),node('td',money(t.volume_5m_usd)),node('td',t.safety_status||'UNKNOWN'));const td=document.createElement('td');const link=node('a','View ↗');link.className='tablelink';link.href='#research';link.addEventListener('click',()=>{$('address').value=t.address||''});td.append(link);tr.append(td);tbody.append(tr)}}catch(e){set('connection','Unavailable');set('healthBadge','BACKEND OFFLINE');set('statusText','Unavailable');set('radarNotice','Could not load live Radar data. Check the backend URL, service availability and cross-origin access (CORS). '+(e.name==='AbortError'?'Request timed out.':'Request failed.'))}}$('refresh').addEventListener('click',load);const results=$('researchResults');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n===null||n===undefined||n===''||!Number.isFinite(Number(n))?'Unavailable':'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const short=s=>String(s||'—').length>22?String(s).slice(0,10)+'…'+String(s).slice(-8):String(s||'—');
const evm=s=>/^0x[a-fA-F0-9]{40}$/.test(s);
const sol=s=>/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const valid=s=>evm(s)||sol(s);
const exact=(chain,a,b)=>typeof a==='string'&&typeof b==='string'&&(chain==='solana'?sol(a)&&sol(b)&&a===b:evm(a)&&evm(b)&&a.toLowerCase()===b.toLowerCase());
const matchesToken=(pair,address)=>{const chain=String(pair?.chainId||'').toLowerCase();return !!chain&&exact(chain,pair.pairAddress,pair.pairAddress)&&[pair.baseToken?.address,pair.quoteToken?.address].some(v=>exact(chain,v,address))};
let researchController;
let researchGeneration=0;
const LIVE_INTERVAL_MS=30000;
let liveTimer=null;
let liveBusy=false;
function stopLive(){if(liveTimer){clearInterval(liveTimer);liveTimer=null}}
const liveStatus=()=>document.getElementById('liveResearchStatus');
function liveMessage(message){const el=liveStatus();if(el)el.textContent=message}
async function refreshLive(){
 if(liveBusy||document.hidden)return;
 const cards=[...results.querySelectorAll('.research-primary[data-pool][data-chain]')];
 if(!cards.length){stopLive();return}
 liveBusy=true;
 const generation=researchGeneration;
 try{
  let successful=0;
  for(const card of cards){
   const chain=card.dataset.chain,pool=card.dataset.pool;
   const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
   try{
    const url='https://api.dexscreener.com/latest/dex/pairs/'+encodeURIComponent(chain)+'/'+encodeURIComponent(pool);
    const res=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=await res.json();
    const pair=(Array.isArray(data.pairs)?data.pairs:[]).find(p=>String(p.chainId).toLowerCase()===chain&&exact(chain,p.pairAddress,pool)&&matchesToken(p,card.dataset.token));
    if(!pair)throw Error('Exact pool not returned');
    if(generation!==researchGeneration||!card.isConnected)return;
    const replacement=renderLivePair(pair);
    card.replaceWith(replacement);successful++;
   }catch(e){card.dataset.stale='true'}finally{clearTimeout(timer)}
  }
  if(generation!==researchGeneration)return;
  liveMessage(successful===cards.length?'● Live market snapshots · updated '+new Date().toLocaleTimeString()+' · refresh every 30s':
   '⚠ Some prices are stale · '+successful+'/'+cards.length+' pools updated · retrying in 30s');
 }finally{liveBusy=false}
}
let renderLivePair=()=>{throw Error('Research card renderer not ready')};
function startLive(){stopLive();liveMessage('● Live updates enabled · refresh every 30s');liveTimer=setInterval(refreshLive,LIVE_INTERVAL_MS)}

async function research(){const address=$('address').value.trim();if(!valid(address)){set('searchHelp','Paste a valid 0x EVM address (42 characters) or Solana-style base58 mint (32–44 characters).');return}
stopLive();researchGeneration++;if(researchController)researchController.abort();researchController=new AbortController();const signal=researchController.signal;
set('searchHelp','Searching indexed trading pairs across networks…');results.replaceChildren();liveMessage('Searching…');$('searchBtn').disabled=true;
try{const response=await fetch('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(address),{signal,cache:'no-store'});if(!response.ok)throw Error('Market provider returned HTTP '+response.status);const data=await response.json();
if(signal.aborted)return;
const matches=(Array.isArray(data.pairs)?data.pairs:[]).filter(x=>matchesToken(x,address));
if(!matches.length){liveMessage('No indexed market to refresh.');set('searchHelp','No exact-address indexed trading pool found. This does NOT prove the contract does not exist or that liquidity is zero.');results.innerHTML='<div class="research-note">No indexed pool matched this exact address. Contract existence, holder count and sellability remain unverified.</div>';return}
const groups=new Map();const seen=new Set();for(const pair of matches){const chain=String(pair.chainId).toLowerCase();const key=chain+':'+(chain==='solana'?pair.pairAddress:pair.pairAddress.toLowerCase());if(seen.has(key))continue;seen.add(key);if(!groups.has(chain))groups.set(chain,[]);groups.get(chain).push(pair)}
set('searchHelp',groups.size===1?'Network and primary pool automatically detected.':'Address found on '+groups.size+' networks. One automatically selected pool per network; these are separate token identities.');
const num=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
const stat=(label,value)=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>';
const pairPrice=x=>num(x)===null?'Unavailable':'$'+String(x);
const pairCard=(pair,primary)=>{const tx=pair.txns?.m5||{};const name=(pair.baseToken?.symbol||'?')+' / '+(pair.quoteToken?.symbol||'?');const created=num(pair.pairCreatedAt);const age=created!==null?new Date(created).toLocaleString():'Unavailable';const marketCap=num(pair.marketCap);const fdv=num(pair.fdv);const chain=String(pair.chainId).toLowerCase();const isBase=exact(chain,pair.baseToken?.address,address);const tokenSide=isBase?pair.baseToken:pair.quoteToken;const el=document.createElement('article');el.className='research-pool'+(primary?' research-primary':'');if(primary){el.dataset.chain=chain;el.dataset.pool=pair.pairAddress;el.dataset.token=address};el.innerHTML='<div class="research-pool-head"><strong>'+esc(tokenSide?.name||tokenSide?.symbol||'Token')+' · '+esc(name)+'</strong>'+(primary?'<span class="research-pill">Automatically selected pool</span>':'')+'</div><div class="research-mini">DEX: '+esc(pair.dexId||'Unknown')+' · Network: '+esc(pair.chainId||'Unknown')+'</div><div class="research-mini">Token: <code>'+esc(tokenSide?.address||'Unavailable')+'</code></div><div class="research-mini">Pool: <code>'+esc(pair.pairAddress||'Unavailable')+'</code></div><div class="research-mini">DexScreener · retrieved '+esc(new Date().toISOString())+'</div><div class="research-stats">'+stat('Liquidity (reported)',fmt(pair.liquidity?.usd))+stat('Market cap (reported)',!isBase||marketCap===null?'Unavailable':fmt(marketCap))+stat('Price USD',isBase?pairPrice(pair.priceUsd):'Unavailable')+stat('5m price change',!isBase||num(pair.priceChange?.m5)===null?'Unavailable':(num(pair.priceChange.m5)>0?'+':'')+num(pair.priceChange.m5)+'%')+stat('5m volume',fmt(pair.volume?.m5))+stat('5m buy / sell transactions',isBase?(tx.buys??'—')+' / '+(tx.sells??'—'):'Unavailable')+stat('24h volume',fmt(pair.volume?.h24))+stat('Unique buyers / sellers','Not verified')+stat('Unique traders','Not verified')+stat('Token holders','Not verified')+stat('Holder growth','Not verified')+stat('FDV (reported)',!isBase||fdv===null?'Unavailable':fmt(fdv))+stat('Pool created',age)+'</div><p class="research-warning">Liquidity and market cap are provider-reported snapshots, not independently verified reserves. Buy/sell figures count transactions, not unique wallets. Holders, wallet activity, sellability and contract safety require separate on-chain checks. No safety guarantee.</p>';return el};
renderLivePair=(pair)=>pairCard(pair,true);
for(const [chain,pairs] of groups){
 pairs.sort((a,b)=>(num(b.liquidity?.usd)??-1)-(num(a.liquidity?.usd)??-1)||String(a.pairAddress).localeCompare(String(b.pairAddress)));
 const section=document.createElement('section');
 section.className='research-chain';
 const heading=document.createElement('h4');
 heading.textContent=chain.toUpperCase();
 section.append(heading,pairCard(pairs[0],true));
 results.append(section);
}
startLive();
}catch(e){if(e.name==='AbortError')return;stopLive();liveMessage('⚠ Live updates unavailable');set('searchHelp','Market research unavailable. Try again later. No safety conclusion can be drawn.');results.innerHTML='<div class="research-note">Could not retrieve indexed pools: '+esc(e.message)+'</div>'}finally{if(!signal.aborted)$('searchBtn').disabled=false}}
$('searchBtn').addEventListener('click',research);$('address').addEventListener('keydown',e=>{if(e.key==='Enter')research()});load()})();