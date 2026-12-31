import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from './scanner-edge.mjs';
const origin='https://public.invalid',address='A'.repeat(32);
const env={RADAR_SCANNER_ENABLED:'1',RADAR_SCANNER_ORIGIN:origin,RADAR_SCANNER_ENDPOINT:'https://market.invalid/api/research/public-market',RADAR_SCANNER_KEY:'s'.repeat(48)};
const route='/api/public/market?chain=auto&address='+address;
function check(path=route,headers={},method='GET'){
 return new Request(origin+path,{method,headers:{'X-Radar-Public-Market':'1',...headers}});
}
test('edge denies private paths, wrong host, credentialed requests and mixed bindings',async()=>{
 let calls=0;
 for(const [req,settings,code] of [[check('/api/billing/account'),env,404],[check(route,{},'POST'),env,405],
   [check(route,{authorization:'Basic fixture'}),env,400],[check(route,{origin:'https://other.invalid'}),env,403],
   [check(),{...env,RADAR_SCANNER_ORIGIN:'https://wrong.invalid'},503],[check(),{...env,BIRDEYE_API_KEY:'fixture'},503],
   [check(route+'&chain=bsc'),env,400]]){
   assert.equal((await serve(req,settings,()=>{calls++;})).status,code);
 }
 assert.equal(calls,0);
});
test('edge scopes upstream, filters responses and preserves backend retry instructions',async()=>{
 let count=0;
 const read=async(url,options)=>{
  count++;
  assert.equal(url.origin,'https://market.invalid');
  assert.equal(url.searchParams.get('chain'),'solana');
  assert.equal(options.redirect,'manual');
  assert.equal(options.headers['X-Radar-Public-Market-Key'],env.RADAR_SCANNER_KEY);
  assert.doesNotMatch(JSON.stringify(options.headers),/do-not-forward/);
  if(count===1)return new Response('',{status:429,headers:{'Retry-After':'91'}});
  return Response.json({status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',identity:{chain:'solana',token:address,pool:'B'.repeat(32)},
   source:'DexScreener token-pairs API',observed_at_utc:new Date(Date.now()-1000).toISOString(),
   token:{symbol:'F',name:'Fixture'},market:{liquidity_usd:0},security_clearance:false,pvi_status:'NOT_ISSUED',
   transaction_authorized:false,notification_enabled:false,extra:'do-not-forward'});
 };
 const first=await serve(check(route,{cookie:'do-not-forward'}),env,read);
 assert.equal(first.status,429);assert.equal(first.headers.get('retry-after'),'91');
 const next=await serve(check(),env,read);
 assert.equal(next.status,200);assert.equal(next.headers.get('cache-control'),'no-store');
 assert.doesNotMatch(await next.text(),/do-not-forward/);
});
test('edge refuses redirected market requests without a second send',async()=>{
 let calls=0;
 const reply=await serve(check(),env,async(url,options)=>{
  calls++;assert.equal(options.redirect,'manual');
  return Response.redirect('https://unexpected.invalid/',307);
 });
 assert.equal(calls,1);assert.equal(reply.status,503);assert.equal(reply.headers.get('location'),null);
});
test('isolated preview permits the isolated market backend only on approved origins',async()=>{
 const stage='https://scanner-review.aimemeradar.com';
 const endpoint='https://radar-market-staging.onrender.com/api/research/public-market';
 let calls=0;
 for(const [host,target,status] of [[stage,endpoint,429],['https://www.aimemeradar.com',endpoint,429],['https://other.aimemeradar.com',endpoint,503],
  [stage,endpoint.replace('market-staging','other-staging'),503],[stage,endpoint+'?extra',503]]){
  const res=await serve(new Request(host+route,{headers:{'X-Radar-Public-Market':'1'}}),
   {...env,RADAR_SCANNER_ORIGIN:host,RADAR_SCANNER_ENDPOINT:target},async url=>{
    calls++;assert.equal(new URL(url).hostname,'radar-market-staging.onrender.com');
    return new Response('',{status:429,headers:{'Retry-After':'30'}});
   });
  assert.equal(res.status,status);
 }
 assert.equal(calls,2);
});
