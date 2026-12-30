const {Miniflare}=require('miniflare');
const assert=require('node:assert/strict');
const origin='https://public.invalid',address='A'.repeat(32);
let calls=0;
const mf=new Miniflare({modules:true,scriptPath:'build/scanner-edge.js',compatibilityDate:'2025-11-01',compatibilityFlags:['nodejs_compat'],
 bindings:{RADAR_SCANNER_ENABLED:'1',RADAR_SCANNER_ORIGIN:origin,RADAR_SCANNER_ENDPOINT:'https://market.invalid/api/research/public-market',RADAR_SCANNER_KEY:'s'.repeat(48)},
 outboundService:async request=>{
  calls++;
  assert.equal(new URL(request.url).hostname,'market.invalid');
  assert.equal(request.headers.get('cookie'),null);
  if(calls===1)return Response.json({status:'RETRY_LATER'},{status:429,headers:{'retry-after':'91'}});
  return Response.json({status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',identity:{chain:'solana',token:address,pool:'B'.repeat(32)},
   source:'DexScreener token-pairs API',observed_at_utc:new Date(Date.now()-1000).toISOString(),
   token:{symbol:'F',name:'Fixture'},market:{liquidity_usd:0},security_clearance:false,pvi_status:'NOT_ISSUED',
   transaction_authorized:false,notification_enabled:false,extra:'forbidden'});
 }});
(async()=>{
 const hit=path=>mf.dispatchFetch(origin+path,{headers:{cookie:'secret','X-Radar-Public-Market':'1'}});
 assert.equal((await hit('/api/billing/account')).status,404);
 const url='/api/public/market?chain=auto&address='+address;
 const first=await hit(url);
 console.log('backoff',first.status,first.headers.get('retry-after'));
 assert.equal(first.status,429);assert.equal(first.headers.get('retry-after'),'91');
 const second=await hit(url);assert.equal(second.status,200);
 const data=await second.json();assert.equal(data.extra,undefined);assert.equal(data.market.liquidity_usd,0);
 console.log('workerd PASS private denial, backoff, sanitization and zero preservation',calls);
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>mf.dispose());
