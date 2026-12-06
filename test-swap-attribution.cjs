'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {canonicalBase58,projectSwapAttribution}=require('./swap-attribution.cjs');
const {loadHistory}=require('./radar-history.cjs');
const {row,target,coverage}={"row":{"verification":"VERIFIED","signature":"3jatdJoZhtqGevgkaqvoBV4iTLnM7RYVoZVixCrbT3nkqmk1TEuEPhof8kq2kkADW46ehjuYTipupPPrgUqXhQVP","initiating_signer":"GykDDWPTDBx6qYrGxBNZaFxJJE9Pv1bvL4gHk1Yo3t5E","direction":"SELL","slot":468919803,"block_time_utc":"2026-11-13T10:44:19Z","observed_at_utc":"2026-11-13T10:45:00Z","source":"https://api.mainnet-beta.solana.com","outer_index":0,"inner_index":null,"organic":"UNVERIFIED"},"target":{"address":"22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh","pool":"DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC"},"coverage":{"scope":"RETURNED_EXACT_POOL_SWAPS_NOT_COMPLETE_MARKET","source_assurance":"SAVED_PRODUCER_ASSERTIONS","complete_history":false,"buyer_growth_verified":false,"organic_verified":false,"transaction_authorized":false,"record_limit":24}};
test('exact saved signer projection deduplicates while retaining original proof and no growth authority',()=>{
 const result=projectSwapAttribution([row,row],coverage,target);
 assert.equal(result.records.length,1);assert.equal(result.observed_signer_count,1);
 assert.equal(result.records[0].observed_at_utc,row.observed_at_utc);
 assert.equal(result.buyer_growth_verified,false);assert.equal(result.organic_verified,false);
 assert.equal(result.complete_history,false);assert.equal(result.transaction_authorized,false);
 assert.equal(canonicalBase58('A'.repeat(32),32),false);
});
test('conflicts, future clocks, malformed signer and false completeness withhold attribution',()=>{
 for(const r of [{...row,initiating_signer:'A'.repeat(32)},{...row,inner_index:-1},
  {...row,observed_at_utc:'2099-01-01T00:00:00Z'},{...row,signature:'A'.repeat(88)}])
  assert.equal(projectSwapAttribution([r],coverage,target).status,'EVIDENCE_HELD');
 for(const change of [{initiating_signer:target.address},{slot:row.slot+1},{direction:'BUY'}]){
  const result=projectSwapAttribution([row,{...row,...change}],coverage,target);
  assert.equal(result.status,'EVIDENCE_HELD');assert.equal(result.observed_signer_count,null);
 }
 assert.equal(projectSwapAttribution([row],{...coverage,complete_history:true},target).status,'EVIDENCE_HELD');
 assert.equal(projectSwapAttribution([row],undefined,target).status,'NOT_SUPPLIED');
 assert.equal(projectSwapAttribution([{...row,initiating_signer:null}],coverage,target).observed_signer_count,null);
});
test('server-side on-chain loader projects only exact pool producer records and isolates attribution holds',async()=>{
 const sample={kind:'pool_swaps',chain:'solana',token_address:target.address,pool_address:target.pool,
  reference:row.signature,verification:'VERIFIED',observed_at_utc:row.observed_at_utc,source:row.source,
  payload:{slot:row.slot,block_time_utc:row.block_time_utc,direction:row.direction,
   initiating_signer:row.initiating_signer,outer_index:row.outer_index,inner_index:row.inner_index}};
 const reply={fixture_scope:'SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_OBSERVATION',chain:'solana',token_address:target.address,pool_address:target.pool,
  holder_observations:[],reserves:[],swaps:[sample],swap_attribution_coverage:coverage};
 let calls=0;const run=()=>loadHistory({...target,chain:'solana'},'fixture-key',async()=>{calls++;return Response.json(reply)},true);
 const result=await run();assert.equal(result.status,'READY');assert.equal(result.swap_attribution.records.length,1);assert.equal(result.swap_attribution.synthetic_example,true);
 assert.equal(result.swap_attribution.records[0].initiating_signer,row.initiating_signer);assert.equal(calls,1);
 reply.swaps.push({...sample,payload:{...sample.payload,direction:'BUY'}});
 const held=await run();assert.equal(held.status,'READY');assert.equal(held.swap_attribution.status,'EVIDENCE_HELD');
 assert.ok(held.swaps.every(x=>x.verification==='UNAVAILABLE'));assert.deepEqual(held.swap_attribution.records,[]);assert.equal(held.swap_attribution.observed_signer_count,null);
 reply.pool_address='11111111111111111111111111111111';
 await assert.rejects(run,/Invalid on-chain history identity/);
});
test('historical Whale Pad decoder amounts retain exact raw vault movement; malformed or conflicting flow held',async()=>{
 const other='So11111111111111111111111111111111111111112';
 const payload={slot:row.slot,block_time_utc:'2026-11-13T12:04:19+00:00',direction:'SELL',initiating_signer:row.initiating_signer,outer_index:3,inner_index:0,
  input_mint:target.address,output_mint:other,input_amount_raw:'492719579834',output_amount_raw:'9463056',vault_balance_history:[
   {address:'Fz7JU32xWTw7mZ8D8ZfskyDmQKRgLVpmdwokDHQQPK8x',mint:target.address,before_raw:'953518495721333',after_raw:'954011215301167'},
   {address:'2ToEUdo84o5p4iMq2ogsLRq197bzrdPkCv7q189LqpPn',mint:other,before_raw:'19156190893',after_raw:'19146727837'}]};
 const sample={kind:'pool_swaps',chain:'solana',token_address:target.address,pool_address:target.pool,reference:row.signature,verification:'VERIFIED',observed_at_utc:'2026-11-13T12:05:00Z',source:row.source,payload};
 const reply={chain:'solana',token_address:target.address,pool_address:target.pool,holder_observations:[],reserves:[],swaps:[sample,sample],swap_attribution_coverage:coverage};
 const run=()=>loadHistory({...target,chain:'solana'},'fixture-key',async()=>Response.json(reply),true);
 const result=await run();assert.equal(result.swap_attribution.records.length,1);
 assert.equal(result.swap_attribution.records[0].flow.input_amount_raw,'492719579834');assert.equal(result.swap_attribution.records[0].flow.output_amount_raw,'9463056');
 sample.payload.vault_balance_history[1].after_raw='19146727838';
 assert.equal((await run()).swap_attribution.records[0].flow,null);
 sample.payload.vault_balance_history[1].after_raw='19146727837';
 reply.swaps[1]=structuredClone(sample);reply.swaps[1].payload.output_amount_raw='9463057';reply.swaps[1].payload.vault_balance_history[1].after_raw='19146727836';
 assert.equal((await run()).swap_attribution.status,'EVIDENCE_HELD');
});
