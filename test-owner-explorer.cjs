'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {tokenUnits,outsidePool,outsideShare,utc}=require('./holder-distribution.js');
test('exact mint scale preserves u64 balances, missing precision and UTC',()=>{
 assert.equal(tokenUnits('18446744073709551615',9),'18,446,744,073.709551615');
 assert.equal(tokenUnits('1',6),'0.000001');
 assert.equal(tokenUnits('100',0),'100');
 for(const d of [null,undefined,-1,256,1.5])assert.equal(tokenUnits('1',d),'Raw only');
 assert.equal(utc('2026-12-20T10:43:35+01:00'),'2026-12-20 09:43:35 UTC');
});
test('only classified pool balances leave the secondary denominator',()=>{
 const data={total_supply_raw:'110000',totals:{liquidity_pool:'100000',unknown:'10000'}};
 const denominator=outsidePool(data);
 assert.equal(denominator,'10000');
 assert.equal(outsideShare({kind:'unknown',balance_raw:'4477'},denominator),'44.77% (rounded)');
 assert.equal(outsideShare({kind:'liquidity_pool'},denominator),'Excluded pool');
 for(const pool of [undefined,'0','110000'])assert.equal(outsidePool({...data,totals:{liquidity_pool:pool}}),null);
});
