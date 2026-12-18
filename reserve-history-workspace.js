(function(root){
'use strict';
const address=typeof module==='object'&&module.exports?require('./holder-distribution.js').ownerAddress:root.RadarHolderDistribution.ownerAddress;
const instant=typeof module==='object'&&module.exports?require('./saved-evidence-workbench.js').marketInstant:root.RadarSavedWorkbench.marketInstant;
function raw(v){if(typeof v!=='string'||!/^\d{1,20}$/.test(v)||BigInt(v)>0xffffffffffffffffn)throw Error('Invalid reserve amount');return BigInt(v);}
function units(v,decimals){if(!Number.isInteger(decimals)||decimals<0||decimals>255)throw Error('Invalid decimals');let n=BigInt(v),sign=n<0n?'-':'';if(n<0n)n=-n;const s=String(n).padStart(decimals+1,'0');return sign+(decimals?s.slice(0,-decimals)+'.'+s.slice(-decimals):s);}
function decimalPercent(n){const fraction=String(n%100n).padStart(2,'0').replace(/0+$/,'');return String(n/100n)+(fraction?'.'+fraction:'');}
function percent(delta,baseline){const d=BigInt(delta),b=raw(baseline);if(b===0n)return 'Unavailable: zero baseline';if(d===0n)return '0%';const magnitude=d<0n?-d:d;return (d<0n?'-':'+')+(magnitude*10000n<b?'<0.01%':decimalPercent((magnitude*10000n+b/2n)/b)+'% (rounded)');}
function model(history,now=Date.now()){
 const unavailable=reason=>({status:'UNAVAILABLE',reason,rows:[]});const scope=history?.reserve_scope;
 if(scope?.chain!=='solana'||!address(scope.token_address)||!address(scope.pool_address))return unavailable('Exact Solana token/pool context unavailable.');
 if(!Array.isArray(history.reserves)||history.reserves.length>24||!Number.isFinite(now))return unavailable('Bounded saved reserve history unavailable.');
 const rows=[],seen=new Map();let omitted=0,amountsWithheld=0;
 try{for(const r of history.reserves){
  if(r.verification!=='VERIFIED'){omitted++;if(r.reason==='RESERVE_AMOUNT_UNAVAILABLE')amountsWithheld++;continue;}
  const block=instant(r.block_time_utc),recorded=instant(r.observed_at_utc),limit=BigInt(Math.floor(now))*1000n;
  if(r.protocol!=='raydium-cpmm'||!Number.isSafeInteger(r.slot)||r.slot<1||block===null||recorded===null||block>recorded||recorded>limit||block>limit)throw Error('Invalid or future reserve clocks/slot.');
  const source=new URL(r.source);if(source.protocol!=='https:'||source.username||source.password||source.origin!==r.source)throw Error('Invalid reserve source.');
  if(!Array.isArray(r.vaults)||r.vaults.length!==2||new Set(r.vaults.map(v=>v.mint)).size!==2||!r.vaults.some(v=>v.mint===scope.token_address))throw Error('Invalid reserve mint identity.');
  const vaults=r.vaults.map(v=>{
   if(!address(v.mint)||!Number.isInteger(v.decimals)||v.decimals<0||v.decimals>255||
      (v.address!==null&&!address(v.address)))throw Error('Invalid vault identity.');
   const reserve=raw(v.reserve_raw);
   if(v.balance_raw!=null&&reserve>raw(v.balance_raw))throw Error('Reserve exceeds recorded vault balance.');
   return {...v};
  }).sort((a,b)=>a.mint<b.mint?-1:1);
  if(vaults[0].address!==null&&vaults[0].address===vaults[1].address)throw Error('Duplicate reserve vault.');
  if(r.configuration!==null&&!address(r.configuration))throw Error('Invalid pool configuration.');
  const key=r.source+'|'+r.slot,fingerprint=JSON.stringify([r.configuration,vaults,r.block_time_utc]);
  if(seen.has(key)&&seen.get(key)!==fingerprint)throw Error('Conflicting saved reserve records for one source/slot.');seen.set(key,fingerprint);
  rows.push({...r,vaults,block,recorded});
 }}catch(e){return {status:'HELD',reason:e.message,rows:[]};}
 rows.sort((a,b)=>a.slot-b.slot||(a.block<b.block?-1:a.block>b.block?1:0));
 return {status:rows.length?'SAVED':'UNAVAILABLE',reason:rows.length?'Historical producer assertions only.':'No verified reserve snapshots supplied.',scope,rows,omitted,amountsWithheld};
}
function compare(data,start,end){
 const held=reason=>({status:'HELD',reason});if(data.status!=='SAVED')return held(data.reason);
 const a=data.rows[start],b=data.rows[end];if(!a||!b)return held('Choose two saved snapshots.');
 if(b.slot<=a.slot||b.block<=a.block||b.recorded<a.recorded)return held('Comparison requires increasing slots/block times and nondecreasing recording time.');
 if(a.source!==b.source)return held('Different source origins; comparison held.');
 if(a.configuration===null||b.configuration===null||a.vaults.some(v=>v.address===null)||b.vaults.some(v=>v.address===null))return {status:'UNAVAILABLE',reason:'Legacy record lacks vault/configuration identity; amounts remain inspectable.'};
 if(a.configuration!==b.configuration||a.vaults.some((v,i)=>v.address!==b.vaults[i].address||v.mint!==b.vaults[i].mint||v.decimals!==b.vaults[i].decimals))return held('Vault, mint, decimals or configuration changed; comparison held.');
 return {status:'SAVED_COMPARISON',elapsed_seconds:String((b.block-a.block)/1000000n),changes:a.vaults.map((v,i)=>{const end=b.vaults[i],delta=raw(end.reserve_raw)-raw(v.reserve_raw);return {mint:v.mint,address:v.address,decimals:v.decimals,baseline_raw:v.reserve_raw,comparison_raw:end.reserve_raw,delta_raw:String(delta),delta_units:units(delta,v.decimals),percentage:percent(delta,v.reserve_raw)};})};
}
function chartValues(data,mint,index){
 const anchor=data.rows[index],target=anchor?.vaults.find(v=>v.mint===mint);if(!target)return data.rows.map(()=>null);
 return data.rows.map((r,i)=>{const v=r.vaults.find(v=>v.mint===mint);return v&&(i===index||(anchor.configuration!==null&&target.address!==null&&r.source===anchor.source&&r.configuration===anchor.configuration&&v.address===target.address&&v.decimals===target.decimals))?v:null;});
}
function mount(container,history){
 const doc=container.ownerDocument,el=(tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
 const host=el('section');host.className='reserve-history-workspace';host.setAttribute('data-research-views','liquidity');host.setAttribute('aria-label','Saved pool reserve workspace');
 host.append(el('h5','Pool reserve history · fee-adjusted saved amounts'),el('p','Exact Raydium CPMM pool snapshots. Reserve changes are net differences, not classified withdrawals, deposits, swaps or liquidity drains. Executable depth, quotes and price impact remain unavailable. No refresh or trade action.'));
 const data=model(history);container.append(host);
 if(data.scope?.synthetic_example)host.append(el('strong','SYNTHETIC CONTRACT EXAMPLE — NOT GENUINE CHAIN ACCEPTANCE'));
 if(data.amountsWithheld)host.append(el('p',data.amountsWithheld+' saved reserve record(s) withheld because the vault amounts could not be reconciled.'));
 if(data.status!=='SAVED'){host.append(el('p',data.status+' · '+data.reason));return;}
 host.append(el('p','Solana · Mint '+data.scope.token_address+' · Pool '+data.scope.pool_address+' · '+data.omitted+' unavailable/error records omitted from chart.'));
 const controls=el('div');controls.className='reserve-selectors';const selects=[];
 for(const name of ['Reserve baseline','Reserve comparison','Reserve chart mint']){const label=el('label',name),select=el('select');select.setAttribute('aria-label',name);label.append(select);controls.append(label);selects.push(select);}host.append(controls);const [baseline,end,mint]=selects;
 for(const select of [baseline,end])data.rows.forEach((r,i)=>{const o=el('option','Slot '+r.slot+' · '+r.block_time_utc);o.value=String(i);select.append(o);});end.value=String(data.rows.length-1);
 data.rows[0].vaults.forEach(v=>{const o=el('option',v.mint);o.value=v.mint;mint.append(o);});mint.value=data.scope.token_address;
 const provenance=el('p'),status=el('p'),chart=el('div'),detail=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');detail.setAttribute('role','status');detail.className='reserve-record-detail';chart.className='reserve-history-chart';host.append(provenance,status,el('p','Chart includes only the selected source, vault, configuration and decimals. Gaps are unavailable; missing amounts are never zero.'),chart,detail);
 const scroll=el('div');scroll.className='evidence-table-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Scrollable reserve comparison');const table=el('table');table.className='saved-evidence-table';const cap=el('caption','Exact fee-adjusted reserve comparison · each mint separately'),head=el('thead'),line=el('tr');for(const t of ['Mint / vault','Baseline raw','Comparison raw','Net raw change','Net token-unit change','Percent change']){const th=el('th',t);th.scope='col';line.append(th);}head.append(line);const body=el('tbody');table.append(cap,head,body);scroll.append(table);host.append(scroll);
 let selected=0;
 function inspect(){
  const record=data.rows[selected],vault=record.vaults.find(v=>v.mint===mint.value);
  const reserve=vault?vault.reserve_raw+' raw / '+units(vault.reserve_raw,vault.decimals):'Unavailable';
  const balance=vault?.balance_raw;
  const accounting=balance==null?'Gross vault balance unavailable.':
   'Gross vault balance '+balance+' raw · Excluded from reserve '+String(raw(balance)-raw(vault.reserve_raw))+' raw';
  detail.textContent='Slot '+record.slot+' · Block '+record.block_time_utc+' · Recorded '+record.observed_at_utc+
   ' · '+record.source+' · Configuration '+(record.configuration||'Unavailable')+' · Vault '+(vault?.address||'Unavailable')+
   ' · Mint '+mint.value+' · Reserve '+reserve+' · '+accounting;
 }
 function draw(){
  const a=data.rows[Number(baseline.value)],b=data.rows[Number(end.value)];provenance.textContent='Baseline slot '+a.slot+' · '+a.source+' · Block '+a.block_time_utc+' · Recorded '+a.observed_at_utc+' | Comparison slot '+b.slot+' · '+b.source+' · Block '+b.block_time_utc+' · Recorded '+b.observed_at_utc;
  const result=compare(data,Number(baseline.value),Number(end.value));status.textContent=result.status+' · '+(result.reason||'Net saved reserve changes over '+result.elapsed_seconds+' whole seconds; no event classification.');body.replaceChildren();
  for(const row of result.changes||[]){const tr=el('tr');for(const text of [row.mint+' / '+row.address,row.baseline_raw,row.comparison_raw,row.delta_raw,row.delta_units,row.percentage])tr.append(el('td',text));body.append(tr);}
  chart.replaceChildren();chart.append(el('h6','Selected mint reserve · relative to largest comparable saved amount (not depth)'));const values=chartValues(data,mint.value,Number(end.value));const max=values.reduce((n,v)=>v&&raw(v.reserve_raw)>n?raw(v.reserve_raw):n,0n);
  data.rows.forEach((r,i)=>{const v=values[i],p=el('p'),button=el('button','Inspect reserve slot '+r.slot);button.type='button';button.addEventListener('click',()=>{selected=i;inspect();});p.append(button,el('span',v?' '+units(v.reserve_raw,v.decimals)+' tokens · '+v.reserve_raw+' raw':' Unavailable'));if(v){const meter=el('meter');meter.min=0;meter.max=100;meter.value=max===0n?0:Number(raw(v.reserve_raw)*1000000n/max)/10000;meter.setAttribute('aria-label','Slot '+r.slot+' reserve relative to largest saved amount');meter.setAttribute('aria-valuetext',v.reserve_raw+' raw reserve units');p.append(meter);}chart.append(p);});inspect();
 }
 for(const select of selects)select.addEventListener('change',()=>{selected=Number(end.value);draw();});draw();
}
const api={units,percent,model,compare,chartValues,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarReserveHistory=api;
})(typeof window==='object'?window:globalThis);
