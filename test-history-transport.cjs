'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events');
const {createHistoryTransport}=require('./history-transport.cjs');
const {testServer}=require('./website-test-server.cjs'),{readTarget}=require('./radar-history.cjs');
const assetAddress='0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82',pool='0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1',other='0x'+'b'.repeat(40);
function fixture(){return {chain:'bsc',contract_address:assetAddress,pools:[pool,other].map((p,i)=>({pool_address:p,observations:[{chain:'bsc',contract_address:assetAddress,pool_address:p,source:'DexScreener token-pairs API',observed_at_utc:'2026-11-12T12:00:00Z',holder_status:'UNAVAILABLE',liquidity_usd:i?200:100,volume_5m_usd:0}]}))};}
const auth={Authorization:'Basic '+Buffer.from('reviewer:fixture-only').toString('base64')};
async function start(t,request){const server=testServer({password:'fixture-only',radarKey:'server-fixture',request});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));return 'http://127.0.0.1:'+server.address().port;}
test('correct screenshot identity accepted; truncated handoff pool is rejected without padding',()=>{
 assert.equal(pool.length,42);assert.ok(readTarget(new URLSearchParams({chain:'bsc',address:assetAddress,pool})));
 assert.equal(readTarget(new URLSearchParams({chain:'bsc',address:assetAddress,pool:'0x7f51c8aa6b0599abd16674e2b17fec7a9f674a1'})),null);
});
test('catalog and two exact pools share one bounded backend read, without market requests',async t=>{
 let calls=0;const origin=await start(t,async(url,opts)=>{calls++;assert.equal(url.pathname,'/api/research/risk-history');assert.equal(url.searchParams.get('address'),assetAddress);return Response.json(fixture(),{headers:{'X-Radar-History-Origin':'APPLICATION_SAVED_HISTORY','X-Radar-Request-Id':opts.headers['X-Radar-Request-Id'],'X-Radar-Backend-Revision':'a'.repeat(40)}});});
 const index='/api/radar/history-pools?'+new URLSearchParams({chain:'bsc',address:assetAddress});
 assert.equal((await fetch(origin+index)).status,401);assert.equal(calls,0);
 const catalog=await(await fetch(origin+index,{headers:auth})).json();assert.equal(catalog.pools.length,2);assert.equal(catalog.diagnostic.origin,'RADAR_APPLICATION');assert.equal(catalog.diagnostic.backend_revision,'a'.repeat(40));
 const results=await Promise.all([pool,other].map(async p=>(await fetch(origin+'/api/radar/history?'+new URLSearchParams({chain:'bsc',address:assetAddress,pool:p}),{headers:auth})).json()));
 assert.equal(calls,1);assert.equal(results[0].observations[0].liquidity_usd,100);assert.equal(results[1].observations[0].liquidity_usd,200);
 assert.equal(results[0].observations[0].observed_at_utc,'2026-11-12T12:00:00Z');
 const absent=await(await fetch(origin+'/api/radar/history?'+new URLSearchParams({chain:'bsc',address:assetAddress,pool:'0x'+'c'.repeat(40)}),{headers:auth})).json();assert.equal(absent.status,'EMPTY');
});
test('singleflight, shared 429 cooldown, original Retry-After and attribution stay distinct',async()=>{
 let now=0,calls=0,release;const wait=new Promise(resolve=>release=resolve);
 const shared=createHistoryTransport({clock:()=>now,request:async()=>{calls++;await wait;return new Response('',{status:429,headers:{'Retry-After':'40'}});}});
 const options={headers:{'X-Radar-Test-Key':'fixture'},signal:AbortSignal.timeout(1000)},url='https://ai-meme-radar-verify-test.onrender.com/api/research/risk-history?chain=bsc&address='+assetAddress;
 const a=shared(url,options),b=shared(url,options);release();const [x,y]=await Promise.all([a,b]);assert.equal(calls,1);assert.equal(x.status,429);assert.equal(y.headers.get('Retry-After'),'40');assert.equal(x.headers.get('X-Radar-History-Hop'),'UPSTREAM_UNATTRIBUTED');
 now=1000;const held=await shared(url+'&different=target',options);assert.equal(held.headers.get('X-Radar-History-Hop'),'GATEWAY_COOLDOWN');assert.equal(held.headers.get('Retry-After'),'39');assert.equal(calls,1);
 now=40000;await shared(url,options);assert.equal(calls,2);
});
test('wrong identity and duplicate saved pool rows cannot become empty or ready',async t=>{
 for(const mutate of [d=>d.contract_address='0x'+'d'.repeat(40),d=>d.pools.push(d.pools[0])]){
  const data=fixture();mutate(data);const origin=await start(t,async()=>Response.json(data));
  const response=await fetch(origin+'/api/radar/history-pools?'+new URLSearchParams({chain:'bsc',address:assetAddress}),{headers:auth});assert.equal(response.status,503);assert.equal((await response.json()).status,'UNAVAILABLE');
 }
});
