'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {UPSTREAM,projectSnapshot,createSnapshotLoader}=require('./radar-snapshot.cjs');
const now=Date.parse('2026-11-29T11:00:00Z');
const sample=()=>({status:'READY',tokens:[{chain:'bsc',address:'0x'+'a'.repeat(40),symbol:'TEST',name:'Test',liquidity_usd:999,holder_count:75,safety_status:'PASS'}],scan_completed_at_utc:new Date(now-10000).toISOString(),stale_after_seconds:45,stale:false});
test('project preserves original clock and never promotes token metrics or verification',()=>{
 const out=projectSnapshot(sample(),now);assert.equal(out.scan_age_seconds,10);assert.equal(out.tokens[0].liquidity_usd,null);
 assert.equal(out.tokens[0].safety_status,'UNVERIFIED');assert.equal(out.transaction_authorized,false);
 assert.equal(projectSnapshot(sample(),now+40000).status,'STALE');
 for(const change of [{scan_completed_at_utc:new Date(now+1).toISOString()},{stale_after_seconds:0},{stale_after_seconds:true}])assert.throws(()=>projectSnapshot({...sample(),...change},now));
});
test('concurrent loads coalesce; cached age is recomputed, not refreshed',async()=>{
 let calls=0,time=now,release;const wait=new Promise(resolve=>{release=resolve;});
 const load=createSnapshotLoader({clock:()=>time,request:async(url,options)=>{calls++;assert.equal(url,UPSTREAM);assert.equal(options.redirect,'manual');await wait;return Response.json(sample());}});
 const a=load('fixture-only'),b=load('fixture-only');release();assert.deepEqual(await a,await b);assert.equal(calls,1);
 time+=2000;assert.equal((await load('fixture-only')).scan_age_seconds,12);assert.equal(calls,1);
});
test('429 Retry-After cooldown prevents repeated requests; auth and missing routes remain distinct',async()=>{
 let calls=0,time=now;const load=createSnapshotLoader({clock:()=>time,request:async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'40'}});}});
 assert.equal((await load('fixture-only')).retry_after_seconds,40);assert.equal((await load('fixture-only')).status,'RETRY_LATER');assert.equal(calls,1);
 for(const [status,result] of [[401,'BACKEND_AUTH_REQUIRED'],[404,'BACKEND_ROUTE_UNAVAILABLE']]){
  const route=createSnapshotLoader({request:async()=>new Response('',{status})});assert.equal((await route('fixture-only')).status,result);
 }
});
test('malformed, oversized and transport failures never expose source content or keys',async()=>{
 for(const response of ['not json','x'.repeat(262145)]){
  const load=createSnapshotLoader({request:async()=>new Response(response)});assert.equal((await load('fixture-only')).status,'INVALID_OR_UNAVAILABLE_SNAPSHOT');
 }
 const load=createSnapshotLoader({request:async()=>{throw Error('private URL credential');}});const out=await load('fixture-only');assert.ok(!JSON.stringify(out).includes('private'));
});
test('profile supplement runs only on EMPTY, coalesces, drops provider fields, never sends engine credentials',async()=>{
 const {profileFallback}=require('./radar-snapshot.cjs');
 let calls=0,time=now;
 const empty={status:'EMPTY',tokens:[]};
 const supplement=profileFallback({clock:()=>time,request:async(url,options)=>{
  calls++;
  assert.equal(url,'https://api.dexscreener.com/token-profiles/latest/v1');
  assert.deepEqual(options.headers,{Accept:'application/json'});
  assert.equal(options.redirect,'error');
  const profile={chainId:'base',tokenAddress:'0x'+'b'.repeat(40),description:'unsafe',liquidity_usd:500};
  if(calls===2)return new Response('',{status:429,headers:{'Retry-After':'600'}});
  return Response.json([profile,profile,{...profile,chainId:'unsupported'}]);
 }});
 for(const status of ['READY','STALE','UNAVAILABLE','DEGRADED','RETRY_LATER'])assert.equal((await supplement({status})).status,status);
 assert.equal(calls,0);
 const [a,b]=await Promise.all([supplement(empty),supplement(empty)]);
 assert.equal(calls,1);assert.deepEqual(a,b);assert.equal(a.tokens.length,1);
 assert.equal(a.tokens[0].liquidity_usd,null);assert.equal(a.tokens[0].safety_status,'UNVERIFIED');
 assert.equal(a.source,'DEXSCREENER_PROFILE_METADATA_ONLY');assert.ok(!JSON.stringify(a).includes('unsafe'));
 time+=120001;assert.equal(await supplement(empty),empty);
 time+=300000;assert.equal(await supplement(empty),empty);assert.equal(calls,2);
});
