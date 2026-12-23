(function(root){
'use strict';
const CHAINS={solana:'Solana',bsc:'BNB Smart Chain',ethereum:'Ethereum',base:'Base'};
const ENGINE=[
 ['identity','Exact network, token and pool','Authenticate chain identity, canonical block/slot and exact route/pool. A shared address string does not identify the same asset across networks.'],
 ['intelligence','Genuine intelligence inputs','Reconcile holders and comparable growth, traceable wallet edges, buyer evidence, liquidity and independent contract/security unknowns. Missing required evidence must block entry.'],
 ['route','Executable route and sellability','Verify intended route, current quotes, sequential same-state buy/approve/sell, receipts, taxes, price impact and route identity independently on this chain.'],
 ['wallet','Individual wallet isolation','Prove signer ownership and separate user balances/permissions; bind every transaction permit to its exact wallet, chain and intended action. No private bot credentials or wallets may be reused.'],
 ['limits','Allocation, exposure and gas protections','User-configurable allocation, concurrent positions and exposure require wallet-specific checks and reserved network fees. Design requirements are not active protections here.'],
 ['exits','Trailing exits and emergency stop','Verify monitoring, trailing-only normal exits, emergency stop, failed-sell handling and settlement reconciliation under adverse conditions.'],
 ['recovery','Durable restart and provider budgets','Prove idempotent restart/recovery, nonce safety, bounded shared provider consumption and independent recovery evidence. A cache or historical fixture is insufficient.'],
 ['activation','Independent chain acceptance and consent','Complete adversarial isolated tests and read-only shadow, applicable security/legal review, then separate explicit owner/user deployment and activation decisions. No chain inherits another chain’s acceptance.']
];
const UTILITY=[
 ['need','Demonstrable customer need','Assess an optional access/service-credit role against ordinary subscriptions and API billing. Core research and non-token payment options must remain usable in the design.'],
 ['terms','Separate feasibility and terms review','Issuance, tokenomics, contracts and public terms need separate owner, security and applicable legal review. No issuance or fundraising offer is authorized.'],
 ['integrity','Evidence integrity and critical warnings','No pay-for-rating, paid favorable badge or token-based suppression of critical risk warnings. PVI is scoped evidence with expiry/revocation requirements, not a safety guarantee.'],
 ['contracts','Independent contract and custody boundaries','Any later contracts need explicit scope, independent security acceptance and user-isolation controls. This page deploys no contract and requests no wallet connection.'],
 ['economics','Transparent service economics','Separate gross service fees, operating/provider costs, reserves and taxes. No promised returns, staking rewards, distributions or token appreciation.']
];
function model(chain,phase){
 if(!Object.hasOwn(CHAINS,chain)||!['engine','utility'].includes(phase))throw Error('INVALID_FUTURE_SCOPE');
 const list=phase==='engine'?ENGINE:UTILITY;
 return {schema_version:1,scope:'FUTURE_REQUIREMENTS_INSPECTOR',phase:phase==='engine'?5:6,chain:phase==='engine'?chain:null,chain_label:phase==='engine'?CHAINS[chain]:'No issuance network selected',availability:'PLANNED_NOT_AVAILABLE',execution_available:false,token_issued:false,acceptance_verified:false,private_bot_integrated:false,criteria:list.map(([id,title,requirement])=>({id,title,requirement,state:'NOT_VERIFIED',evidence:null}))};
}
function mount(doc){
 const chain=doc.getElementById('future-chain'),phase=doc.getElementById('future-phase'),list=doc.getElementById('future-criteria'),detail=doc.getElementById('future-detail'),preview=doc.getElementById('future-scope'),status=doc.getElementById('future-status');if(!chain||!phase||!list||!detail||!preview||!status)return;
 let selected='identity';
 const el=(tag,text)=>{const e=doc.createElement(tag);e.textContent=text;return e;};
 function draw(){
  const data=model(chain.value,phase.value);chain.disabled=phase.value==='utility';
  if(!data.criteria.some(c=>c.id===selected))selected=data.criteria[0].id;
  status.textContent=data.chain_label+' · Phase '+data.phase+' · '+data.criteria.length+' requirements · 0 verified here · Planned / not available';
  list.replaceChildren();for(const criterion of data.criteria){const li=el('li',''),button=el('button',criterion.title+' · Not verified');button.type='button';button.setAttribute('aria-pressed',String(selected===criterion.id));button.addEventListener('click',()=>{selected=criterion.id;draw();list.querySelector('[data-criterion="'+selected+'"]')?.focus({preventScroll:true});});button.dataset.criterion=criterion.id;li.append(button);list.append(li);}
  const current=data.criteria.find(c=>c.id===selected);detail.replaceChildren(el('h3',current.title),el('p',current.requirement),el('p','Evidence: unavailable. This is a requirement definition, not an accepted test or live service status.'));
  preview.textContent=JSON.stringify(data,null,2);
 }
 chain.addEventListener('change',draw);phase.addEventListener('change',draw);draw();
}
const api={CHAINS,model,mount};if(typeof module==='object'&&module.exports)module.exports=api;else{root.RadarFutureWorkspace=api;mount(root.document);}
})(typeof window==='object'?window:globalThis);
