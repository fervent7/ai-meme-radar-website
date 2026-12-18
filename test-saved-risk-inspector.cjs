'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{findings}=require('./saved-risk-inspector.js');
test('risk inspection retains source time and zero without inferring security from reported liquidity',()=>{
 const rows=findings({observations:[{market_source:'DexScreener token-pairs API',observed_at_utc:'2026-11-12T12:00:00Z',liquidity_usd:0,holder_count:75}]});
 assert.equal(rows[0].status,'REPORTED');assert.equal(rows[0].records[0].value,0);assert.equal(rows[0].records[0].time,'2026-11-12T12:00:00Z');
 for(const row of rows.slice(1)){assert.equal(row.status,'UNAVAILABLE');assert.deepEqual(row.records,[]);}
});
test('missing invalid and unattributed saved data cannot become risk evidence or a safety score',()=>{
 for(const observations of [undefined,[],[{liquidity_usd:0}], [{market_source:'DexScreener token-pairs API',liquidity_usd:-1,observed_at_utc:'2026-11-12T12:00:00Z'}]]){
  const rows=findings({observations});assert.ok(rows.every(x=>x.status==='UNAVAILABLE'));assert.equal(rows.some(x=>'score' in x),false);
 }
});
