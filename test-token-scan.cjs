'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {once}=require('node:events');
const {testServer}=require('./website-test-server.cjs');
const {projectScan}=require('./token-scan.cjs');
const {formatTime,formatDuration}=require('./terminal-evidence.js');
const address='A'.repeat(43),pool='B'.repeat(43),target={chain:'solana',address};
function fixture(now=Date.now()){
 return {status:'MARKET_ONLY',chain:target.chain,contract_address:address,token:{symbol:'FIXTURE',name:'Synthetic fixture'},pool:{address:pool},
  source:'DexScreener token-pairs API',observed_at_utc:new Date(now).toISOString(),market:{liquidity_usd:5000,volume_5m_usd:20,buys_5m:2,sells_5m:0},
  verification:{holder_status:'INCOMPLETE',holder_count:null},risk_monitor:{storage_error:null,history_persistence:'SUPABASE_POSTGRESQL'},
  scan_scope:'USER_REQUESTED_BOUNDED_RESEARCH',notification_enabled:false,transaction_authorized:false,security_clearance:false,pvi_status:'NOT_ISSUED',
  research_alerts:{scope:'RESEARCH_ONLY',external_notifications_enabled:false,target:{chain:target.chain,token_address:address,pool_address:pool},categories:{QUALIFIED_ORGANIC_VOLUME:{decision:'UNVERIFIED'}}}};
}
test('fresh projection retains missing evidence, zero sells, original clock and negative real evaluator decision',()=>{
 const now=Date.now(),data=fixture(now),out=projectScan(data,target,now);
 assert.equal(out.market.sells_5m,0);assert.equal(out.holders.count,null);assert.equal(out.holders.growth_pct,null);
 assert.equal(out.unique_buyers,null);assert.equal(out.wallet_dna,'UNAVAILABLE');assert.equal(out.alert_preview.decision,'INSUFFICIENT_EVIDENCE');
 assert.equal(out.pvi_status,'NOT_ISSUED');assert.equal(out.observed_at_utc,data.observed_at_utc);
});
test('stale/future/wrong-pool/positive-alert claims are withheld',()=>{
 const now=Date.now();
 for(const change of [d=>d.observed_at_utc=new Date(now-121000).toISOString(),d=>d.observed_at_utc=new Date(now+1000).toISOString(),
  d=>d.pool.address='invalid',d=>d.contract_address='C'.repeat(43),d=>d.research_alerts.external_notifications_enabled=true,
  d=>d.research_alerts.categories.QUALIFIED_ORGANIC_VOLUME.decision='MATCHED']){
  const d=fixture(now);change(d);assert.throws(()=>projectScan(d,target,now));
 }
});
test('holder growth needs distinct original clocks and a fresh verified measurement',()=>{
 const now=Date.now(),d=fixture(now),last=new Date(now).toISOString(),first=new Date(now-60000).toISOString();
 d.verification={holder_status:'VERIFIED',holder_count:75,holder_source:'Helius getTokenAccounts',holder_observed_at_utc:last};
 d.risk_monitor.holder_growth_pct=0;d.risk_monitor.holder_trend={status:'UNCHANGED',first_holder_count:75,latest_holder_count:75,holder_source:'Helius getTokenAccounts',verified_observations:2,first_observed_at_utc:first,latest_observed_at_utc:last};
 assert.equal(projectScan(d,target,now).holders.growth_pct,0);
 d.risk_monitor.holder_trend.first_observed_at_utc=last;assert.equal(projectScan(d,target,now).holders.growth_pct,null);
 d.verification.holder_observed_at_utc=new Date(now-601000).toISOString();assert.equal(projectScan(d,target,now).holders.count,null);
});
test('gateway authenticates, rejects cross-origin scans, uses only fixed engine endpoint and coalesces replay',async()=>{
 let calls=0;
 const server=testServer({password:'website-fixture',radarKey:'backend-fixture',request:async(url,options)=>{
  calls++;assert.equal(new URL(url).pathname,'/api/research/token-scan');assert.equal(options.method,'POST');
  assert.equal(options.headers['X-Radar-Test-Key'],'backend-fixture');assert.deepEqual(JSON.parse(options.body),target);
  return Response.json(fixture(),{headers:{'X-Radar-Backend-Revision':'a'.repeat(40)}});
 }});server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 const headers={Authorization:'Basic '+Buffer.from('reviewer:website-fixture').toString('base64'),Origin:origin,'Content-Type':'application/json','X-Radar-Scan':'1'};
 const run=h=>fetch(origin+'/api/radar/token-scan',{method:'POST',headers:h,body:JSON.stringify(target)});
 try{
  assert.equal((await run({})).status,401);assert.equal(calls,0);
  assert.equal((await run({...headers,Origin:'https://outside.invalid'})).status,403);assert.equal(calls,0);
  assert.equal((await fetch(origin+'/api/radar/token-scan',{headers})).status,405);
  const responses=await Promise.all([run(headers),run(headers)]);for(const r of responses){assert.equal(r.status,200);const x=await r.json();assert.equal(x.backend_revision,'a'.repeat(40));assert.ok(!JSON.stringify(x).includes('backend-fixture'));}
  const cached=await run(headers);assert.equal((await cached.json()).gateway_response_mode,'CACHED');assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('readable UTC timestamps never require changing original evidence',()=>{
 assert.match(formatTime('2026-11-12T18:10:46.104810+00:00'),/12 Nov 2026.*18:10:46 UTC/);
});
module.exports={fixture,target,pool};
test('typed no-market results do not masquerade as an undeployed route',async()=>{
 const revision='b'.repeat(40);
 const cases=[
  [{status:'UNAVAILABLE',reason:'not_found'},404,'SCAN_MARKET_NOT_FOUND'],
  [{status:'NOT_AVAILABLE'},503,'BACKEND_SCAN_DISABLED'],
  [{detail:'Not Found'},503,'BACKEND_ROUTE_UNAVAILABLE'],
  [{status:'UNAVAILABLE',reason:'different'},503,'BACKEND_ROUTE_UNAVAILABLE'],
 ];
 let calls=0;
 const server=testServer({password:'website-fixture',radarKey:'backend-fixture',request:async()=>
  Response.json(cases[calls++][0],{status:404,headers:{'X-Radar-Backend-Revision':revision}})
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const headers={Authorization:'Basic '+Buffer.from('reviewer:website-fixture').toString('base64'),Origin:origin,'Content-Type':'application/json','X-Radar-Scan':'1'};
 try{
  for(const [index,[,code,status]]of cases.entries()){
   const response=await fetch(origin+'/api/radar/token-scan',{method:'POST',headers,body:JSON.stringify({chain:'solana',address:'ABCD'[index].repeat(43)})});
   assert.equal(response.status,code);
   assert.deepEqual(await response.json(),{status,backend_revision:revision});
  }
  assert.equal(calls,cases.length);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('elapsed observation comparisons use readable durations',()=>{
 assert.equal(formatDuration(495875.004865),'5 d 17 h');
 assert.equal(formatDuration(65.4),'1 min 5 s');
 assert.equal(formatDuration(-1),'Unavailable');
});

test('Trilly-shaped holder evidence preserves exact observations and distinguishes cached lookup',()=>{
 const now=Date.parse('2026-12-22T16:25:00Z'),d=fixture(now);
 d.verification={holder_status:'VERIFIED',holder_count:1359,holder_source:'Helius getTokenAccounts',holder_observed_at_utc:'2026-12-22T16:24:56.396152+00:00',holder_lookup_mode:'NEW'};
 d.risk_monitor.holder_growth_pct=0.97;
 d.risk_monitor.holder_trend={status:'INCREASING',first_holder_count:1346,latest_holder_count:1359,holder_source:d.verification.holder_source,verified_observations:2,first_observed_at_utc:'2026-12-22T16:13:03.605520+00:00',latest_observed_at_utc:'2026-12-22T16:24:56.396152Z',growth_count:13};
 const out=projectScan(d,target,now);
 assert.equal(out.holders.count,1359);
 assert.equal(out.holders.growth_pct,0.97);
 assert.equal(out.holders.lookup_mode,'NEW');
 assert.equal(out.holders.comparison.net_change,13);
 assert.equal(out.holders.comparison.verified_observations,2);
 assert.equal(out.holders.comparison.elapsed_seconds,712.790632);
 d.verification.holder_lookup_mode='CACHED';
 assert.equal(projectScan(d,target,now).holders.lookup_mode,'CACHED');
 for(const change of [
  x=>x.risk_monitor.holder_trend.latest_observed_at_utc='2026-12-22T16:24:56.396153Z',
  x=>x.risk_monitor.holder_trend.verified_observations=2.5,
  x=>x.risk_monitor.holder_trend.verified_observations='2',
  x=>x.risk_monitor.holder_trend.status='DECLINING',
  x=>x.risk_monitor.holder_trend.growth_count=14,
 ]){
  const invalid=structuredClone(d);change(invalid);const projected=projectScan(invalid,target,now);
  assert.equal(projected.holders.growth_pct,null);assert.equal(projected.holders.comparison,null);
 }
});
test('risk projection requires matched scope and exact reserve arithmetic without claiming a withdrawal',()=>{
 const now=Date.now(),d=fixture(now);
 const f={type:'QUOTE_RESERVE_DRAWDOWN',before_slot:12,after_slot:17,before_raw:'100',after_raw:'75',drop_raw:'25',cause:'UNVERIFIED',liquidity_withdrawal:'UNVERIFIED'};
 d.research_alerts.evaluated_at_utc=d.observed_at_utc;
 d.research_alerts.categories.LIQUIDITY_RISK={decision:'MATCHED',findings:[f]};
 const out=projectScan(d,target,now);
 assert.deepEqual(out.liquidity_review.findings,[{kind:'reserve',start:12,end:17,percent:25}]);
 assert.equal(out.security_clearance,false);
 f.drop_raw='30';assert.equal(projectScan(d,target,now).liquidity_review,undefined);
});
