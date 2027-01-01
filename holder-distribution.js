(function(root){
'use strict';
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function ownerAddress(value){
 if(typeof value!=='string'||value.length<32||value.length>44)return false;
 let n=0n;for(const c of value){const i=ALPHABET.indexOf(c);if(i<0)return false;n=n*58n+BigInt(i);}
 const leading=value.match(/^1*/)[0].length;return leading+(n===0n?0:Math.ceil(n.toString(16).length/2))===32;
}
function raw(value){if(typeof value!=='string'||!/^\d{1,20}$/.test(value)||BigInt(value)>0xffffffffffffffffn)throw Error('INVALID_DISTRIBUTION_AMOUNT');return BigInt(value);}
function validateSnapshot(snapshot,supplyRaw,count,topRaw){
 if(snapshot==null)return {status:'UNAVAILABLE',reason:'Legacy record or owner set exceeds the bounded distribution contract.'};
 if(![1,2].includes(snapshot.schema_version)||snapshot.encoding!=='u64-decimal-strings-v1'||!Array.isArray(snapshot.balances)||snapshot.balances.length<1||snapshot.balances.length>(snapshot.schema_version===2?2000:256)||snapshot.balances.length!==count)throw Error('INVALID_DISTRIBUTION_SCOPE');
 const supply=raw(supplyRaw),top=raw(topRaw),seen=new Set();let sum=0n;
 const owners=snapshot.balances.map(row=>{if(!ownerAddress(row?.owner)||seen.has(row.owner))throw Error('INVALID_DISTRIBUTION_OWNER');seen.add(row.owner);const amount=raw(row.balance_raw);if(amount<=0n)throw Error('INVALID_DISTRIBUTION_BALANCE');sum+=amount;return {owner:row.owner,balance_raw:row.balance_raw};}).sort((a,b)=>{const x=raw(a.balance_raw),y=raw(b.balance_raw);return x>y?-1:x<y?1:a.owner<b.owner?-1:a.owner>b.owner?1:0;});
 if(supply<=0n||sum!==supply||owners.slice(0,10).reduce((n,x)=>n+raw(x.balance_raw),0n)!==top)throw Error('DISTRIBUTION_RECONCILIATION_FAILED');
 return {status:'SAVED_RECONCILED',total_supply_raw:supplyRaw,top_10_balance_raw:topRaw,owners};
}
function percent(value,supply){const n=raw(value),d=raw(supply);if(d<=0n||n>d)throw Error('INVALID_SHARE');if(n===0n)return '0%';if(n*10000n<d)return '<0.01%';return (Number((n*10000n+d/2n)/d)/100)+'% (rounded)';}
function classifyDistribution(data,proof,slot){
 if(proof==null)return data;
 const invalid=()=>{throw Error('INVALID_HOLDER_CLASSIFICATION');};
 if(data.status!=='SAVED_RECONCILED'||proof.version!==1||proof.slot!==slot||
    !Array.isArray(proof.owners)||proof.owners.length!==data.owners.length)invalid();
 const indexed=new Map(proof.owners.map(r=>[r.owner,r]));
 const seen=new Set(),totals=new Map();
 let ordinary=0,top=0n,unresolved=false;
 const owners=data.owners.map(row=>{
  const r=indexed.get(row.owner);
  if(!r||!['unknown','ordinary','liquidity_pool','burn','locked','exchange','program'].includes(r.kind)
    ||!Array.isArray(r.accounts)||!r.accounts.length||!Array.isArray(r.tags)
    ||r.tags.some(t=>!['developer','whale'].includes(t))||new Set(r.tags).size!==r.tags.length)invalid();
  if((r.kind!=='unknown'||r.tags.length)&&(!Array.isArray(r.references)||!r.references.length||
      r.references.some(x=>typeof x!=='string'||!x.trim()||x.length>200)))invalid();
  let sum=0n;
  const accounts=r.accounts.map(a=>{
   if(!ownerAddress(a.account)||seen.has(a.account)||seen.size>=2000||raw(a.balance_raw)<=0n)invalid();
   seen.add(a.account);sum+=raw(a.balance_raw);
   return {account:a.account,balance_raw:a.balance_raw};
  });
  if(sum!==raw(row.balance_raw))invalid();
  if(r.kind==='unknown')unresolved=true;
  if(r.kind==='ordinary'&&++ordinary<=10)top+=sum;
  for(const key of [r.kind,...r.tags])totals.set(key,(totals.get(key)||0n)+sum);
  return {...row,accounts,kind:r.kind,tags:r.tags,references:r.kind==='unknown'&&!r.tags.length?[]:r.references};
 });
 const groups=(proof.groups||[]).map(g=>{
  if(!Array.isArray(g.members)||g.members.length<2||new Set(g.members).size!==g.members.length||
     typeof g.reference!=='string'||!g.reference.trim()||g.reference.length>200)invalid();
  const members=owners.filter(r=>g.members.includes(r.owner));
  if(members.length!==g.members.length)invalid();
  return {reference:g.reference,members:g.members,balance_raw:String(members.reduce((n,r)=>n+raw(r.balance_raw),0n))};
 });
 return {...data,owners,groups,ordinary_count:unresolved?null:ordinary,
  ordinary_top_raw:unresolved?null:String(top),totals:Object.fromEntries([...totals].map(([k,v])=>[k,String(v)]))};
}
function finalizedSummary(holders){
 const rows=holders.filter(r=>r.verification==='VERIFIED').sort((a,b)=>b.slot-a.slot);
 const latest=rows[0];
 if(!latest||rows[1]?.slot===latest.slot||latest.owner_distribution?.status!=='SAVED_RECONCILED')return null;
 const d=latest.owner_distribution,c=latest.comparison;
 const share=n=>n==null?null:percent(n,d.total_supply_raw);
 const largestOrdinary=d.owners.find(o=>o.kind==='ordinary');
 const baseline=c?latest.holder_count-c.net_growth:null;
 return {slot:latest.slot,blockTime:latest.block_time_utc,source:latest.source,count:latest.holder_count,
  baseline,baselineSlot:c?.baseline_slot,delta:c?.net_growth,
  growth:baseline>0?(100*c.net_growth/baseline).toFixed(2)+'%':null,
  authorities:d.authorities,largestOrdinary:share(largestOrdinary?.balance_raw),
  developer:share(d.totals?.developer),supply:d.total_supply_raw,largest:share(d.owners[0]?.balance_raw),top:share(d.top_10_balance_raw),pool:share(d.totals?.liquidity_pool),
  unknown:share(d.totals?.unknown),ordinary:share(d.ordinary_top_raw),owners:d.owners.length};
}
// A scheduled holder update can arrive before its transaction follow-up.
function historicalActivity(sample,current,holders){
 if(sample?.status!=='SAMPLED'||sample.cached!==true||current?.status!=='FINALIZED'||
    sample.chain!=='solana'||current.chain!==sample.chain||sample.address!==current.address||
    !ownerAddress(current.address)||!ownerAddress(current.pool)||sample.pool!==current.pool||
    !Number.isSafeInteger(sample.slot)||sample.slot<=0||!Number.isSafeInteger(current.slot)||
    sample.slot>=current.slot||!(Date.parse(sample.observed)<Date.parse(current.observed))||
    !Array.isArray(holders))return null;
 const matches=holders.filter(h=>h.slot===sample.slot);
 if(matches.length!==1)return null;
 const summary=finalizedSummary(matches);
 return summary&&summary.supply===sample.supply&&Date.parse(summary.blockTime)===Date.parse(sample.observed)?summary:null;
}
function balanceChanges(holders){
 const [a,b]=holders.filter(r=>r.verification==='VERIFIED'&&r.owner_distribution?.status==='SAVED_RECONCILED')
  .sort((x,y)=>y.slot-x.slot);
 if(!b||a.slot<=b.slot||!a.source||a.source!==b.source)return null;
 const decode=r=>{
  const d=r.owner_distribution;
  const m=new Map(d.owners.map(o=>[o.owner,raw(o.balance_raw)]));
  if(m.size!==d.owners.length||m.size!==r.holder_count||
     [...m.values()].reduce((v,n)=>v+n,0n)!==raw(d.total_supply_raw))throw Error('UNRECONCILED');
  return m;
 };
 const before=decode(b),after=decode(a),rows=[];
 for(const address of new Set([...before.keys(),...after.keys()])){
  const delta=(after.get(address)||0n)-(before.get(address)||0n);
  if(delta)rows.push({address,delta,change:!before.has(address)?'Entered':!after.has(address)?'Departed':delta>0n?'Increased':'Decreased',absolute:delta<0n?-delta:delta});
 }
 rows.sort((a,b)=>a.absolute===b.absolute?0:a.absolute>b.absolute?-1:1);
 return {start:b.slot,end:a.slot,rows,supplyChange:raw(a.owner_distribution.total_supply_raw)-raw(b.owner_distribution.total_supply_raw)};
}
function summaryPanel(history){
 const s=finalizedSummary(history.holders);
 const panel=document.createElement('section');
 panel.className='finalized-holders';
 panel.setAttribute('aria-label','Finalized holder intelligence');
 panel.setAttribute('data-research-views','holders passport wallet-dna overview risk');
 function add(tag,value){const el=document.createElement(tag);el.textContent=value;panel.append(el);return el;}
 add('h5','Finalized holder intelligence');
 if(!s){add('p','No unambiguous reconciled distribution for the latest saved slot.');return panel;}
 add('p','Slot '+s.slot+' · '+utc(s.blockTime)+' · '+s.source);
 const grid=add('div','');grid.className='holder-metrics';
 for(const [name,value] of [
  ['Positive owners',s.count],['Holder growth',s.delta==null?'Unavailable':(s.delta>0?'+':'')+s.delta+(s.growth?' ('+s.growth+')':'')],
  ['Largest owner',s.largest],['Largest classified ordinary wallet',s.largestOrdinary],['Attributed developer share',s.developer],['Raw top 10',s.top],['Liquidity pool',s.pool],['Unclassified',s.unknown],['Ordinary top 10',s.ordinary||'Withheld']]){
  const cell=document.createElement('div'),label=document.createElement('span'),number=document.createElement('strong');
  label.textContent=name;number.textContent=value??'Unavailable';cell.append(label,number);grid.append(cell);
 }
 if(s.authorities){
  const controls=add('details','');
  const label=document.createElement('summary');
  const state=k=>!Object.hasOwn(s.authorities,k)?'unknown':s.authorities[k]===null?'revoked':'present';
  label.textContent='SPL controls at this slot · Mint authority '+state('mintAuthority')+' · Freeze authority '+state('freezeAuthority');
  controls.append(label);
  for(const [field,address] of Object.entries(s.authorities)){
   if(!address)continue;
   const line=document.createElement('p');line.style.overflowWrap='anywhere';
   line.textContent=(field==='mintAuthority'?'Mint':'Freeze')+' authority · '+address;controls.append(line);
  }
  const note=document.createElement('p');
  note.textContent='Historical mint permissions. Authority addresses do not identify a developer or establish sellability.';
  controls.append(note);
 }
 if(s.baseline!==null)add('p','Baseline '+s.baseline+' owners at slot '+s.baselineSlot+' → '+s.count+' at slot '+s.slot+'. Net change between snapshots.');
 add('p','Total mint supply · '+s.supply+' raw units. Saved evidence only. No live clearance or PVI issuance.');
 return panel;
}
function walletShares(holders,edge){
 const rows=(holders||[]).filter(row=>row.verification==='VERIFIED'&&Number.isSafeInteger(row.slot)&&row.slot>0);
 const slot=Math.max(...rows.map(row=>row.slot));
 const latest=rows.filter(row=>row.slot===slot);
 if(latest.length!==1||latest[0].owner_distribution?.status!=='SAVED_RECONCILED')return null;
 const data=latest[0].owner_distribution;
 function share(address){
  const balance=data.owners.find(row=>row.owner===address);
  return balance?percent(balance.balance_raw,data.total_supply_raw)+(balance.kind?' ('+[balance.kind,...balance.tags].join(', ')+')':''):'No positive balance recorded';
 }
 return 'Saved slot '+slot+' · From '+share(edge.source_owner)+' · To '+share(edge.destination_owner)+' · Snapshot balances may differ from balances at transfer time.';
}
function tokenUnits(amount,places){
 if(!Number.isInteger(places)||places<0||places>255)return 'Raw only';
 const digits=String(raw(amount)).padStart(places+1,'0');
 const whole=places?digits.slice(0,-places):digits;
 const fraction=places?digits.slice(-places).replace(/0+$/,''):'';
 return BigInt(whole).toLocaleString('en-US')+(fraction?'.'+fraction:'');
}
function outsidePool(data){
 const pool=data.totals?.liquidity_pool;
 if(pool==null||raw(pool)===0n||raw(pool)>=raw(data.total_supply_raw))return null;
 return String(raw(data.total_supply_raw)-raw(pool));
}
function outsideShare(row,denominator){
 if(!denominator)return 'Unavailable';
 return row.kind==='liquidity_pool'?'Excluded pool':percent(row.balance_raw,denominator);
}
function utc(stamp){
 const time=new Date(stamp);
 return Number.isFinite(time.getTime())?time.toISOString().slice(0,19).replace('T',' ')+' UTC':stamp;
}
function mount(container,history){
 const doc=container.ownerDocument,el=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const host=el('section');host.className='holder-distribution-workspace';host.setAttribute('data-research-views','holders');host.setAttribute('aria-label','Saved owner balance distribution');host.append(el('h5','Owner balance distribution · saved mint snapshot'),el('p','Mint-wide owner addresses, not people or pool holders. Infrastructure/program/vault owners are included. Historical producer assertions; no independent current ownership, buyer growth or security clearance.'));
 const available=(history.holders||[]).filter(r=>r.verification==='VERIFIED'&&r.owner_distribution?.status==='SAVED_RECONCILED').sort((a,b)=>b.slot-a.slot);
 if(!available.length){host.append(el('strong','Distribution unavailable: no exact complete owner balance snapshot supplied. Legacy counts or top-10 summaries cannot reconstruct it.'));container.append(host);return;}
 const label=el('label','Snapshot to inspect'),select=el('select');select.setAttribute('aria-label','Owner distribution snapshot');available.forEach((r,i)=>{const o=el('option','Slot '+r.slot+' · '+utc(r.block_time_utc));o.value=String(i);select.append(o);});label.append(select);host.append(label);
 const source=el('p'),chart=el('div'),controls=el('div'),previous=el('button','Previous owners'),next=el('button','Next owners'),pager=el('p');previous.type=next.type='button';controls.append(previous,next,pager);const jump=el('select'),jumpLabel=el('label','Jump to owner ');
 jump.setAttribute('aria-label','Jump to owner');jumpLabel.append(jump);
 controls.className='owner-navigation';controls.append(jumpLabel);
 host.append(source,chart,controls);
 const scroll=el('div');scroll.className='evidence-table-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Scrollable owner balances');const table=el('table');table.className='saved-evidence-table';const cap=el('caption','Positive owners · exact raw balances and share of total mint supply');const head=el('thead'),tr=el('tr');for(const text of ['Owner address','Raw balance','Total supply','Tokens','Classification','Non-pool supply','Rank']){const th=el('th',text);th.scope='col';tr.append(th);}head.append(tr);const body=el('tbody');table.append(cap,head,body);scroll.append(table);host.append(scroll);
 const detail=el('p');detail.setAttribute('role','status');detail.setAttribute('aria-live','polite');detail.className='distribution-owner-detail';host.append(detail);let page=0,selected=0;
 function draw(){
  const sample=available[Number(select.value)],data=sample.owner_distribution,rows=data.owners;selected=Math.min(selected,rows.length-1);
  source.textContent='Slot '+sample.slot+' · Original block '+utc(sample.block_time_utc)+' · Recorded '+utc(sample.observed_at_utc)+' · '+sample.source+' · '+rows.length+' positive owners · Total mint supply '+data.total_supply_raw+' raw units. Sum and top-10 reconciled within this saved record; source assertion only.';
  const denominator=outsidePool(data);
  source.append(el('span',denominator?' Non-pool supply = '+denominator+' raw units after removing only verified pool balances. Unknown owners remain included.':' Non-pool share withheld without a verified positive pool exclusion and remainder.'));
  if(data.mint_decimals!==undefined)source.append(el('span',' Token precision · '+data.mint_decimals+(data.precision_source==='FINALIZED_SPL_MINT'?' decimals from the finalized SPL mint.':' decimals verified from CPMM state and SPL vault.')));
  if(jump.dataset.snapshot!==select.value){
   jump.replaceChildren();
   rows.forEach((row,i)=>{const option=el('option','#'+(i+1)+' · '+row.owner.slice(0,7)+'…'+row.owner.slice(-6));option.value=String(i);jump.append(option);});
   jump.dataset.snapshot=select.value;
  }
  jump.value=String(selected);
  chart.replaceChildren();chart.append(el('h6','Top 10 owners and remaining supply · rounded percentages'));
  if(data.totals){
   const share=n=>percent(n,data.total_supply_raw);
   chart.append(el('h6','Holder classification · total mint supply'),
    el('p','Raw top 10 · '+share(data.top_10_balance_raw)),
    el('p',data.ordinary_count===null?'Ordinary count and adjusted top 10 withheld while owners remain unknown. The 15% alert cannot use this adjustment.':
     data.ordinary_count+' ordinary addresses · Adjusted top 10 '+share(data.ordinary_top_raw)+' of total mint supply. Only documented special accounts excluded.'),
    el('p','Developer and whale tags may overlap. Missing attribution remains unverified.'));
   for(const [kind,n] of Object.entries(data.totals))chart.append(el('p',kind.replaceAll('_',' ')+' · '+share(n)));
   for(const g of data.groups)chart.append(el('p','Wallet DNA group · '+share(g.balance_raw)+' · '+g.reference+' · '+g.members.join(', ')+' · Common control unverified'));
  }
  const entries=rows.slice(0,10).map((r,i)=>({label:'Owner '+(i+1),balance:r.balance_raw}));const remainder=raw(data.total_supply_raw)-raw(data.top_10_balance_raw);if(rows.length>10)entries.push({label:'Other '+(rows.length-10)+' owners',balance:String(remainder)});
  for(const entry of entries){const line=el('p',entry.label+' · '+percent(entry.balance,data.total_supply_raw)),bar=el('meter');bar.min=0;bar.max=100;bar.value=Number(raw(entry.balance)*1000000n/raw(data.total_supply_raw))/10000;bar.setAttribute('aria-label',entry.label+' share of total mint supply');bar.setAttribute('aria-valuetext',percent(entry.balance,data.total_supply_raw));line.append(bar);chart.append(line);}
  body.replaceChildren();rows.slice(page*20,page*20+20).forEach((row,i)=>{const index=page*20+i,line=el('tr'),cell=el('td'),button=el('button',row.owner);button.type='button';button.setAttribute('aria-pressed',String(index===selected));button.addEventListener('click',()=>{selected=index;draw();body.querySelector('[data-owner-index="'+index+'"]')?.focus({preventScroll:true});});button.dataset.ownerIndex=String(index);cell.append(button);line.append(cell,el('td',row.balance_raw),el('td',percent(row.balance_raw,data.total_supply_raw)),
   el('td',tokenUnits(row.balance_raw,data.mint_decimals)),el('td',[row.kind||'unknown',...(row.tags||[])].join(', ').replaceAll('_',' ')),
   el('td',outsideShare(row,denominator)),el('td',String(index+1)));body.append(line);});
  previous.disabled=page===0;next.disabled=(page+1)*20>=rows.length;pager.textContent='Owners '+(page*20+1)+'–'+Math.min((page+1)*20,rows.length)+' of '+rows.length;
  const chosen=rows[selected];detail.textContent=chosen.owner+' · '+chosen.balance_raw+' / '+data.total_supply_raw+' raw units · '+percent(chosen.balance_raw,data.total_supply_raw)+' · Same saved slot '+sample.slot;
  detail.append(el('span',' · Tokens · '+tokenUnits(chosen.balance_raw,data.mint_decimals)+' · Non-pool supply · '+outsideShare(chosen,denominator)));
  const explorer=el('a','View on Solscan ↗');
  explorer.href='https://solscan.io/account/'+chosen.owner;explorer.target='_blank';explorer.rel='noopener noreferrer';
  explorer.setAttribute('aria-label','View selected owner on Solscan (opens in a new tab)');
  const copy=el('button','Copy owner address'),copyStatus=el('span');
  copy.type='button';
  copy.addEventListener('click',async()=>{
   try {
    await navigator.clipboard.writeText(chosen.owner);
    copyStatus.textContent=' Owner address copied.';
   } catch {
    copyStatus.textContent=' Clipboard unavailable. Select and copy the address shown above.';
   }
  });
  detail.append(explorer,copy,copyStatus);
  if(chosen.accounts){
   detail.append(el('span',' · '+[chosen.kind,...chosen.tags].join(', ')+' · '+chosen.references.join(', ')));
   for(const a of chosen.accounts)detail.append(el('span',' · Token account '+a.account+' · '+a.balance_raw+' raw'));
  }
 }
 jump.addEventListener('change',()=>{selected=Number(jump.value);page=Math.floor(selected/20);draw();body.querySelector('[data-owner-index="'+selected+'"]')?.focus();});
 previous.addEventListener('click',()=>{page--;selected=page*20;draw();});next.addEventListener('click',()=>{page++;selected=page*20;draw();});select.addEventListener('change',()=>{page=0;selected=0;draw();});container.append(host);draw();
}
const api={historicalActivity,balanceChanges,tokenUnits,outsidePool,outsideShare,utc,finalizedSummary,summaryPanel,ownerAddress,validateSnapshot,classifyDistribution,percent,walletShares,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarHolderDistribution=api;
})(typeof window==='object'?window:globalThis);
