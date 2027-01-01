'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {tokenUnits,outsidePool,outsideShare,utc,validateSnapshot,finalizedSummary}=require('./holder-distribution.js');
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

test('largest owner share uses the reconciled total supply for each snapshot',()=>{
 for(const [largest,other,expected] of [['75','25','75.00%'],['60','40','60.00%']]){
  const owner_distribution=validateSnapshot({schema_version:1,encoding:'u64-decimal-strings-v1',balances:[
   {owner:'1'.repeat(32),balance_raw:other},{owner:'So11111111111111111111111111111111111111112',balance_raw:largest}
  ]},'100',2,'100');
  const summary=finalizedSummary([{verification:'VERIFIED',slot:10,holder_count:2,owner_distribution}]);
  assert.equal(parseFloat(summary.largest),parseFloat(expected));
  assert.equal(summary.supply,'100');
 }
});

test('mint-scoped gateway supplies the reconciled largest owner to the V4 summary',async()=>{
 const {loadHistory}=require('./radar-history.cjs');
 const fixture=require('./test-fixtures/owner-balance-gateway-v1.json');
 for(const mint of [fixture.token_address,'So11111111111111111111111111111111111111112']){
  const data=structuredClone(fixture);
  delete data.pool_address;
  data.token_address=mint;
  data.holder_observations[0].token_address=mint;
  const target={chain:'solana',address:mint};
  const result=await loadHistory(target,'fixture-test-key',async (url,options)=>{
   assert.equal(url.pathname,'/api/research/holder-history');
   assert.equal(url.searchParams.get('address'),mint);
   assert.equal(url.searchParams.has('pool'),false);
   assert.equal(options.headers['X-Radar-Test-Key'],'fixture-test-key');
   return Response.json(data);
  },true);
  assert.equal(result.status,'READY');
  assert.equal(result.token_address,mint);
  const summary=finalizedSummary(result.holders);
  assert.equal(summary.supply,data.holder_observations[0].payload.total_supply_raw);
  assert.equal(parseFloat(summary.largest),100);
 }
});
