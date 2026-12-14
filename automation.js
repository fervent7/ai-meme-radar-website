(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const form=doc.getElementById('ruleForm'),rows=doc.getElementById('ruleConditions'),status=doc.getElementById('ruleStatus'),result=doc.getElementById('ruleResult');
const submit=doc.getElementById('evaluateRule'),add=doc.getElementById('addCondition');
const metrics={liquidity_usd:'Reported liquidity (USD)',volume_5m_usd:'Reported five-minute volume (USD)',holder_count:'Verified saved holders',holder_growth_pct:'Verified saved holder growth (%)',unique_buyers_5m:'Verified unique buyer wallets',buys_5m:'Reported buy count',sells_5m:'Reported sell count'};
const el=(tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
let busy=false,cooldown=0,generation=0;
function condition(metric='liquidity_usd',threshold=10000){
 if(rows.children.length>=12)return;
 const box=el('fieldset');box.className='rule-condition';
 box.append(el('legend','AND evidence condition'));
 const select=(name,options)=>{const label=el('label',name),input=el('select');input.setAttribute('aria-label',name);
  for(const[value,text]of Object.entries(options)){const option=el('option',text);option.value=value;input.append(option);}label.append(input);box.append(label);return input;};
 const kind=select('Evidence metric',metrics);kind.value=metric;
 const op=select('Comparison',{gte:'At least',gt:'Strictly above',lte:'At most',lt:'Strictly below'});op.value='gte';
 const numeric=(name,value)=>{const label=el('label',name),input=el('input');input.type='number';input.required=true;input.step='any';input.value=String(value);input.setAttribute('aria-label',name);label.append(input);box.append(label);return input;};
 const value=numeric('Threshold',threshold),age=numeric('Maximum source age (seconds)',120);age.min='1';age.max='86400';age.step='1';
 const remove=el('button','Remove condition');remove.type='button';remove.className='outline';remove.addEventListener('click',()=>{box.remove();invalidate();});box.append(remove);
 box.rule=()=>{if(!value.value.trim()||!age.value.trim())throw Error('Missing numeric condition');return {metric:kind.value,op:op.value,threshold:Number(value.value),max_age_seconds:Number(age.value)}};rows.append(box);invalidate();
}
function invalidate(){generation++;result.replaceChildren();status.textContent='Draft changed. Evaluate again against original saved evidence.';add.disabled=rows.children.length>=12;}
function rule(){return {schema_version:1,rule_id:'studio-preview',target:{chain:doc.getElementById('ruleChain').value,token_address:doc.getElementById('ruleToken').value.trim(),pool_address:doc.getElementById('rulePool').value.trim()},conditions:[...rows.children].map(x=>x.rule())};}
form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);add.addEventListener('click',()=>condition());
condition();condition('holder_count',100);
try{const q=new URLSearchParams(root.location.search);if(q.size&&q.size===3&&['chain','address','pool'].every(k=>q.getAll(k).length===1)&&['solana','bsc','base','ethereum'].includes(q.get('chain'))){
 doc.getElementById('ruleChain').value=q.get('chain');doc.getElementById('ruleToken').value=q.get('address');doc.getElementById('rulePool').value=q.get('pool');
}}catch{}
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 if(Date.now()<cooldown){status.textContent='Preview cooldown. Try again in '+Math.ceil((cooldown-Date.now())/1000)+' seconds.';return;}
 if(!rows.children.length){status.textContent='Add at least one evidence condition.';return;}
 let body;try{body=rule();}catch{status.textContent='Complete all numeric conditions; missing is not zero.';return;}const version=generation;busy=true;submit.disabled=true;result.replaceChildren();status.textContent='Reading saved evidence only…';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
 try{
  const response=await fetch('/api/radar/rules/evaluate',{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json','X-Radar-Research-Preview':'1'},body:JSON.stringify(body)});
  if(version!==generation)return;
  if(response.status===401||response.status===403){status.textContent='Sign in to the authenticated TEST environment; no rule was enabled.';return;}
  if(response.status===429){const n=Number(response.headers.get('Retry-After'));cooldown=Date.now()+(Number.isSafeInteger(n)&&n>0?n:30)*1000;status.textContent='Preview service is busy. Respect the cooldown before retrying.';return;}
  const data=await response.json();if(version!==generation)return;
  if(!response.ok||data.status!=='EVALUATED'){status.textContent=response.status===400?'Invalid rule: check exact network, token, pool and numeric conditions.':'Saved evaluation unavailable. No condition match or alert is established.';return;}
  status.textContent='Research preview: '+data.decision+' · Evaluated '+data.evaluated_at_utc;
  result.append(el('p',data.identity.chain+' · Token '+data.identity.token_address+' · Pool '+data.identity.pool_address));
  if(data.evidence_reason)result.append(el('p','Evidence state: '+data.evidence_reason));
  for(const row of data.conditions){const card=el('article');card.append(el('h3',metrics[row.metric]),el('strong',row.decision),
    el('p',row.reason+' · Value '+(row.value===null?'Unavailable':row.value)+' · Threshold '+row.op+' '+row.threshold),
    el('p','Source: '+(row.source||'Unavailable')+' · Original observation: '+(row.observed_at_utc||'Unavailable')));result.append(card);}
  result.append(el('p','Conditions apply only at that evaluation time. This does not schedule an alert, verify a token as safe, issue PVI or authorize trading.'));
 }catch{if(version===generation)status.textContent=controller.signal.aborted?'Preview timed out. No match or alert is established; retry manually.':'Evaluation unavailable. Try again manually.';}
 finally{clearTimeout(timer);busy=false;submit.disabled=root.RADAR_CACHED_HISTORY_ENABLED!==true;}
});
if(root.RADAR_CACHED_HISTORY_ENABLED!==true){submit.disabled=true;status.textContent='Authenticated evaluation unavailable in this build. You can edit a draft; no alert or provider request is made.';}
else {submit.disabled=false;status.textContent='Ready for a read-only saved-evidence dry-run. No alert delivery or trading.';}
})(typeof window==='object'?window:globalThis);
