'use strict';
// A saved initiating signer is not a beneficial owner, organic buyer or growth proof.
const SCOPE='RETURNED_EXACT_POOL_SWAPS_NOT_COMPLETE_MARKET';
function canonicalBase58(value,size){
 if(typeof value!=='string'||value.length<1||value.length>88)return false;
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;
 for(const c of value){const i=alphabet.indexOf(c);if(i<0)return false;n=n*58n+BigInt(i);}
 const leading=value.length-value.replace(/^1+/,'').length;
 return leading+(n===0n?0:Math.ceil(n.toString(2).length/8))===size;
}
function projectSwapAttribution(swaps,coverage,target){
 const base={scope:SCOPE,source_assurance:'SAVED_PRODUCER_ASSERTIONS',complete_history:false,
  buyer_growth_verified:false,organic_verified:false,transaction_authorized:false,
  observed_signer_count:null,withheld_records:null,records:[],withholding_reason:null};
 if(coverage===undefined)return {...base,status:'NOT_SUPPLIED'};
 const held=reason=>({...base,status:'EVIDENCE_HELD',withholding_reason:reason});
 if(!coverage||coverage.scope!==SCOPE||coverage.source_assurance!==base.source_assurance||
   ['complete_history','buyer_growth_verified','organic_verified','transaction_authorized'].some(k=>coverage[k]!==false)||
   !Number.isSafeInteger(coverage.record_limit)||coverage.record_limit<1||coverage.record_limit>100||
   !Array.isArray(swaps)||swaps.length>coverage.record_limit||
   !canonicalBase58(target.address,32)||!canonicalBase58(target.pool,32))return held('ATTRIBUTION_SCOPE_OR_BUDGET_INVALID');
 const events=new Map(),slots=new Map();let withheld=0;
 for(const row of swaps){
  if(row.verification!=='VERIFIED'||row.initiating_signer===null){withheld++;continue;}
  if(!canonicalBase58(row.signature,64)||!canonicalBase58(row.initiating_signer,32)||
   !Number.isSafeInteger(row.outer_index)||row.outer_index<0||
   !(row.inner_index===null||Number.isSafeInteger(row.inner_index)&&row.inner_index>=0)||
   row.organic!=='UNVERIFIED'||!Number.isSafeInteger(row.slot)||row.slot<1||
   !Number.isFinite(Date.parse(row.block_time_utc))||!Number.isFinite(Date.parse(row.observed_at_utc))||
   Date.parse(row.block_time_utc)>Date.now()||Date.parse(row.observed_at_utc)>Date.now())return held('SWAP_SIGNER_OR_INSTRUCTION_INVALID');
  const proof={signature:row.signature,initiating_signer:row.initiating_signer,direction:row.direction,
   slot:row.slot,block_time_utc:row.block_time_utc,observed_at_utc:row.observed_at_utc,source:row.source,
   outer_index:row.outer_index,inner_index:row.inner_index,flow:row.flow??null};
  if(slots.has(row.slot)&&slots.get(row.slot)!==row.block_time_utc)return held('SWAP_CHAIN_POINT_CONFLICT');
  slots.set(row.slot,row.block_time_utc);
  const encoded=JSON.stringify(proof);
  if(events.has(row.signature)&&events.get(row.signature).encoded!==encoded)return held('SWAP_RECORD_CONFLICT');
  events.set(row.signature,{encoded,proof});
 }
 const records=[...events.values()].map(x=>x.proof).sort((a,b)=>a.slot-b.slot||a.signature.localeCompare(b.signature));
 return {...base,status:records.length?'HISTORICAL_OBSERVED_SIGNERS':swaps.length?'ATTRIBUTION_UNAVAILABLE':'NO_SAVED_SWAPS',
  observed_signer_count:records.length||!swaps.length?new Set(records.map(x=>x.initiating_signer)).size:null,
  withheld_records:withheld,records};
}
module.exports={canonicalBase58,projectSwapAttribution};
