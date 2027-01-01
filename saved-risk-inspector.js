(function(root){
'use strict';
function findings(history){
 const rows=Array.isArray(history?.observations)?history.observations:[];
 const reported=rows.filter(x=>x.market_source==='DexScreener token-pairs API'&&Number.isFinite(x.liquidity_usd)&&x.liquidity_usd>=0&&typeof x.observed_at_utc==='string'&&Number.isFinite(Date.parse(x.observed_at_utc)));
 // Inspect original returned rows only: no inferred drain/price, security score or growth.
 return [{id:'liquidity',label:'Reported liquidity records',status:reported.length?'REPORTED':'UNAVAILABLE',
  explanation:'Reported saved balances do not prove executable depth, withdrawals or liquidity-drain detection.',
  records:reported.map(x=>({source:x.market_source,time:x.observed_at_utc,value:x.liquidity_usd,unit:'USD'}))},
 {id:'holders',label:'Holder coverage',status:'UNAVAILABLE',explanation:'Saved holder counts do not establish complete independently reconciled ownership or concentration for this risk review.',records:[]},
 {id:'buyers',label:'Buyer coordination',status:'UNAVAILABLE',explanation:'Transfers and market buy totals do not independently verify organic buyers or coordinated wallet behaviour.',records:[]},
 {id:'security',label:'Contract security and sellability',status:'UNAVAILABLE',explanation:'Independent current contract-control, tax and sequential sellability evidence is not provided by this saved-history contract.',records:[]}];
}
function mount(container,history,identity){
 const doc=container.ownerDocument,el=(tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
 const host=el('section');host.className='saved-risk-inspector';host.setAttribute('data-research-views','risk');host.setAttribute('aria-label','Saved risk findings');
 host.append(el('h5','Saved risk findings'),el('p',identity.chain+' · Token '+identity.token+' · Pool '+identity.pool),el('p','Evidence inspection only. No safety clearance, transaction authorization or current risk score.'));
 const label=el('label','Finding filter'),filter=el('select');filter.setAttribute('aria-label','Risk finding filter');
 for(const [value,text] of [['all','All findings'],['REPORTED','Reported evidence'],['UNAVAILABLE','Unavailable checks']]){const o=el('option',text);o.value=value;filter.append(o);}label.append(filter);host.append(label);
 const list=el('div'),detail=el('section');detail.setAttribute('aria-label','Risk finding detail');detail.setAttribute('aria-live','polite');
 const rows=findings(history);
 function inspect(row){detail.replaceChildren(el('h6',row.label+' · '+row.status),el('p',row.explanation));
  if(!row.records.length)detail.append(el('p','Source and original check time: unavailable.'));
  for(const record of row.records)detail.append(el('p',record.value+' '+record.unit+' · '+record.time+' · '+record.source));
 }
 function draw(){list.replaceChildren();const visible=rows.filter(x=>filter.value==='all'||x.status===filter.value);for(const row of visible){const button=el('button',row.label+' · '+row.status);button.type='button';button.addEventListener('click',()=>inspect(row));list.append(button);}if(visible.length)inspect(visible[0]);else detail.replaceChildren(el('p','No matching saved findings.'));}
 filter.addEventListener('change',draw);host.append(list,detail);container.prepend(host);draw();
}
const api={findings,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarSavedRiskInspector=api;
})(typeof window==='object'?window:globalThis);
