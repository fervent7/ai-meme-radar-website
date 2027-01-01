'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events');
const portal=require('./developer-portal.js'),{testServer}=require('./website-test-server.cjs');
const scope={chain:'bsc',address:'0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82',pool:'0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1'};
const row={observed_at_utc:'2026-11-12T12:00:00Z',market_source:'DexScreener token-pairs API',liquidity_usd:100,volume_5m_usd:0,holder_count:null,holder_observed_at_utc:null};
test('developer requests bind explicit chain token and pool and cannot become arbitrary URLs',()=>{
 assert.equal(portal.path(scope),'/api/radar/history?'+new URLSearchParams(scope));
 assert.notEqual(portal.path(scope),portal.path({...scope,chain:'base'}));
 for(const field of ['chain','address','pool'])assert.throws(()=>portal.path({...scope,[field]:'https://example.invalid/secret'}));
 const sol={chain:'solana',address:'A'.repeat(32),pool:'B'.repeat(32)};assert.deepEqual(portal.target(sol.chain,sol.address,sol.pool),sol);
});
test('response inspection preserves zero unknown and separate clocks while discarding arbitrary detail',()=>{
 const result=portal.project({status:'READY',observations:[{...row,password:'never-show'}],diagnostic:{private:'never-show'}},scope);
 assert.equal(result.observations[0].volume_5m_usd,0);assert.equal(result.observations[0].holder_count,null);assert.equal(result.observations[0].observed_at_utc,row.observed_at_utc);
 assert.equal(JSON.stringify(result).includes('never-show'),false);assert.equal(result.transaction_authorized,false);
 assert.throws(()=>portal.project({status:'EMPTY',observations:[row]},scope));
 assert.throws(()=>portal.project({status:'READY',observations:Array(25).fill(row)},scope));
 assert.throws(()=>portal.project({status:'READY',observations:[{...row,observed_at_utc:'invalid'}]},scope));
 assert.equal(portal.project({status:'EVIDENCE_HELD',observations:[]},scope).observations.length,0);
 const missing=portal.project({status:'READY',observations:[{...row,market_source:'unknown',holder_count:75}]},scope).observations[0];assert.equal(missing.liquidity_usd,null);assert.equal(missing.holder_count,null);
});
test('bounded reader rejects oversized and malformed JSON without returning partial evidence',async()=>{
 await assert.rejects(portal.read(new Response('x'.repeat(131073))));await assert.rejects(portal.read(new Response('{bad')));
});
test('portal serves behind existing auth and explicit saved request uses actual normalized gateway',async t=>{
 let calls=0;const server=testServer({password:'fixture-only',radarKey:'server-only-fixture',request:async(url)=>{
  calls++;assert.equal(url.pathname,'/api/research/risk-history');assert.equal(url.searchParams.get('chain'),'bsc');
  return Response.json({chain:scope.chain,contract_address:scope.address,pools:[{pool_address:scope.pool,observations:[{...row,chain:scope.chain,contract_address:scope.address,pool_address:scope.pool,source:row.market_source,holder_status:'UNAVAILABLE'}]}]});
 }});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
 const origin='http://127.0.0.1:'+server.address().port,headers={authorization:'Basic '+Buffer.from('reviewer:fixture-only').toString('base64')};
 assert.equal((await fetch(origin+'/developers.html')).status,401);assert.equal(calls,0);
 const page=await fetch(origin+'/developers.html',{headers});assert.equal(page.status,200);assert.equal(calls,0);
 assert.equal((await fetch(origin+portal.path(scope))).status,401);assert.equal(calls,0);
 const response=await fetch(origin+portal.path(scope),{headers});assert.equal(response.status,200);const result=portal.project(await portal.read(response),scope);
 assert.equal(result.observations[0].volume_5m_usd,0);assert.equal(calls,1);
 assert.equal((await fetch(origin+portal.path(scope),{method:'POST',headers})).status,405);assert.equal(calls,1);
});
