'use strict';
(()=>{
 const key='radar.market.v1',id=x=>document.getElementById(x);
 const hosts={solana:'solscan.io',base:'basescan.org',ethereum:'etherscan.io',bsc:'bscscan.com'};
 const valid=row=>row&&Object.hasOwn(hosts,row.chain)&&[row.token,row.pool].every(x=>typeof x==='string'&&(row.chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[0-9a-f]{40}$/i).test(x))&&Number.isFinite(Date.parse(row.at));
 const short=x=>x.slice(0,6)+'…'+x.slice(-5);
 const date=r=>new Date(r.at).toISOString().replace('T',' ').slice(0,19)+' UTC';
 const read=()=>{try{return JSON.parse(sessionStorage.getItem(key)||'[]').filter(valid).slice(0,12)}catch{return []}};
 function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
 function links(parent,row){
  parent.replaceChildren();
  for(const field of ['token','pool']){
   const addr=row[field],link=node('a',field+' '+short(addr)+' ↗');
   link.href='https://'+hosts[row.chain]+'/'+(row.chain==='solana'&&field==='pool'?'account':field==='pool'?'address':'token')+'/'+addr;
   link.rel='noreferrer';link.target='_blank';link.title=addr;
   const copy=node('button','Copy '+field);copy.className='btn btn-outline';
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(addr);copy.textContent='Copied'}catch{copy.textContent=addr}};
   parent.append(link,copy);
  }
 }
 function evidence(parent,r){
  const money=n=>Number.isFinite(n)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:7}).format(n):'Unavailable';
  parent.append(node('p',r.chain+' · '+short(r.token)+' · '+date(r)),node('p','Saved DexScreener report · Liquidity '+money(r.liquidity)+' · 5m volume '+money(r.volume)+' · Price '+money(r.price)));
  const controls=node('div','');controls.className='tools';links(controls,r);parent.append(controls);
 }
 let chainFilter='all';
 const history=()=>{
  const box=id('records');box.replaceChildren();
  const filters=id('filters');filters.replaceChildren();
  for(const [key,label] of Object.entries({all:'All networks',solana:'Solana',base:'Base',ethereum:'Ethereum',bsc:'BNB Chain'})){
   const button=node('button',label);
   button.className=chainFilter===key?'btn btn-primary':'btn btn-outline';
   button.setAttribute('aria-pressed',String(chainFilter===key));
   button.onclick=()=>{chainFilter=key;history()};filters.append(button);
  }
  for(const r of read().filter(x=>chainFilter==='all'||x.chain===chainFilter)){
   const detail=document.createElement('details');
   detail.append(node('summary',r.chain+' · '+short(r.token)+' · '+date(r)));
   evidence(detail,r);
   const reuse=node('button','Load address');reuse.className='btn btn-outline';
   reuse.onclick=()=>{const input=id('address');input.value=r.token;input.dispatchEvent(new Event('input'));input.focus()};
   detail.append(reuse);box.append(detail);
  }
  if(!box.children.length)box.textContent='No matching market observations in this tab.';
 };
 if(id('recent')){
  id('recent').onclick=()=>{id('archive').hidden=!id('archive').hidden;history()};
  id('clearHistory').onclick=()=>{try{sessionStorage.removeItem(key)}catch{}history()};
  id('retry').onclick=()=>id('scan').requestSubmit();
 }
 window.saveReport=d=>{
  const r={chain:d.identity.chain,token:d.identity.token,pool:d.identity.pool,buys:d.market.buys_5m,sells:d.market.sells_5m,at:d.observed_at_utc,liquidity:d.market.liquidity_usd,volume:d.market.volume_5m_usd,price:d.market.price_usd};
  if(!valid(r))return;
  links(id('addresses'),r);
  try{sessionStorage.setItem(key,JSON.stringify([r,...read().filter(x=>x.chain!==r.chain||x.token!==r.token||x.pool!==r.pool||x.at!==r.at)].slice(0,12)))}catch{return}
  history();
 };
 function refresh(){
  if(!id('context'))return;
  const r=read()[0],box=id('dossier');
  for(const label of document.querySelectorAll('.report-note'))label.remove();
  if(!r){id('context').replaceChildren(node('p','No saved observation in this tab.'));box.replaceChildren();return}
  id('context').replaceChildren();evidence(id('context'),r);
  const count=n=>Number.isSafeInteger(n)&&n>=0?String(n):'Unavailable';
  const usd=n=>Number.isFinite(n)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n):'Unavailable';
  const notes={
   'liquidity-intel':'Reported liquidity '+usd(r.liquidity)+' · Pool '+short(r.pool)+'. On-chain deposits and withdrawals unverified.',
   buyers:'Reported 5m transactions · Buys '+count(r.buys)+' / sells '+count(r.sells)+'. Unique traders unavailable.',
   'wallet-dna':'Wallet links and common ownership unverified.',
   'holder-intel':'Finalized owner balances and growth unavailable in this market report.',
   'risk-intel':'No contract or sellability clearance.',
   pvi:'Unissued. A market report does not satisfy qualification.',
   monitor:'No monitoring or notification was activated.'
  };
  for(const [key,description] of Object.entries(notes)){
   const note=node('p',short(r.token)+' · '+date(r)+' · '+description);
   note.className='report-note';id(key)?.append(note);
  }
  box.replaceChildren(node('p','Market evidence only · '+short(r.token)+' · '+date(r)+'. Holder, wallet and security proofs unavailable here. PVI unissued.'));
 }
 refresh();window.addEventListener('pageshow',refresh);
})();
