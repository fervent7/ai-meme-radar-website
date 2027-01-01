'use strict';
const METRICS={liquidity_usd:false,volume_5m_usd:false,buys_5m:true,sells_5m:true,holder_count:true,unique_buyers_5m:true,holder_growth_pct:false};
const OPS={gte:(a,b)=>a>=b,gt:(a,b)=>a>b,lte:(a,b)=>a<=b,lt:(a,b)=>a<b};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join()===keys.slice().sort().join();
const number=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e18;
function ruleModel(rule){
 if(!exact(rule,['schema_version','rule_id','target','conditions'])||rule.schema_version!==1||!/^[a-zA-Z0-9_-]{1,64}$/.test(rule.rule_id||''))throw Error('INVALID_RULE');
 const t=rule.target;
 if(!exact(t,['chain','token_address','pool_address'])||!['solana','bsc','base','ethereum'].includes(t.chain))throw Error('INVALID_TARGET');
 const re=t.chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/:/^0x[0-9a-fA-F]{40}$/;
 if(!re.test(t.token_address)||!re.test(t.pool_address))throw Error('INVALID_TARGET');
 if(!Array.isArray(rule.conditions)||rule.conditions.length<1||rule.conditions.length>12)throw Error('INVALID_CONDITIONS');
 for(const c of rule.conditions)if(!exact(c,['metric','op','threshold','max_age_seconds'])||!Object.hasOwn(METRICS,c.metric)||!Object.hasOwn(OPS,c.op)||
  !number(c.threshold)||(c.metric!=='holder_growth_pct'&&c.threshold<0)||(METRICS[c.metric]&&!Number.isSafeInteger(c.threshold))||
  !Number.isSafeInteger(c.max_age_seconds)||c.max_age_seconds<1||c.max_age_seconds>86400)throw Error('INVALID_CONDITION');
 return {...rule,target:{chain:t.chain,token_address:t.chain==='solana'?t.token_address:t.token_address.toLowerCase(),pool_address:t.chain==='solana'?t.pool_address:t.pool_address.toLowerCase()}};
}
const REASONS=new Set(['EVIDENCE_INCOMPLETE','CONDITIONS_NOT_MET','ALL_CONDITIONS_MET','METRIC_MISSING','VALUE_INVALID','VERIFICATION_REQUIRED','SOURCE_MISSING','TIMESTAMP_INVALID','FUTURE_EVIDENCE','STALE_EVIDENCE','GROWTH_WINDOW_REQUIRED','THRESHOLD_MET','THRESHOLD_NOT_MET']);
function projectResult(data,rule,now=Date.now()){
 rule=ruleModel(rule);
 if(data?.schema_version!==1||data.rule_id!==rule.rule_id||data.scope!=='RESEARCH_ONLY'||data.input_basis!=='SAVED_HISTORY'||
   data.transaction_authorized!==false||data.security_clearance!==false||data.notification_enabled!==false||
   (!exact(data.identity,['chain','token_address','pool_address'])||Object.keys(rule.target).some(k=>data.identity[k]!==rule.target[k]))||typeof data.evaluated_at_utc!=='string'||
   !/(Z|[+-]\d{2}:\d{2})$/.test(data.evaluated_at_utc)||!Number.isFinite(Date.parse(data.evaluated_at_utc))||
   (Date.parse(data.evaluated_at_utc)>now+1000||now-Date.parse(data.evaluated_at_utc)>30000)||!Array.isArray(data.conditions)||data.conditions.length!==rule.conditions.length)throw Error('INVALID_EVALUATION');
 const conditions=data.conditions.map((row,i)=>{
  const c=rule.conditions[i];
  if(row.metric!==c.metric||row.op!==c.op||row.threshold!==c.threshold||!REASONS.has(row.reason)||
    !['MATCHED','NOT_MATCHED','INSUFFICIENT_EVIDENCE'].includes(row.decision))throw Error('INVALID_CONDITION_RESULT');
  if(row.decision==='INSUFFICIENT_EVIDENCE'){if(row.value!==null)throw Error('UNAVAILABLE_VALUE');}
  else if(!number(row.value)||(METRICS[c.metric]&&!Number.isSafeInteger(row.value))||
    (c.metric!=='holder_growth_pct'&&row.value<0)||OPS[c.op](row.value,c.threshold)!==(row.decision==='MATCHED'))throw Error('INVALID_VALUE');
  const source=['DexScreener token-pairs API','Helius getTokenAccounts'].includes(row.source)?row.source:null;
  const observed=typeof row.observed_at_utc==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(row.observed_at_utc)&&Number.isFinite(Date.parse(row.observed_at_utc))?row.observed_at_utc:null;
  if(row.decision!=='INSUFFICIENT_EVIDENCE'&&(!source||!observed||Date.parse(observed)>Date.parse(data.evaluated_at_utc)||
    Date.parse(data.evaluated_at_utc)-Date.parse(observed)>c.max_age_seconds*1000))throw Error('INVALID_PROVENANCE');
  return {...c,value:row.value,decision:row.decision,reason:row.reason,source,observed_at_utc:observed};
 });
 const decision=conditions.some(c=>c.decision==='INSUFFICIENT_EVIDENCE')?'INSUFFICIENT_EVIDENCE':conditions.some(c=>c.decision==='NOT_MATCHED')?'NOT_MATCHED':'MATCHED';
 if(data.decision!==decision||data.reason!==(decision==='MATCHED'?'ALL_CONDITIONS_MET':decision==='NOT_MATCHED'?'CONDITIONS_NOT_MET':'EVIDENCE_INCOMPLETE'))throw Error('INVALID_AGGREGATE');
 return {status:'EVALUATED',schema_version:1,rule_id:rule.rule_id,identity:rule.target,decision,
  evaluated_at_utc:data.evaluated_at_utc,conditions,notification_enabled:false,transaction_authorized:false,
  security_clearance:false,input_basis:'SAVED_HISTORY',reason:data.reason,evidence_reason:['NO_CACHED_OBSERVATIONS','CONFLICTING_RECORDS','CONFLICTING_HOLDER_OBSERVATIONS','HOLDER_TIMESTAMP_REGRESSION','HOLDER_TIME_AFTER_RECORD_TOLERANCE','RECORD_TIMESTAMP_INVALID','HISTORY_INVALID'].includes(data.evidence_reason)?data.evidence_reason:null};
}
module.exports={ruleModel,projectResult};
