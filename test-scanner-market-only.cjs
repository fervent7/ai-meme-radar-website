'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scannerMarketOnly}=require('./scanner-market-only.cjs');
const http=require('node:http');
const origin='https://public.invalid',key='s'.repeat(40),endpoint='https://engine.invalid/api/research/public-market';
test('anonymous market route strips credentials, denies private routes and preserves backoff',async t=>{
 let requests=0,sent;
 const address='A'.repeat(32);
 const handler=scannerMarketOnly({origin,key,endpoint,request:async(url,options)=>{
  requests++;sent={url,options};
  return Response.json({status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',identity:{chain:'solana',token:address,pool:'B'.repeat(32)},
   source:'DexScreener token-pairs API',observed_at_utc:new Date(Date.now()-1000).toISOString(),
   token:{symbol:'F',name:'Fixture'},market:{liquidity_usd:0},security_clearance:false,pvi_status:'NOT_ISSUED',
   transaction_authorized:false,notification_enabled:false,private:'forbidden'});
 }});
 const server=http.createServer(handler);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const path='/api/public/market?chain=auto&address='+address;
 const hit=(url,headers={})=>new Promise((resolve,reject)=>{
  const req=http.get({hostname:'127.0.0.1',port:server.address().port,path:url,headers:{
    host:'public.invalid','x-radar-public-market':'1',...headers}},res=>{
    let text='';res.on('data',data=>text+=data);res.on('end',()=>resolve({code:res.statusCode,text,headers:res.headers}));
  });req.on('error',reject);
 });
 for(const route of ['/api/radar/intelligence','/api/research/holder-history','/api/billing/account','/config.js','/../api/public/market'])
  assert.equal((await hit(route)).code,404);
 assert.equal((await hit(path,{origin:'https://foreign.invalid'})).code,403);
 assert.equal((await hit(path,{authorization:'Basic fixture'})).code,400);
 assert.equal(requests,0);
 const result=await hit(path,{cookie:'secret=never-forward'});
 assert.equal(result.code,200);assert.equal(JSON.parse(result.text).market.liquidity_usd,0);
 assert.equal(result.headers['cache-control'],'no-store');assert.doesNotMatch(result.text,/forbidden|never-forward/);
 assert.equal(sent.url.origin,'https://engine.invalid');
 assert.equal(sent.options.headers['X-Radar-Public-Market-Key'],key);
 assert.doesNotMatch(JSON.stringify(sent.options.headers),/never-forward/);
 assert.equal((await hit(path.replace(address,'C'.repeat(32)))).code,429);assert.equal(requests,1);
});
test('release adapter rejects a review or TEST engine',()=>{
 for(const host of ['engine-test.invalid','review.invalid','localhost','127.0.0.1','[::1]','db.internal','engine.local','engine.invalid.'])assert.throws(()=>scannerMarketOnly({
  origin,key,endpoint:'https://'+host+'/api/research/public-market'}));
});
test('standalone scanner boots in isolation and never mounts research or billing',async t=>{
 const {service}=require('./scanner-service.cjs');
 const env={RADAR_SCANNER_ENABLED:'1',RADAR_SCANNER_ORIGIN:origin,RADAR_SCANNER_ENDPOINT:endpoint,RADAR_SCANNER_KEY:key};
 for(const extra of [{RADAR_SCANNER_ENABLED:'0'},{RADAR_SANDBOX_ISSUER:'fixture'},{RADAR_PUBLIC_MARKET_BUDGET_DATABASE_URL:'fixture'},{BIRDEYE_API_KEY:'fixture'},{TELEGRAM_BOT_TOKEN:'fixture'},{ALCHEMY_API_KEY:'fixture'},{BSC_RPC_URL:'fixture'},{DATABASE_URL:'fixture'},{STRIPE_SECRET_KEY:'fixture'},{RADAR_TEST_ACCESS_KEY:'fixture'}])
  assert.throws(()=>service({...env,...extra}),/DEDICATED/);
 let calls=0;
 const server=service(env,async()=>{calls++;return Response.json({status:'NO_INDEXED_POOL'},{status:404});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const hit=path=>new Promise((resolve,reject)=>{
  http.get({host:'127.0.0.1',port:server.address().port,path,headers:{Host:'public.invalid','X-Radar-Public-Market':'1'}},r=>{
   r.resume();resolve(r.statusCode);
  }).on('error',reject);
 });
 for(const path of ['/api/billing/account','/api/radar/intelligence','/config.js'])assert.equal(await hit(path),404);
 assert.equal(calls,0);
 assert.equal(await hit('/api/public/market?chain=auto&address='+'A'.repeat(32)),404);
 assert.equal(calls,1);
});
