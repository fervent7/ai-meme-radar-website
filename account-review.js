(function(root){
'use strict';
const names={free:'Free Research',pro:'Intelligence Pro',studio:'Intelligence Studio'};
for(const [tier,name]of Object.entries({professional:'Professional Research',developer_starter:'Developer Starter',developer_pro:'Developer Pro',developer_advanced:'Developer Advanced'})){
 for(const period of ['monthly','annual'])names[tier+'_'+period]=name+' ('+period+')';
}
const labels={basic_discovery:'Basic discovery',pool_detection:'Pool detection',basic_evidence:'Basic evidence',limited_history:'Limited history',critical_risk_warnings:'Critical risk warnings',advanced_research:'Advanced research',extended_history:'Extended history',monitoring:'Monitoring',alerts:'Alerts',automation:'Automation',exports:'Exports',higher_limits:'Higher limits',developer_api:'Developer API entitlement'};
function project(v){
 if(!v||v.test_mode!==true||v.product_access_verified!==false||!Object.hasOwn(names,v.plan)||typeof v.customer_mapped!=='boolean'||(!v.customer_mapped&&v.plan!=='free')||v.critical_risk_warnings!==true||!Array.isArray(v.features)||v.features.length>Object.keys(labels).length||new Set(v.features).size!==v.features.length||!v.features.includes('critical_risk_warnings')||v.features.some(f=>!Object.hasOwn(labels,f)))throw Error('INVALID_ACCOUNT_RESPONSE');
 const tier=v.plan.replace(/_(monthly|annual)$/,'');
 const developer=tier.startsWith('developer_');
 const allowed=['basic_discovery','pool_detection','basic_evidence','limited_history','critical_risk_warnings',
  ...(!developer&&tier!=='free'?['advanced_research','extended_history','monitoring','alerts']:[]),
  ...(tier==='studio'?['automation','exports','higher_limits']:[]),
  ...(developer?['developer_api']:[]),
  ...(['developer_pro','developer_advanced'].includes(tier)?['higher_limits']:[]),
  ...(tier==='developer_advanced'?['exports']:[])];
 if(allowed.length!==v.features.length||allowed.some(f=>!v.features.includes(f)))throw Error('INVALID_TIER_FEATURES');
 const checkout=v.checkout_state??'NOT_REPORTED';
 if(!['NOT_REPORTED','NO_CHECKOUT_RECORDED','CHECKOUT_AWAITING_RECONCILIATION','SUBSCRIPTION_RECORDED'].includes(checkout)||(!v.customer_mapped&&checkout==='SUBSCRIPTION_RECORDED')||(v.plan!=='free'&&checkout!=='NOT_REPORTED'&&checkout!=='SUBSCRIPTION_RECORDED'))throw Error('INVALID_CHECKOUT_STATE');
 return {name:names[v.plan],mapped:v.customer_mapped,features:allowed.map(f=>labels[f]),checkout};
}
function mount(doc){
 const section=doc.querySelector('#account-review');if(!section)return;
 const button=section.querySelector('button'),status=section.querySelector('[role=status]'),list=section.querySelector('ul');
 if(root.RADAR_ACCOUNT_REVIEW_ENABLED!==true){button.disabled=true;return;}
 if(root.RADAR_SANDBOX_LOGIN_ENABLED===true){
  const submit=doc.createElement('button');
  submit.type='button';submit.textContent='Sign in to sandbox';section.prepend(submit);
  submit.addEventListener('click',async()=>{
   submit.disabled=true;
   try{
    const reply=await root.fetch('/api/billing/identity/start',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store'});
    if(!reply.ok)throw Error();
    const target=new URL((await reply.json()).login);
    if(target.protocol!=='https:'||target.username||target.password)throw Error();
    root.location.assign(target.href);
   }catch{status.textContent='Sandbox sign-in unavailable.';submit.disabled=false;}
  });
 }
 button.disabled=false;status.textContent='Review-only account connection configured. Check saved test access; no provider request or payment is made.';
 button.addEventListener('click',async()=>{
  button.disabled=true;list.replaceChildren();status.textContent='Checking saved sandbox account…';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await root.fetch('/api/billing/account',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(response.status===401||response.status===403){status.textContent='Individual account authentication required. Shared review login does not identify a customer.';return;}
   if(!response.ok){status.textContent='Sandbox account unavailable. No paid access has been established.';return;}
   const data=project(await response.json());
   status.textContent='TEST entitlement: '+data.name+' · '+(data.mapped?'Mapped sandbox customer':'No Stripe customer required for Free Research')+' · product access not verified.';
   if(data.checkout==='CHECKOUT_AWAITING_RECONCILIATION')status.textContent+=' A checkout is recorded but not reconciled; do not start a second checkout. No access is granted by returning from checkout.';
   for(const feature of data.features){const li=doc.createElement('li');li.textContent=feature;list.append(li);}
  }catch{status.textContent='Sandbox account unavailable. No paid access has been established.';}
  finally{clearTimeout(timer);button.disabled=false;}
 });
}
const api={project,mount};if(typeof module==='object'&&module.exports)module.exports=api;else{root.RadarAccountReview=api;mount(root.document);}
})(typeof window==='object'?window:globalThis);
