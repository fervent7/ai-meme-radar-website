'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadHistory}=require('./radar-history.cjs'),{model,compare,units,percent,chartValues}=require('./reserve-history-workspace.js');
const fixture=require('./test-fixtures/reserve-gateway-v1.json'),target={chain:'solana',address:fixture.token_address,pool:fixture.pool_address};
const run=data=>loadHistory(target,'fixture-backend',async()=>Response.json(data),true);
test('synthetic actual Python reader -> authenticated gateway -> exact reserve comparison',async()=>{
 const out=await run(fixture),data=model(out);assert.equal(data.status,'SAVED');assert.equal(data.scope.synthetic_example,true);
 const result=compare(data,0,1);assert.equal(result.status,'SAVED_COMPARISON');assert.equal(result.elapsed_seconds,'60');
 const row=result.changes.find(r=>r.mint===target.address);assert.equal(row.delta_raw,'1');assert.equal(row.delta_units,'0.000001');assert.equal(row.percentage,'+<0.01%');assert.equal(row.baseline_raw,'9007199254740993');assert.equal(row.address,'D'.repeat(43));
 assert.equal(compare(data,1,2).changes[0].percentage,'-100% (rounded)');assert.equal(percent(0n,'1'),'0%');assert.equal(percent(1n,'0'),'Unavailable: zero baseline');assert.equal(units(-1n,9),'-0.000000001');assert.equal(units(0n,0),'0');
});
test('legacy records inspect amounts but cannot assert comparable vault/config identity',async()=>{
 const legacy=structuredClone(fixture);for(const r of legacy.reserves){delete r.payload.configuration;for(const v of r.payload.vaults)delete v.address;}
 const data=model(await run(legacy));assert.equal(data.status,'SAVED');assert.equal(compare(data,0,1).status,'UNAVAILABLE');assert.equal(data.rows[0].vaults[0].reserve_raw,'9007199254740993');
});
test('gross balance proves an upper bound and unavailable reserve rows remain explicit',async()=>{
 const good=await run(fixture);
 assert.equal(good.reserves[0].vaults[0].balance_raw,'9007199254741000');
 const corrupt=structuredClone(fixture);
 corrupt.reserves[1].payload.vaults[0].balance_raw='1';
 await assert.rejects(()=>run(corrupt),/Invalid reserve accounting/);
 const projected=structuredClone(fixture);
 Object.assign(projected.reserves[1],{verification:'UNAVAILABLE',reason:'RESERVE_AMOUNT_UNAVAILABLE',payload:null});
 delete projected.reserves[2].payload.vaults[0].balance_raw;
 const out=await run(projected);
 assert.equal(out.reserves[1].reason,'RESERVE_AMOUNT_UNAVAILABLE');
 assert.equal(out.reserves[2].vaults[0].balance_raw,null);
 const data=model(out);
 assert.equal(data.amountsWithheld,1);
 assert.equal(data.rows.length,2);
 const tampered=structuredClone(good);
 tampered.reserves[0].vaults[0].balance_raw='1';
 assert.equal(model(tampered).status,'HELD');
});
test('outer identity and malformed claimed vault/configuration fail closed at gateway',async()=>{
 for(const change of [x=>x.pool_address='C'.repeat(43),x=>x.reserves[0].pool_address='C'.repeat(43),x=>x.reserves[0].payload.configuration='0'.repeat(43),x=>x.reserves[0].payload.vaults[0].address='0'.repeat(43),x=>x.reserves[0].payload.vaults[1].address=x.reserves[0].payload.vaults[0].address,x=>x.reserves[0].payload.vaults[0].reserve_raw=9007199254740992]){
  const data=structuredClone(fixture);change(data);await assert.rejects(()=>run(data));
 }
});
test('source, configuration, mint decimals, vault, reverse and equal comparisons held',async()=>{
 const base=await run(fixture);
 for(const change of [x=>x.reserves[1].source='https://other.invalid',x=>x.reserves[1].configuration='F'.repeat(43),x=>x.reserves[1].vaults[0].decimals=5,x=>x.reserves[1].vaults[0].address='F'.repeat(43),x=>x.reserves[1].block_time_utc=x.reserves[0].block_time_utc,x=>x.reserves[1].observed_at_utc='2026-12-01T10:00:00Z']){
  const out=structuredClone(base);change(out);assert.equal(compare(model(out),0,1).status,'HELD');
 }
 const data=model(base);assert.equal(compare(data,1,0).status,'HELD');assert.equal(compare(data,1,1).status,'HELD');
});
test('invalid/future clocks, conflicting slots and incomplete data do not draw plausible charts',async()=>{
 const base=await run(fixture);
 for(const change of [x=>x.reserves[1].block_time_utc='2026-02-30T10:00:00Z',x=>x.reserves[1].observed_at_utc='2099-12-01T10:00:00Z',x=>x.reserves[1].slot=x.reserves[0].slot,x=>x.reserves[1].vaults.pop(),x=>x.reserves[0].vaults[0].reserve_raw=null]){
  const out=structuredClone(base);change(out);assert.equal(model(out).status,'HELD');
 }
 const empty=structuredClone(base);empty.reserves=[];assert.equal(model(empty).status,'UNAVAILABLE');const missing=structuredClone(base);missing.reserves[1]={verification:'UNAVAILABLE'};assert.equal(model(missing).omitted,1);
});

test('chart does not normalize different decimals or silently join different sources/vaults',async()=>{
 const base=await run(fixture);base.reserves[1].vaults[0].decimals=5;
 const data=model(base);assert.equal(chartValues(data,target.address,0)[1],null);assert.equal(chartValues(data,target.address,0)[2].reserve_raw,'0');
});
