(function(root){
 'use strict';
 const doc=root.document,button=doc?.getElementById('scanToken'),host=doc?.getElementById('freshScanResults'),status=doc?.getElementById('freshScanStatus');
 if(!button||!host||!status)return;
 const M=root.RadarUnifiedSearch;let pending=false,retryAt=0;
 const el=(tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
 const display=x=>x===null?'Unavailable':x.toLocaleString('en-US',{maximumFractionDigits:2});
 button.addEventListener('click',async()=>{
  if(pending)return;
  const address=doc.getElementById('address').value.trim();
  if(!M.CHAINS.some(c=>M.valid(c,address))){status.textContent='Enter a valid token contract address.';return;}
  const select=doc.getElementById('freshScanChain'),label=doc.getElementById('freshScanNetwork');
  let chain='solana';
  if(address.startsWith('0x')){
   label.hidden=false;chain=select.value;
   if(!chain){status.textContent='Choose the blockchain for this address, then select Scan Token. No provider request has been made.';select.focus();return;}
  }else label.hidden=true;
  if(Date.now()<retryAt){status.textContent='Scan cooldown active. Retry in '+Math.ceil((retryAt-Date.now())/1000)+' seconds.';return;}
  if(!root.RADAR_CACHED_HISTORY_ENABLED){status.textContent='Fresh research requires the authenticated TEST gateway.';return;}
  root.RadarMintLookup?.(address,chain);
  pending=true;button.disabled=true;host.replaceChildren();host.setAttribute('aria-busy','true');status.textContent='Scanning through the research engine… market and holder lookups are bounded. This may take up to 50 seconds.';
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),55000);
  try{
   const response=await fetch('/api/radar/token-scan',{method:'POST',credentials:'same-origin',cache:'no-store',signal:control.signal,
    headers:{'Content-Type':'application/json','X-Radar-Scan':'1'},body:JSON.stringify({chain,address})});
   const data=await response.json();
   if(!M.same(chain,address,doc.getElementById('address').value.trim())||(chain!=='solana'&&select.value!==chain)){
    status.textContent='The address or network changed while scanning. The earlier result is withheld; select Scan Token for the current address.';return;
   }
   if(response.status===429){const n=Number(response.headers.get('Retry-After'));retryAt=Date.now()+(Number.isSafeInteger(n)&&n>0?n:60)*1000;status.textContent='The scan is rate limited. Cooldown is active; no automatic retry will run.';return;}
   if(!response.ok||data.status!=='OBSERVED'){
    const messages={
     SCAN_MARKET_NOT_FOUND:'The market provider returned no indexed pool for this token on the selected network. No fresh observation was available.',
     BACKEND_SCAN_DISABLED:'The TEST engine is configured to withhold fresh scans.',
     BACKEND_ROUTE_UNAVAILABLE:'The bounded scan endpoint is not deployed on the TEST research engine yet. Saved History remains available.',
     BACKEND_AUTH_REQUIRED:'The gateway could not authenticate to the research engine.',BACKEND_TIMEOUT:'The engine scan timed out. No fresh observation is established.',
     SCAN_EVIDENCE_STALE:'The returned scan evidence is stale. No fresh result is shown.'};
    status.textContent=messages[data.status]||'Fresh scan unavailable. No old history has been presented as a fresh scan.';return;
   }
   if(data.identity?.chain!==chain||!M.same(chain,data.identity.token,address)||!M.valid(chain,data.identity.pool))throw Error('IDENTITY');
   const heading=el('h3',(data.token.symbol||'Token')+' · Engine research');host.append(heading);
   const stamp=el('p','Market retrieved: ');const time=el('time',root.RadarTerminalEvidence?.formatTime(data.observed_at_utc)||data.observed_at_utc);time.dateTime=data.observed_at_utc;time.title=data.observed_at_utc;stamp.append(time);host.append(stamp);
   const grid=el('div');grid.className='fresh-research-grid';
   const values=[['Liquidity (reported USD)',display(data.market.liquidity_usd)],['5m volume (reported USD)',display(data.market.volume_5m_usd)],
    ['Buy / sell transactions (5m)',display(data.market.buys_5m)+' / '+display(data.market.sells_5m)],
    ['Provider-verified holder wallets',display(data.holders.count)+' · '+data.holders.status+' · '+data.holders.freshness],
    ['Holder growth',data.holders.growth_pct===null?'Unavailable':display(data.holders.growth_pct)+'%'],
    ['Unique buyers','Unavailable — verified swap-owner evidence required'],['Buyer growth','Unverified'],
    ['Wallet DNA','Unavailable — inspect separately timestamped on-chain evidence'],['Liquidity events','Unavailable — reserve changes alone are not withdrawals'],
    ['Token security','Unverified — no contract clearance'],['Research alert preview','Insufficient evidence · dispatch disabled'],['PVI','Not issued']];
   const comparison=data.holders.comparison;
   if(comparison&&data.holders.growth_pct!==null)values.splice(5,0,
    ['Holder change',display(comparison.first_count)+' → '+display(comparison.latest_count)+' ('+(comparison.net_change>0?'+':'')+display(comparison.net_change)+')'],
    ['Observation interval',root.RadarTerminalEvidence?.formatDuration(comparison.elapsed_seconds)||display(comparison.elapsed_seconds)+' s'],
    ['Distinct holder lookups',display(comparison.verified_observations)]);
   for(const [name,value]of values){const card=el('section');card.className='fresh-metric';card.append(el('h4',name),el('p',value));grid.append(card);}host.append(grid);
   const evidence=el('details');evidence.append(el('summary','Sources, original timestamps and limitations'),el('p','Market: '+data.source+' · '+data.observed_at_utc),
    el('p','Holder source: '+(data.holders.source||'Unavailable')+' · '+(data.holders.observed_at_utc||'Unavailable')),
    el('p','Engine holder lookup: '+(data.holders.lookup_mode||'UNREPORTED')+' · Gateway response: '+(data.gateway_response_mode||'UNREPORTED')+'. Cached or shared responses do not establish another holder observation.'),
    el('p','Holder counts refer to distinct positive-balance token-account owners, not unique people or a finalized supply reconciliation.'),
    el('p','History persistence: '+data.persistence+' · Backend revision: '+(data.backend_revision||'Unavailable')),
    el('p','Market figures are provider-reported snapshots, not independently verified reserves. Transaction counts are not unique buyers. Qualified organic-volume alerts require eleven complete verified windows; this scan cannot satisfy missing evidence. No external notification or transaction is authorized.'));if(comparison)evidence.append(el('p','Comparison: '+comparison.first_observed_at_utc+' → '+comparison.latest_observed_at_utc+' · Original lookup clocks.'));
   host.append(evidence);
   const history=el('article');history.className='research-pool selected-evidence-context v4-auto-pool-context';history.dataset.chain=chain;history.dataset.token=address;history.dataset.pool=data.identity.pool;
   history.append(el('h3','Saved evidence for the scanned pool'),el('p','Original evidence times remain authoritative. Saved wallet/transaction records do not become live merely because a market scan succeeded.'));
   host.append(history);root.RadarCachedHistory?.mount(history,{auto:true});
   status.textContent=(data.gateway_response_mode==='CACHED'?'Cached gateway response received; original evidence times retained. ':data.gateway_response_mode==='COALESCED'?'Shared in-flight engine response received. ':'Engine market observation received. ')+'Verification gaps remain explicitly unavailable. Saved History is a separate action; external alerts are disabled.';
  }catch{status.textContent='Fresh scan unavailable or its identity could not be validated. Saved History remains available.';}
  finally{clearTimeout(timer);pending=false;button.disabled=false;host.setAttribute('aria-busy','false');}
 });
})(window);

