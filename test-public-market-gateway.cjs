'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createPublicMarketGateway}=require('./public-market-gateway.cjs');
const A='A'.repeat(32),B='B'.repeat(32),C='C'.repeat(32),KEY='s'.repeat(40);
const start=Date.parse('2026-12-27T10:00:00Z');
function fixture(){
 let calls=0,now=start,mode='ok';
 let data={status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',identity:{chain:'solana',token:A,pool:B},source:'DexScreener token-pairs API',observed_at_utc:new Date(start).toISOString(),
 token:{name:'Sample',symbol:'S'},market:{liquidity_usd:0,volume_5m_usd:null,price_usd:.01,buys_5m:3,sells_5m:0},security_clearance:false,pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false,private:'forbidden'};
 const handler=createPublicMarketGateway({endpoint:'https://isolated.example/api/research/public-market',key:KEY,clock:()=>now,request:async(u,o)=>{
  calls++;assert.equal(u.pathname,'/api/research/public-market');assert.equal(o.headers['X-Radar-Public-Market-Key'],KEY);assert.equal(o.redirect,'error');
  if(mode==='rate')return new Response('',{status:429,headers:{'Retry-After':'90'}});
  if(mode==='missing')return new Response(JSON.stringify({status:'NO_INDEXED_POOL'}),{status:404});
  if(mode==='disabled')return new Response(JSON.stringify({status:'NOT_AVAILABLE'}),{status:404});
  return new Response(JSON.stringify(data));
 }});
 const hit=(address=A,headers={'x-radar-public-market':'1'},method='GET',query)=>handler({method,headers},{},new URL('http://local/api/public/market?'+(query??'chain=solana&address='+address)),(code,body,h)=>({code,body,h}));
 return {hit,data,setTime:v=>now=start+v,setMode:v=>mode=v,calls:()=>calls};
}
test('exact source projection, no private fields, zero stays zero',async()=>{const f=fixture(),r=await f.hit();assert.equal(r.code,200);assert.equal(r.body.market.liquidity_usd,0);assert.equal(r.body.market.volume_5m_usd,null);assert.equal(r.body.private,undefined);assert.equal(r.body.pvi_status,'NOT_ISSUED');});
test('cache coalesces and enforces global distinct-target spacing',async()=>{const f=fixture();await Promise.all([f.hit(),f.hit()]);assert.equal(f.calls(),1);assert.equal((await f.hit()).body.response_mode,'CACHED');assert.equal((await f.hit(C)).code,429);});
test('invalid inputs do not reach engine',async()=>{const f=fixture();assert.equal((await f.hit('bad')).code,400);assert.equal((await f.hit(A,{})).code,403);assert.equal((await f.hit(A,{'x-radar-public-market':'1','sec-fetch-site':'cross-site'})).code,403);assert.equal((await f.hit(A,{'x-radar-public-market':'1'},'POST')).code,405);assert.equal((await f.hit(A,{'x-radar-public-market':'1'},'GET','chain=solana&chain=bsc&address='+A)).code,400);assert.equal(f.calls(),0);});
test('stale or foreign observations fail closed',async()=>{const f=fixture();f.setTime(121000);assert.equal((await f.hit()).code,503);const g=fixture();g.data.identity.token=C;assert.equal((await g.hit()).code,503);});
test('distinguishes no pool from disabled upstream',async()=>{const f=fixture();f.setMode('missing');assert.equal((await f.hit()).code,404);const g=fixture();g.setMode('disabled');assert.equal((await g.hit()).code,503);});
test('provider cooldown does not trigger another call',async()=>{const f=fixture();f.setMode('rate');assert.equal((await f.hit()).h['Retry-After'],'90');f.setTime(31000);assert.equal((await f.hit(C)).code,429);assert.equal(f.calls(),1);});
test('requires scoped HTTPS engine endpoint and separate key configuration',()=>{assert.throws(()=>createPublicMarketGateway({endpoint:'http://example.test/api/research/public-market',key:KEY}));assert.throws(()=>createPublicMarketGateway({endpoint:'https://example.test/api/research/token-scan',key:KEY}));assert.throws(()=>createPublicMarketGateway({endpoint:'https://example.test/api/research/public-market',key:'short'}));});
test('automatic network detection validates indexed identity and returns only approved venue metadata',async()=>{
 const token='0x'+'1'.repeat(40),pool='0x'+'2'.repeat(40);
 const hit=f=>f.hit(token,undefined,'GET','chain=auto&address='+token);
 for(const chain of ['bsc','ethereum','base']){
  const f=fixture();
  Object.assign(f.data,{source:'DexScreener search API',identity:{chain,token,pool},response_mode:'CACHED',
   venue:{dex:'example',indexed_pairs:3,pool_created_at_ms:start-300000,private_value:'secret'}});
  const result=await hit(f);
  assert.equal(result.code,200);
  assert.equal(result.body.identity.chain,chain);
  assert.equal(result.body.response_mode,'CACHED');
  assert.deepEqual(result.body.venue,{dex:'example',indexed_pairs:3,pool_created_at_ms:start-300000});
 }
 const f=fixture();
 assert.equal((await hit(f)).code,503);
 assert.equal((await fixture().hit(A,undefined,'GET','chain=auto&address='+A)).code,200);
});
