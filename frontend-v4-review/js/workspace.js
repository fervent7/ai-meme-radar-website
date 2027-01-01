'use strict';
const moduleName=document.currentScript.dataset.module;
const by=id=>document.getElementById(id);
const lookup=by('lookup');
if (lookup) lookup.addEventListener('submit', event => {
  const chain = by('chain').value;
  const input = by('token');
  input.value = input.value.trim();
  const solana = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(input.value);
  const evm = /^0x[0-9a-fA-F]{40}$/.test(input.value);
  const valid = chain === 'solana' ? solana : chain ? evm : solana || evm;
  if (!valid) {
    event.preventDefault();
    by('status').textContent = 'Address format invalid for selected network.';
    input.focus();
  }
});
const visual=by('visual'), detail=by('detail');
const samples={holders:[['Holder observations',[20,24,23,29]],['Unique buyer observations',[8,12,10,14]]],liquidity:[['Liquidity USD',[4000,4500,4200,3600]]],risk:[['Contract check','Example: unknown authority'],['Sell route','Example: not verified']],passport:[['Observation 1','Example: pool discovered'],['Observation 2','Example: holder snapshot']],pvi:[['Holder evidence','Example input only'],['Buyer evidence','Example input only'],['Methodology','Not approved; no score calculated']],monitor:[['Transfer','Example: wallet A to wallet B'],['Concentration','Example: change requires verification']]};
function showDetail(t){detail.textContent='FICTIONAL EXAMPLE — '+t;}
function render(){visual.replaceChildren();detail.textContent='No live evidence.';if(!by('example').checked){visual.textContent='No evidence loaded.';return;}const label=document.createElement('p');label.textContent='FICTIONAL EXAMPLE — not blockchain evidence';visual.append(label);if(moduleName==='wallet'){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 360 230');const nodes=[[180,115,'Pool'],[65,45,'Wallet A'],[295,45,'Wallet B'],[65,185,'Funder'],[295,185,'Wallet C']];const el=(tag,attrs)=>{const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n;};[[0,1],[0,2],[1,3],[2,4]].forEach(([a,b])=>svg.append(el('line',{x1:nodes[a][0],y1:nodes[a][1],x2:nodes[b][0],y2:nodes[b][1],stroke:'#34b8d5','stroke-width':2})));nodes.forEach(([x,y,name])=>{const g=el('g',{tabindex:0,role:'button','aria-label':name});g.append(el('circle',{cx:x,cy:y,r:25,fill:'#10364b',stroke:'#00d9ff'}));const t=el('text',{x,y:y+4,'text-anchor':'middle',fill:'white','font-size':10});t.textContent=name;g.append(t);const select=()=>showDetail(name+'; illustrative relationship only. No real address or ownership attribution.');g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});svg.append(g);});visual.append(svg);return;}for(const [name,value] of samples[moduleName]||[]){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>showDetail(name+': '+(Array.isArray(value)?value.join(' → '):value));visual.append(b);if(Array.isArray(value)){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 100');const line=document.createElementNS(ns,'polyline');line.setAttribute('points',value.map((v,i)=>`${20+i*90},${85-v/Math.max(...value)*65}`).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','#00d9ff');line.setAttribute('stroke-width','3');svg.append(line);visual.append(svg);}}}
if(by('example'))by('example').addEventListener('change',render);
if(by('watchform')){
 let walletEvidence=null;
 window.RadarWatchReview=(observation,holders)=>{
  walletEvidence=null;
  try{
   const D=window.RadarHolderDistribution;
   const summary=observation&&Array.isArray(holders)&&D.finalizedSummary(holders);
   if(summary&&observation.status==='FINALIZED'&&observation.chain==='solana'&&
      observation.address===by('address').value.trim()&&observation.slot===summary.slot&&
      observation.count===summary.owners&&summary.count===summary.owners&&summary.supply===observation.supply){
    const row=holders.find(h=>h.slot===summary.slot&&h.verification==='VERIFIED');
    const owners=new Map(row.owner_distribution.owners.map(o=>[o.owner,o.balance_raw]));
    const diff=D.balanceChanges(holders);
    if(owners.size===summary.owners&&[...owners.values()].reduce((s,v)=>s+BigInt(v),0n)===BigInt(summary.supply))
     walletEvidence={owners,summary,diff:diff?.end===summary.slot?diff:null};
   }
  }catch{walletEvidence=null;}
  draw();
 };
 let wallets=[];try{wallets=JSON.parse(localStorage.getItem('radar-v4-watch')||'[]');if(!Array.isArray(wallets))wallets=[];wallets=wallets.filter(x=>typeof x==='string').slice(0,100);}catch{}const draw=()=>{by('watchlist').replaceChildren();wallets.forEach((w,i)=>{const b=document.createElement('button');b.textContent=w+' — remove';b.onclick=()=>{wallets.splice(i,1);save();};by('watchlist').append(b);
 const detail=document.createElement('p');
 detail.textContent='Verified balance unavailable for this research context.';
 if(walletEvidence&&window.RadarHolderDistribution.ownerAddress(w)){
  const {owners,summary,diff}=walletEvidence;
  const amount=owners.get(w),change=diff?.rows.find(r=>r.address===w);
  detail.textContent='Slot '+summary.slot+' · '+summary.blockTime+' · '+
   (amount?amount+' raw units · '+window.RadarHolderDistribution.percent(amount,summary.supply)+' of supply':'Outside the reconciled positive owner set')+
   (change?' · '+change.change+' since slot '+diff.start+' · Δ '+change.delta+' raw units':'');
 }
 by('watchlist').append(detail);});};const save=()=>{try{localStorage.setItem('radar-v4-watch',JSON.stringify(wallets));}catch{by('status').textContent='Browser storage unavailable; watchlist is temporary.';}draw();};by('watchform').onsubmit=e=>{e.preventDefault();const w=by('wallet').value.trim();if(!/^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(w)){by('status').textContent='Invalid wallet address format.';return;}if(!wallets.includes(w)&&wallets.length<100)wallets.push(w);save();by('wallet').value='';};draw();}
