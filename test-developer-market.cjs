'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {FixtureStore}=require('./stripe-fixture-store.cjs');
const {createDeveloperMarket}=require('./developer-market.cjs');
const address='So11111111111111111111111111111111111111112';
const allowed=new Set(['developer_pro_monthly']);
const now=1700000000;
function fixture(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'radar-stripe-fixture-'));
 const filename=path.join(folder,'state.sqlite');
 const store=new FixtureStore(filename);
 t.after(()=>{store.close();fs.rmSync(folder,{recursive:true,force:true});});
 store.bindFixture('owner','cus_Fixture');
 store.apply({id:'evt_Fixture',created:now},'fixture',{uid:'owner',subscription:'sub_Fixture',plan:'developer_pro_monthly',until:now+3600},now);
 const key=store.developerKey('owner','create',null,now,allowed).key;
 const otherKey=store.developerKey('owner','create',null,now,allowed);
 let calls=0,clock=now;
 const billing={admitDeveloperMarket:secret=>store.admitDeveloperRequest(secret,clock,2,allowed)};
 const gateway=(req,res,url,json)=>{calls++;return json(200,{status:'OBSERVED',scope:'PUBLIC_MARKET_ONLY',transaction_authorized:false},{'Cache-Control':'public, max-age=60'});};
 const handler=createDeveloperMarket({billing,gateway});
 const query=new URL('https://review.test/api/billing/developer-market?chain=solana&address='+address);
 const request=(secret=key,url=query,headers={})=>handler({method:'GET',headers:{'x-radar-developer-key':secret,'x-radar-public-market':'1',...headers}},null,url,(code,data,headers)=>({code,data,headers}));
 return {store,key,otherKey,request,calls:()=>calls,clock:v=>clock=v,filename};
}
test('real fixture quota gates market callback across two keys and survives restart',async t=>{
 const f=fixture(t);
 assert.equal((await f.request('invalid')).code,401);assert.equal(f.calls(),0);
 assert.equal((await f.request(f.key,new URL('https://review.test/api/billing/developer-market?chain=solana'))).code,400);assert.equal(f.calls(),0);
 assert.equal((await f.request(f.key,undefined,{'sec-fetch-site':'cross-site'})).code,403);assert.equal(f.calls(),0);
 let a=await f.request();assert.equal(a.code,200);assert.equal(a.headers['X-Radar-Developer-Quota-Remaining'],'1');
 assert.equal(a.headers['Cache-Control'],'private, no-store');
 assert.equal(a.data.transaction_authorized,false);assert.equal(a.data.developer_scope,'REVIEWER_TEST_MARKET_ONLY');
 assert.equal((await f.request(f.otherKey.key)).code,200);
 assert.equal((await f.request()).code,429);assert.equal(f.calls(),2);
 const reopened=new FixtureStore(f.filename);
 try{assert.equal(reopened.admitDeveloperRequest(f.key,now,2,allowed).status,'RETRY_LATER');}finally{reopened.close();}
 f.clock(now+60);assert.equal((await f.request()).code,200);
 f.store.developerKey('owner','revoke',f.otherKey.key_id,now+60,allowed);
 assert.equal((await f.request(f.otherKey.key)).code,401);
 f.clock(now+301);assert.equal((await f.request()).code,403);assert.equal(f.calls(),3);
});
test('disabled billing or gateway prevents provider execution',async()=>{
 const url=new URL('https://review.test/api/billing/developer-market?chain=solana&address='+address);
 for(const args of [{gateway(){throw Error('called')}},{billing:{admitDeveloperMarket(){throw Error('called')}}}]){
  const out=await createDeveloperMarket(args)({method:'GET',headers:{'x-radar-public-market':'1'}},null,url,(code,data)=>({code,data}));
  assert.equal(out.code,503);
 }
});
