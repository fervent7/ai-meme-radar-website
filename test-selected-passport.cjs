'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {loadHistory}=require('./radar-history.cjs');
const chain='bsc',address='0x'+'a'.repeat(40),pool='0x'+'b'.repeat(40);
function fixture(){
 const now=Date.now(),observed=new Date(now-30000).toISOString(),until=new Date(now+90000).toISOString();
 const metrics=Object.fromEntries(['liquidity_usd','volume_5m_usd','buys_5m','sells_5m','holder_count','unique_buyers_5m','holder_growth_pct'].map(name=>[name,{verification:'UNAVAILABLE',value:null,source:null,observed_at_utc:null,fresh_until_utc:null,freshness:'MISSING',reason:'METRIC_MISSING'}]));
 metrics.liquidity_usd={verification:'REPORTED',value:0,source:'DexScreener token-pairs API',observed_at_utc:observed,fresh_until_utc:until,freshness:'WITHIN_BOUND',reason:'EVIDENCE_ACCEPTED'};
 const coverage={schema_version:1,scope:'RESEARCH_ONLY',input_basis:'SAVED_HISTORY',identity:{chain,token_address:address,pool_address:pool},transaction_authorized:false,current_security_clearance:false,pvi_issuance_status:'NOT_ISSUED',revocation_status:'NOT_CHECKED',freshness_basis:'SOURCE_OBSERVATION_TIME_NOT_PVI_EXPIRY',evaluated_at_utc:new Date(now).toISOString(),max_age_seconds:120,metrics};
 return {chain,contract_address:address,pools:[{pool_address:pool,evidence_coverage:coverage,observations:[{chain,contract_address:address,pool_address:pool,source:'DexScreener token-pairs API',observed_at_utc:observed,liquidity_usd:0,volume_5m_usd:null}]}]};
}
const run=data=>loadHistory({chain,address,pool},'fixture',async()=>Response.json(data));
test('exact saved passport inventory preserves zero, source clock, deadline and unknown buyer/security',async()=>{
 const result=await run(fixture()),inventory=result.evidence_inventory;
 assert.equal(result.status,'READY');assert.equal(inventory.status,'SAVED_SOURCE_INVENTORY');
 assert.equal(inventory.metrics[0].value,0);assert.equal(inventory.metrics[5].value,null);
 assert.equal(inventory.metrics[5].verification,'UNAVAILABLE');assert.equal(inventory.pvi_issuance_status,'NOT_ISSUED');assert.equal(inventory.revocation_status,'NOT_CHECKED');
});
test('expired, forged deadline, reported holders, source URL and old backend never grant validity',async()=>{
 for(const mutate of [m=>{m.observed_at_utc='2026-11-11T12:00:00Z';m.fresh_until_utc='2026-11-11T12:02:00Z'},m=>{m.fresh_until_utc='2099-01-01T00:00:00Z'},m=>{m.source='https://provider.invalid/key/secret'}]){
  const data=fixture();mutate(data.pools[0].evidence_coverage.metrics.liquidity_usd);
  const result=await run(data);assert.equal(result.evidence_inventory.metrics[0].value,null);
 }
 const data=fixture(),m=data.pools[0].evidence_coverage.metrics;
 m.holder_count={...m.liquidity_usd,verification:'REPORTED',value:42};
 assert.equal((await run(data)).evidence_inventory.metrics[4].value,null);
 delete data.pools[0].evidence_coverage.pvi_issuance_status;
 assert.equal((await run(data)).evidence_inventory.status,'UNAVAILABLE');
 data.pools[0].evidence_coverage.identity.chain='base';assert.equal((await run(data)).status,'EVIDENCE_HELD');
});
