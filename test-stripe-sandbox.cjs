'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const Stripe=require('stripe');
const {FixtureStore}=require('./stripe-fixture-store.cjs');
const {createSandboxBilling,configuration}=require('./stripe-sandbox.cjs');
const {testServer}=require('./website-test-server.cjs');
const env={RADAR_STRIPE_SANDBOX_ENABLED:'true',STRIPE_SECRET_KEY:['sk','test','fixtureOnly'].join('_'),STRIPE_WEBHOOK_SECRET:['whsec','fixtureOnly'].join('_'),STRIPE_TEST_PRICE_PRO:'price_fixturePro',STRIPE_TEST_PRICE_STUDIO:'price_fixtureStudio',STRIPE_TEST_RETURN_ORIGIN:'https://sandbox.example.test'};
function price(id=env.STRIPE_TEST_PRICE_PRO){return{id,livemode:false,active:true,unit_amount:id===env.STRIPE_TEST_PRICE_STUDIO?4999:1999,currency:'eur',type:'recurring',recurring:{interval:'month',interval_count:1}};}
async function fixture(t,billingEnv=env){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-stripe-fixture-')),file=path.join(dir,'state.sqlite');let store=new FixtureStore(file);store.bindFixture('alice','cus_fixtureAlice');store.bindFixture('bob','cus_fixtureBob');
 const state={now:Math.floor(Date.now()/1000),requests:[],sub:null};state.sub={id:'sub_fixture',customer:'cus_fixtureAlice',livemode:false,status:'active',latest_invoice:{status:'paid',livemode:false,customer:'cus_fixtureAlice',parent:{subscription_details:{subscription:'sub_fixture'}}},items:{data:[{price:price(),quantity:1,current_period_end:state.now+3600}]}};
 const httpClient=Stripe.createFetchHttpClient(async(url,init)=>{
  const u=new URL(url);assert.equal(u.hostname,'api.stripe.com');state.requests.push({path:u.pathname,body:init.body,headers:init.headers});
  let body;
  if(u.pathname.startsWith('/v1/prices/'))body=Object.assign(price(u.pathname.split('/').at(-1)),state.priceOverride||{});
  else if(u.pathname==='/v1/checkout/sessions'){
   if(state.loseCheckoutReply)throw Error('Fixture checkout response lost');
   const data=new URLSearchParams(init.body);
   body={mode:'subscription',customer:data.get('customer'),client_reference_id:data.get('client_reference_id'),
    metadata:{radar_checkout_intent:data.get('metadata[radar_checkout_intent]')},id:['cs','test','fixture'].join('_'),livemode:false,url:'https://checkout.stripe.com/c/pay/fixture',...state.checkoutOverride};
  }
  else if(u.pathname==='/v1/checkout/sessions/cs_test_fixture')body=state.session;
  else if(u.pathname==='/v1/billing_portal/sessions')body={id:'bps_fixture',customer:new URLSearchParams(init.body).get('customer'),livemode:false,return_url:billingEnv.STRIPE_TEST_RETURN_ORIGIN+'/research.html',...state.portalOverride,url:'https://billing.stripe.com/p/session/fixture'};
  else if(u.pathname.startsWith('/v1/subscriptions/')){
   body=structuredClone(state.sub);
   const beforeReply=state.beforeSubscriptionReply;
   state.beforeSubscriptionReply=null;
   if(beforeReply)await beforeReply();
  }
  else if(u.pathname==='/v1/invoices')body={data:[{id:'in_fixture',customer:'cus_fixtureAlice',livemode:false,status:'paid',currency:'eur'}],has_more:false};
  else throw Error('Unexpected SDK request');
  if(state.beforeReply)state.beforeReply(u.pathname);
  return Response.json(body);
 });
 const make=()=>createSandboxBilling({env:billingEnv,store,resolveUser:async req=>['alice','bob','free-fixture'].includes(req.headers['x-fixture-user'])?{id:req.headers['x-fixture-user']}:null,clock:()=>state.now,httpClient});
 let active=make();const billing={handle:(...args)=>active.handle(...args),recordUsage:(...args)=>active.recordUsage(...args)};
 const server=testServer({password:'fixture-login',radarKey:'fixture-backend',billing});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const headers={authorization:'Basic '+Buffer.from('reviewer:fixture-login').toString('base64'),'x-fixture-user':'alice',origin:env.STRIPE_TEST_RETURN_ORIGIN,'content-type':'application/json','idempotency-key':'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
 t.after(()=>{server.closeAllConnections();server.close();store.close();fs.rmSync(dir,{recursive:true});});
 return{state,origin,headers,billing,get store(){return store;},restart(){store.close();store=new FixtureStore(file);active=make();return store;},async event(id,type,created=state.now,object={id:'sub_fixture'}){
  const payload=JSON.stringify({id,type,created,api_version:Stripe.API_VERSION,livemode:false,data:{object}});
  return fetch(origin+'/api/billing/stripe-webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':Stripe.webhooks.generateTestHeaderString({payload,secret:env.STRIPE_WEBHOOK_SECRET})},body:payload});
 }};
}
test('configuration requires test-only secrets, isolated storage and exact trusted origin',()=>{
 for(const changes of [{RADAR_STRIPE_SANDBOX_ENABLED:'false'},{STRIPE_WEBHOOK_SECRET:''},{STRIPE_SECRET_KEY:'live-not-allowed'},{STRIPE_TEST_PRICE_PRO:'price_...'},{STRIPE_TEST_RETURN_ORIGIN:'https://sandbox.example.test/evil'}])assert.throws(()=>configuration({...env,...changes}));
 assert.throws(()=>new FixtureStore('/etc/state.sqlite'));
 assert.equal(Stripe.PACKAGE_VERSION,'23.2.0');
 const type=fs.readFileSync(path.join(path.dirname(require.resolve('stripe')),'resources/Checkout/Sessions.d.ts'),'utf8');
 for(const field of ['hosted_page','integration_identifier','origin_context','name_collection','submit_type'])assert.ok(type.includes(field));
});
test('actual SDK serializes owner configuration; account/origin/price tampering fails; redirect grants nothing',async t=>{
 const f=await fixture(t),url=f.origin+'/api/billing/checkout';
 assert.equal((await fetch(url,{method:'POST'})).status,401);
 assert.equal((await fetch(url,{method:'POST',headers:{...f.headers,'x-fixture-user':'unknown'},body:'{"plan":"pro"}'})).status,403);
 assert.equal((await fetch(url,{method:'POST',headers:{...f.headers,origin:'https://evil.example'},body:'{"plan":"pro"}'})).status,403);
 assert.equal((await fetch(url,{method:'POST',headers:f.headers,body:'{"plan":"pro","price":"evil"}'})).status,400);
 for(const plan of [['pro'],null,{},1]){
  const rejected=await fetch(url,{method:'POST',headers:f.headers,body:JSON.stringify({plan})});
  assert.equal(rejected.status,400);
 }
 assert.equal(f.state.requests.length,0);
 const res=await fetch(url,{method:'POST',headers:f.headers,body:'{"plan":"pro"}'});assert.equal(res.status,200);
 const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body);
 for(const[k,v]of Object.entries({ui_mode:'hosted_page',mode:'subscription',billing_address_collection:'auto','phone_number_collection[enabled]':'false','automatic_tax[enabled]':'false',allow_promotion_codes:'false',payment_method_collection:'always',submit_type:'auto','name_collection[individual][enabled]':'true','name_collection[individual][optional]':'true',origin_context:'web',integration_identifier:'hosted_web_0001',customer:'cus_fixtureAlice',client_reference_id:'alice','line_items[0][price]':env.STRIPE_TEST_PRICE_PRO}))assert.equal(params.get(k),v,k);
 assert.equal(f.store.access('alice',f.state.now),'free');
 assert.equal((await fetch(url,{method:'POST',headers:{...f.headers,'idempotency-key':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},body:'{"plan":"studio"}'})).status,429);
});
test('raw signed lifecycle is durable/idempotent; failure/cancellation/expiry hold; renewal restores only canonical paid state',async t=>{
 const f=await fixture(t),hook=f.origin+'/api/billing/stripe-webhook';
 assert.equal((await fetch(hook,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,400);assert.equal(f.state.requests.length,0);
 const replies=await Promise.all([f.event('evt_first','customer.subscription.updated'),f.event('evt_first','customer.subscription.updated')]);assert.ok(replies.every(x=>x.status===200));
 assert.equal(f.state.requests.length,1);assert.equal(f.store.access('alice',f.state.now),'pro');assert.equal(f.store.access('bob',f.state.now),'free');
 f.restart();assert.equal(f.store.access('alice',f.state.now),'pro');
 f.state.sub.status='past_due';f.state.sub.latest_invoice.status='open';
 assert.equal((await f.event('evt_failed','invoice.payment_failed',f.state.now+1,{parent:{subscription_details:{subscription:'sub_fixture'}}})).status,200);
 assert.equal(f.store.access('alice',f.state.now),'free');
 f.state.sub.status='active';f.state.sub.latest_invoice.status='paid';
 assert.equal((await f.event('evt_renewed','invoice.paid',f.state.now+2,{parent:{subscription_details:{subscription:'sub_fixture'}}})).status,200);assert.equal(f.store.access('alice',f.state.now),'pro');
 f.state.sub.status='canceled';assert.equal((await f.event('evt_cancel','customer.subscription.deleted',f.state.now+3)).status,200);assert.equal(f.store.access('alice',f.state.now),'free');
 f.state.sub.status='active';await f.event('evt_old','customer.subscription.updated',f.state.now-1);assert.equal(f.store.access('alice',f.state.now),'free');
 assert.equal((await f.event('evt_cancel','customer.subscription.updated',f.state.now+3)).status,503);assert.equal(f.store.access('alice',f.state.now),'free');
});
test('atomic rollback, equal-time ambiguity, usage replay, portal/account/invoices stay isolated',async t=>{
 const f=await fixture(t);assert.throws(()=>f.store.apply({id:'evt_rollback',created:f.state.now},'digest',{uid:'missing',subscription:'sub_fixture',plan:'pro',until:f.state.now+3600},f.state.now));assert.equal(f.store.seen('evt_rollback','digest'),false);
 await f.event('evt_a','customer.subscription.updated');
 assert.equal((await fetch(f.origin+'/api/billing/account',{headers:f.headers})).status,200);
 const account=await(await fetch(f.origin+'/api/billing/account',{headers:f.headers})).json();assert.ok(account.features.includes('critical_risk_warnings'));assert.ok(account.features.includes('basic_discovery'));
 assert.equal((await fetch(f.origin+'/api/billing/invoices',{headers:f.headers})).status,200);
 assert.equal((await fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:'{"plan":"pro"}'})).status,409);
 assert.equal((await fetch(f.origin+'/api/billing/portal',{method:'POST',headers:f.headers,body:'{}'})).status,200);
 assert.equal(f.billing.recordUsage('alice','history','fixture-usage',1),true);assert.equal(f.billing.recordUsage('alice','history','fixture-usage',1),false);
 assert.throws(()=>f.billing.recordUsage('alice','history','fixture-usage',2));
 f.state.sub.status='canceled';await f.event('evt_equal','customer.subscription.updated');assert.equal(f.store.access('alice',f.state.now),'free');
 assert.equal(f.store.access('alice',f.state.now+4000),'free');
});
test('default existing server fails closed and exposes no checkout without account integration',async t=>{
 const server=testServer({password:'fixture-login',radarKey:'fixture-backend'});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
 const url='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(url+'/api/billing/stripe-webhook',{method:'POST'})).status,503);
 assert.equal((await fetch(url+'/api/billing/checkout',{method:'POST',headers:{authorization:'Basic '+Buffer.from('reviewer:fixture-login').toString('base64')}})).status,503);
});

test('read-only account view isolates trusted identities, requires no customer for free, and reflects signed lifecycle',async t=>{
 const f=await fixture(t),{project}=require('./account-review.js');
 const get=async id=>{const response=await fetch(f.origin+'/api/billing/account',{headers:{...f.headers,'x-fixture-user':id}});assert.equal(response.status,200);return response.json();};
 const free=await get('free-fixture');assert.equal(free.customer_mapped,false);assert.equal(project(free).name,'Free Research');assert.equal(f.state.requests.length,0);
 assert.equal((await fetch(f.origin+'/api/billing/account',{headers:{...f.headers,'x-fixture-user':'unknown'}})).status,403);
 await f.event('evt_account','customer.subscription.updated');assert.equal(project(await get('alice')).name,'Intelligence Pro');assert.equal(project(await get('bob')).name,'Free Research');assert.equal(f.state.requests.length,1);
 f.state.now += 301;
 const renewed = await Promise.all([get('alice'), get('alice')]);
 assert.ok(renewed.every(result => project(result).name === 'Intelligence Pro'));
 assert.equal(f.state.requests.length, 2);
 assert.equal(project(await get('alice')).name, 'Intelligence Pro');
 assert.equal(f.state.requests.length, 2);
 f.restart();
 assert.equal(project(await get('alice')).name, 'Intelligence Pro');
 assert.equal(f.state.requests.length, 2);
 f.state.now += 301;
 f.state.sub.latest_invoice.status = 'open';
 assert.equal(project(await get('alice')).name, 'Free Research');
 assert.equal(project(await get('alice')).name, 'Free Research');
 assert.equal(f.state.requests.length, 3);
 assert.throws(()=>project({...free,plan:'studio'}));assert.throws(()=>project({...free,features:['automation','critical_risk_warnings']}));assert.throws(()=>project({...free,test_mode:false}));
});

test('a concurrent signed revocation wins over a stale paid-account read',async t=>{
 const f=await fixture(t);
 const get=async()=>await (await fetch(f.origin+'/api/billing/account',{headers:f.headers})).json();
 assert.equal((await f.event('evt_active','customer.subscription.updated')).status,200);
 f.state.now += 301;

 let markStarted, releaseResponse;
 const started=new Promise(resolve=>{markStarted=resolve;});
 const released=new Promise(resolve=>{releaseResponse=resolve;});
 f.state.beforeSubscriptionReply=async()=>{markStarted();await released;};
 const refresh=get();
 try{
  await started;
  f.state.sub.status='canceled';
  assert.equal((await f.event('evt_revoke','customer.subscription.deleted')).status,200);
 }finally{releaseResponse();}
 assert.equal((await refresh).plan,'free');
 assert.equal((await get()).plan,'free');
 assert.equal(f.state.requests.length,3);
});

test('mapped customer cannot start a second checkout after restart before first settlement',async t=>{
 const f=await fixture(t),url=f.origin+'/api/billing/checkout';
 const checkout=(headers,plan)=>fetch(url,{method:'POST',headers,body:JSON.stringify({plan})});
 assert.equal((await checkout(f.headers,'pro')).status,200);
 f.restart();f.state.now+=31;
 assert.equal((await checkout({...f.headers,'idempotency-key':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},'studio')).status,503);
 assert.equal(f.state.requests.filter(x=>x.path==='/v1/checkout/sessions').length,1);
 assert.equal(f.store.access('alice',f.state.now),'free');
 const before=f.state.requests.length;
 const get=async id=>(await fetch(f.origin+'/api/billing/account',{headers:{...f.headers,'x-fixture-user':id}})).json();
 const pending=await get('alice'),other=await get('bob');
 assert.equal(pending.checkout_state,'CHECKOUT_AWAITING_RECONCILIATION');
 assert.equal(pending.plan,'free');assert.equal(other.checkout_state,'NO_CHECKOUT_RECORDED');
 assert.equal(f.state.requests.length,before);
 const {project}=require('./account-review.js');assert.equal(project(pending).checkout,'CHECKOUT_AWAITING_RECONCILIATION');
 assert.throws(()=>project({...pending,checkout_state:'PAID_BY_REDIRECT'}));
});

test('only signed canonical expiry releases an unpaid checkout intent after restart',async t=>{
 const f=await fixture(t),url=f.origin+'/api/billing/checkout';
 assert.equal((await fetch(url,{method:'POST',headers:f.headers,body:'{"plan":"pro"}'})).status,200);
 const intent=f.store.intent('alice').intent;
 f.restart();f.state.now+=31;
 f.state.session={id:'cs_test_fixture',livemode:false,mode:'subscription',status:'open',payment_status:'unpaid',subscription:null,customer:'cus_fixtureAlice',client_reference_id:'alice',metadata:{radar_checkout_intent:intent}};
 const object={id:'cs_test_fixture'};
 assert.equal((await f.event('evt_open','checkout.session.expired',f.state.now,object)).status,503);
 f.state.session.status='expired';f.state.session.metadata.radar_checkout_intent='wrong';
 assert.equal((await f.event('evt_wrong','checkout.session.expired',f.state.now,object)).status,503);
 f.state.session.metadata.radar_checkout_intent=intent;
 assert.equal((await f.event('evt_expired','checkout.session.expired',f.state.now,object)).status,200);
 assert.equal(f.store.intent('alice'),undefined);assert.equal(f.store.access('alice',f.state.now),'free');
 f.restart();
 const headers={...f.headers,'idempotency-key':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
 assert.equal((await fetch(url,{method:'POST',headers,body:'{"plan":"studio"}'})).status,200);
 const newer=f.store.intent('alice').intent;assert.notEqual(newer,intent);
 assert.equal((await f.event('evt_expired','checkout.session.expired',f.state.now,object)).status,200);
 assert.equal(f.store.intent('alice').intent,newer);assert.equal(f.store.access('alice',f.state.now),'free');
});

test('first checkout creates customer through hosted session, binds only signed canonical completion across restart',async t=>{
 const f=await fixture(t),url=f.origin+'/api/billing/checkout',headers={...f.headers,'x-fixture-user':'free-fixture'};
 const checkout=async(h=headers,plan='pro')=>fetch(url,{method:'POST',headers:h,body:JSON.stringify({plan})});
 assert.equal((await checkout()).status,200);
 const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body);
 assert.equal(params.has('customer'),false);
 assert.equal(params.get('client_reference_id'),'free-fixture');
 const intent=params.get('metadata[radar_checkout_intent]');
 assert.equal(params.get('subscription_data[metadata][radar_checkout_intent]'),intent);
 assert.equal(f.store.customer('free-fixture'),undefined);
 assert.equal(f.store.access('free-fixture',f.state.now),'free');
 f.restart();
 assert.equal((await checkout({...headers,'idempotency-key':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},'studio')).status,503);
 assert.equal(f.state.requests.filter(x=>x.path==='/v1/checkout/sessions').length,1);
 f.state.sub.latest_invoice.customer=f.state.sub.customer='cus_fixtureNew';f.state.sub.metadata={radar_user_id:'free-fixture',radar_checkout_intent:intent};
 f.state.session={id:'cs_test_fixture',livemode:false,mode:'subscription',status:'complete',payment_status:'paid',subscription:'sub_fixture',customer:'cus_fixtureNew',client_reference_id:'free-fixture',metadata:{radar_checkout_intent:intent}};
 const object={id:'cs_test_fixture',subscription:'sub_fixture',customer:'cus_fixtureNew'};
 f.state.session.client_reference_id='bob';
 assert.equal((await f.event('evt_firstCheckout','checkout.session.completed',f.state.now,object)).status,503);
 assert.equal(f.store.customer('free-fixture'),undefined);
 f.state.session.client_reference_id='free-fixture';
 assert.equal((await f.event('evt_early','customer.subscription.created')).status,503);
 f.state.session.payment_status='unpaid';
 assert.equal((await f.event('evt_firstCheckout','checkout.session.completed',f.state.now,object)).status,503);
 f.state.session.payment_status='paid';
 assert.equal((await f.event('evt_firstCheckout','checkout.session.completed',f.state.now,object)).status,200);
 f.restart();
 assert.equal(f.store.customer('free-fixture'),'cus_fixtureNew');
 assert.equal(f.store.access('free-fixture',f.state.now),'pro');
 assert.equal(f.store.access('bob',f.state.now),'free');
 const count=f.state.requests.length;
 assert.equal((await f.event('evt_firstCheckout','checkout.session.completed',f.state.now,object)).status,200);
 assert.equal(f.state.requests.length,count);
 assert.equal((await checkout()).status,409);
});

test('mapped checkout requires its own signed session and intent before any paid entitlement',async t=>{
 const f=await fixture(t),url=f.origin+'/api/billing/checkout';
 assert.equal((await fetch(url,{method:'POST',headers:f.headers,body:'{"plan":"pro"}'})).status,200);
 const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body),intent=params.get('metadata[radar_checkout_intent]');
 assert.ok(intent);assert.equal(params.get('subscription_data[metadata][radar_checkout_intent]'),intent);
 f.restart();f.state.sub.metadata={radar_user_id:'alice',radar_checkout_intent:intent};
 f.state.session={id:'cs_test_fixture',livemode:false,mode:'subscription',status:'complete',payment_status:'paid',subscription:'sub_fixture',customer:'cus_fixtureAlice',client_reference_id:'alice',metadata:{radar_checkout_intent:'wrong'}};
 const object={id:'cs_test_fixture',subscription:'sub_fixture',customer:'cus_fixtureAlice'};
 assert.equal((await f.event('evt_earlyMapped','customer.subscription.created')).status,503);
 assert.equal((await f.event('evt_wrongMapped','checkout.session.completed',f.state.now,object)).status,503);
 assert.equal(f.store.access('alice',f.state.now),'free');
 f.state.session.metadata.radar_checkout_intent=intent;
 assert.equal((await f.event('evt_mappedComplete','checkout.session.completed',f.state.now,object)).status,200);
 assert.equal(f.store.access('alice',f.state.now),'pro');assert.equal(f.store.access('bob',f.state.now),'free');
 f.restart();f.state.sub.id='sub_other';
 assert.equal((await f.event('evt_otherSub','customer.subscription.updated',f.state.now+1,{id:'sub_other'})).status,503);
 assert.equal(f.store.access('alice',f.state.now),'pro');
});

test('live/wrong-currency/annual/inactive prices and signed live events cannot create access',async t=>{
 for(const override of [{livemode:true},{currency:'usd'},{active:false},{unit_amount:0},{recurring:{interval:'year',interval_count:1}}]){
  const f=await fixture(t);f.state.priceOverride=override;
  const result=await fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:JSON.stringify({plan:'pro'})});
  assert.equal(result.status,503);assert.equal(f.state.requests.filter(x=>x.path==='/v1/checkout/sessions').length,0);
  assert.equal(f.store.access('alice',f.state.now),'free');
 }
 const f=await fixture(t);const payload=JSON.stringify({id:'evt_live',api_version:Stripe.API_VERSION,livemode:true,created:f.state.now,type:'customer.subscription.updated',data:{object:{id:'sub_fixture'}}});
 const header=Stripe.webhooks.generateTestHeaderString({payload,secret:env.STRIPE_WEBHOOK_SECRET});
 assert.equal((await fetch(f.origin+'/api/billing/stripe-webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':header},body:payload})).status,400);
 assert.equal((await fetch(f.origin+'/api/billing/stripe-webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':header},body:payload+' '})).status,400);
 assert.equal(f.state.requests.length,0);
 const unknown=JSON.stringify({...JSON.parse(payload),livemode:false,api_version:'unverified'});
 assert.equal((await fetch(f.origin+'/api/billing/stripe-webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':Stripe.webhooks.generateTestHeaderString({payload:unknown,secret:env.STRIPE_WEBHOOK_SECRET})},body:unknown})).status,400);
});


test('owner sandbox amounts are exact at checkout and signed canonical access; period-end cancellation never extends paid time',async t=>{
 for(const plan of ['pro','studio']){
  const f=await fixture(t);
  assert.equal((await fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:JSON.stringify({plan})})).status,200);
  const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body);
  assert.equal(params.get('line_items[0][price]'),env[plan==='pro'?'STRIPE_TEST_PRICE_PRO':'STRIPE_TEST_PRICE_STUDIO']);
  assert.equal(f.store.access('alice',f.state.now),'free');
 }
 for(const amount of [100,1998,2000,4999,'1999',null]){
  const f=await fixture(t);f.state.priceOverride={unit_amount:amount};
  assert.equal((await fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:'{"plan":"pro"}'})).status,503);
  assert.equal(f.state.requests.filter(x=>x.path==='/v1/checkout/sessions').length,0);
 }
 const f=await fixture(t),item=f.state.sub.items.data[0];
 item.price=price(env.STRIPE_TEST_PRICE_STUDIO);
 assert.equal((await f.event('evt_studio','invoice.paid',f.state.now,{subscription:'sub_fixture'})).status,200);
 assert.equal(f.store.access('alice',f.state.now),'studio');
 item.price.unit_amount=1999;
 assert.equal((await f.event('evt_amountMismatch','customer.subscription.updated',f.state.now+1)).status,200);
 assert.equal(f.store.access('alice',f.state.now),'free');
 item.price=price();f.state.sub.cancel_at_period_end=true;item.current_period_end=f.state.now+60;
 assert.equal((await f.event('evt_cancelScheduled','customer.subscription.updated',f.state.now+2)).status,200);
 assert.equal(f.store.access('alice',f.state.now),'pro');
 assert.equal(f.store.access('alice',f.state.now+60),'free');
 f.restart();assert.equal(f.store.access('alice',f.state.now+60),'free');
 for(const [index,patch]of [{active:false},{type:'one_time'},{unit_amount:2000}].entries()){
  item.price={...price(),...patch};
  assert.equal((await f.event('evt_invalidCanonical'+index,'customer.subscription.updated',f.state.now+3+index)).status,200);
  assert.equal(f.store.access('alice',f.state.now),'free');
 }
});


test('concurrent usage workers share one durable event; replay and conflicting quantities never double count',async t=>{
 const {Worker}=require('node:worker_threads');
 const f=await fixture(t),filename=f.store.db.prepare('PRAGMA database_list').all().find(x=>x.name==='main').file;
 const modulePath=require.resolve('./stripe-fixture-store.cjs');
 const run=units=>new Promise((resolve,reject)=>{
  const worker=new Worker(`const {parentPort,workerData}=require('node:worker_threads');
   const {FixtureStore}=require(workerData.modulePath);const store=new FixtureStore(workerData.filename);
   parentPort.once('message',()=>{let result;try{result={accepted:store.recordUsage('alice','automation','concurrent-event',workerData.units)}}catch(e){result={error:e.message}}finally{store.close()};parentPort.postMessage(result);parentPort.close()});`,
   {eval:true,workerData:{modulePath,filename,units}});
  worker.once('error',reject);worker.once('message',resolve);worker.postMessage('start');
 });
 const results=await Promise.all([run(1),run(1)]);
 assert.deepEqual(results.map(x=>x.accepted).sort(),[false,true]);assert.ok(results.every(x=>!x.error));
 assert.equal(f.store.db.prepare('SELECT COUNT(*) AS n FROM usage').get().n,1);
 f.restart();assert.equal(f.billing.recordUsage('alice','automation','concurrent-event',1),false);
 assert.throws(()=>f.billing.recordUsage('alice','automation','concurrent-event',2),/USAGE_ID_CONFLICT/);
 assert.equal(f.store.db.prepare('SELECT SUM(units) AS n FROM usage').get().n,1);
 assert.equal(f.billing.recordUsage('alice','exports','after-conflict',1),true);
});

test('rejected price preflight does not leave a checkout intent across restart', async t => {
 const f = await fixture(t);
 const url = f.origin + '/api/billing/checkout';
 f.state.priceOverride = {active:false};
 const first = await fetch(url, {method:'POST', headers:f.headers, body:'{"plan":"pro"}'});
 assert.equal(first.status, 503);
 assert.equal(f.store.intent('alice'), undefined);
 assert.equal(f.state.requests.filter(r => r.path === '/v1/checkout/sessions').length, 0);
 f.restart();
 delete f.state.priceOverride;
 const retry = await fetch(url, {method:'POST', headers:{
  ...f.headers, 'idempotency-key':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
 }, body:'{"plan":"studio"}'});
 assert.equal(retry.status, 200);
 assert.equal(f.store.intent('alice').plan, 'studio');
 assert.equal(f.store.access('alice',f.state.now), 'free');
});

test('signed checkout recovers a lost session response after restart without another checkout',async t=>{
 const f=await fixture(t),uid='free-fixture',account='cus_fixtureNew';
 f.state.loseCheckoutReply=true;
 const response=await fetch(f.origin+'/api/billing/checkout',{method:'POST',
  headers:{...f.headers,'x-fixture-user':uid},body:'{"plan":"pro"}'});
 assert.equal(response.status,503);
 f.restart();
 const reserved=f.store.intent(uid);
 assert.equal(reserved.session,null);
 assert.equal(f.store.customer(uid),undefined);
 assert.equal(f.store.access(uid,f.state.now),'free');

 f.state.session={id:'cs_test_fixture',created:reserved.created+3601,livemode:false,mode:'subscription',
  status:'complete',payment_status:'paid',subscription:'sub_fixture',customer:account,
  client_reference_id:uid,metadata:{radar_checkout_intent:reserved.intent}};
 f.state.sub.latest_invoice.customer=f.state.sub.customer=account;
 f.state.sub.metadata={radar_user_id:uid,radar_checkout_intent:reserved.intent};
 const object={id:'cs_test_fixture',subscription:'sub_fixture',customer:account};
 assert.equal((await f.event('evt_lostReply','checkout.session.completed',f.state.now,object)).status,503);
 assert.equal(f.store.intent(uid).session,null);
 f.state.session.created=reserved.created;
 f.state.session.metadata.radar_checkout_intent='wrong';
 assert.equal((await f.event('evt_lostReply','checkout.session.completed',f.state.now,object)).status,503);
 assert.equal(f.store.access(uid,f.state.now),'free');
 f.state.session.metadata.radar_checkout_intent=reserved.intent;
 assert.equal((await f.event('evt_lostReply','checkout.session.completed',f.state.now,object)).status,200);

 f.restart();
 assert.equal(f.store.intent(uid).session,'cs_test_fixture');
 assert.equal(f.store.customer(uid),account);
 assert.equal(f.store.access(uid,f.state.now),'pro');
 assert.equal((await f.event('evt_lostReply','checkout.session.completed',f.state.now,object)).status,200);
 assert.equal(f.state.requests.filter(r=>r.path==='/v1/checkout/sessions').length,1);
});

test('proposed USD catalogue validates eight distinct prices and excludes free and Enterprise checkout',()=>{
 const next=proposedEnv();
 const {prices,priceBook}=configuration(next);
 assert.equal(Object.keys(prices).length,8);
 assert.deepEqual(priceBook.professional_monthly,{tier:'professional',amount:3900,currency:'usd',interval:'month'});
 assert.deepEqual(priceBook.developer_advanced_annual,{tier:'developer_advanced',amount:299000,currency:'usd',interval:'year'});
 assert.equal(prices.free,undefined);assert.equal(prices.enterprise,undefined);
 assert.throws(()=>configuration({...next,STRIPE_TEST_PRICE_DEVELOPER_PRO_ANNUAL:next.STRIPE_TEST_PRICE_PROFESSIONAL_ANNUAL}));
 assert.throws(()=>configuration({...next,STRIPE_TEST_PRICE_DEVELOPER_PRO_ANNUAL:undefined}));
 assert.throws(()=>configuration({...next,STRIPE_TEST_AMOUNT_DEVELOPER_PRO_MONTHLY:'99.99'}));
 assert.equal(configuration({...next,STRIPE_TEST_AMOUNT_DEVELOPER_PRO_MONTHLY:'9901'}).priceBook.developer_pro_monthly.amount,9901);
});
function proposedEnv(){
 const next={...env,RADAR_STRIPE_TEST_CATALOGUE:'proposed_usd'};
 for(const tier of ['PROFESSIONAL','DEVELOPER_STARTER','DEVELOPER_PRO','DEVELOPER_ADVANCED']){
  for(const period of ['MONTHLY','ANNUAL'])next['STRIPE_TEST_PRICE_'+tier+'_'+period]='price_fixture'+tier.replace('_','')+period;
 }
 return next;
}
test('annual checkout, signed annual entitlement and portal reuse the existing sandbox lifecycle',async t=>{
 const next=proposedEnv(),f=await fixture(t,next);
 const plan='developer_pro_annual',priceId=next.STRIPE_TEST_PRICE_DEVELOPER_PRO_ANNUAL;
 const annualPrice={...price(priceId),unit_amount:99000,currency:'usd',recurring:{interval:'year',interval_count:1}};
 f.state.priceOverride=annualPrice;
 const checkout=async plan=>fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:JSON.stringify({plan})});
 assert.equal((await checkout('enterprise')).status,400);
 assert.equal((await checkout('free')).status,400);
 assert.equal((await checkout(plan)).status,200);
 assert.equal(f.store.access('alice',f.state.now),'free');
 const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body);
 assert.equal(params.get('line_items[0][price]'),priceId);
 f.state.sub.items.data[0].price=annualPrice;
 const intent=f.store.intent('alice').intent;
 f.state.sub.metadata={radar_user_id:'alice',radar_checkout_intent:intent};
 f.state.session={id:'cs_test_fixture',livemode:false,mode:'subscription',status:'complete',
  payment_status:'paid',subscription:'sub_fixture',customer:'cus_fixtureAlice',
  client_reference_id:'alice',metadata:{radar_checkout_intent:intent}};
 assert.equal((await f.event('evt_annualPaid','checkout.session.completed',f.state.now,
  {id:'cs_test_fixture',subscription:'sub_fixture',customer:'cus_fixtureAlice'})).status,200);
 const account=await(await fetch(f.origin+'/api/billing/account',{headers:f.headers})).json();
 assert.equal(account.plan,plan);assert.ok(account.features.includes('developer_api'));
 assert.equal(account.product_access_verified,false);
 assert.equal(require('./account-review.js').project(account).name,'Developer Pro (annual)');
 assert.equal((await fetch(f.origin+'/api/billing/portal',{method:'POST',headers:{...f.headers,'x-fixture-user':'bob'},body:'{}'})).status,200);
});
test('proposed monthly checkout rejects annual terms and accepts exact monthly terms',async t=>{
 const next=proposedEnv(),f=await fixture(t,next);
 const plan='professional_monthly',priceId=next.STRIPE_TEST_PRICE_PROFESSIONAL_MONTHLY;
 const monthlyPrice={...price(priceId),unit_amount:3900,currency:'usd',recurring:{interval:'month',interval_count:1}};
 f.state.priceOverride={...monthlyPrice,recurring:{interval:'year',interval_count:1}};
 const checkout=async()=>fetch(f.origin+'/api/billing/checkout',{method:'POST',headers:f.headers,body:JSON.stringify({plan})});
 assert.equal((await checkout()).status,503);
 assert.equal(f.state.requests.some(x=>x.path==='/v1/checkout/sessions'),false);
 f.state.now+=31;
 f.state.priceOverride=monthlyPrice;
 assert.equal((await checkout()).status,200);
 const params=new URLSearchParams(f.state.requests.find(x=>x.path==='/v1/checkout/sessions').body);
 assert.equal(params.get('line_items[0][price]'),priceId);
});
test('fixture developer keys enforce ownership, current paid entitlements and durable per-user quotas',async t=>{
 const next={...proposedEnv(),RADAR_TEST_DEVELOPER_REQUESTS_PER_MINUTE:'1'},f=await fixture(t,next);
 const plan='developer_starter_monthly',priceId=next.STRIPE_TEST_PRICE_DEVELOPER_STARTER_MONTHLY;
 f.state.sub.items.data[0].price={...price(priceId),unit_amount:4900,currency:'usd'};
 const keys=(body,headers=f.headers)=>fetch(f.origin+'/api/billing/developer-keys',{method:'POST',headers,body:JSON.stringify(body)});
 const probe=secret=>fetch(f.origin+'/api/billing/developer-probe',{headers:{authorization:f.headers.authorization,'x-radar-developer-key':secret}});
 assert.equal((await keys({action:'create'})).status,403);
 assert.equal((await f.event('evt_devPaid','customer.subscription.updated')).status,200);
 assert.equal((await keys({action:'create'},{...f.headers,origin:'https://untrusted.example'})).status,403);
 const firstResponse=await keys({action:'create'});assert.equal(firstResponse.status,201);
 const first=await firstResponse.json(),second=await(await keys({action:'create'})).json();
 assert.match(first.key,/^rdr_test_/);
 assert.equal((await keys({action:'create'})).status,409);
 assert.ok(f.store.db.prepare('SELECT digest FROM developer_keys WHERE id=?').get(first.key_id).digest!==first.key);
 assert.equal((await keys({action:'revoke',key_id:first.key_id},{...f.headers,'x-fixture-user':'bob'})).status,404);
 assert.equal((await probe(first.key)).status,200);
 f.restart();
 const throttled=await probe(second.key);
 assert.equal(throttled.status,429);assert.ok(Number(throttled.headers.get('retry-after'))>0);
 assert.equal((await keys({action:'revoke',key_id:first.key_id})).status,200);
 assert.equal((await probe(first.key)).status,401);
 f.state.now+=61;
 assert.equal((await probe(second.key)).status,200);
 f.state.sub.status='canceled';
 assert.equal((await f.event('evt_devCancelled','customer.subscription.deleted',f.state.now)).status,200);
 assert.equal((await probe(second.key)).status,403);
});
test('a partial Stripe subscription item list cannot establish single-plan eligibility',async t=>{
 const f=await fixture(t);
 f.state.sub.items.has_more=true;
 await f.event('evt_partial','customer.subscription.updated');
 assert.equal(f.store.access('alice',f.state.now),'free');
 f.state.sub.items.has_more=false;
 assert.equal((await f.event('evt_complete','customer.subscription.updated',f.state.now+1)).status,200);
 assert.equal(f.store.access('alice',f.state.now),'pro');
});
test('sandbox entitlement rejects mismatched invoice customer and live invoice evidence',async t=>{
 for(const mismatch of [{amount_remaining:1},{amount_remaining:'0'},{paid:false},{currency:'xxx'},{customer:'cus_other'},{livemode:true},{livemode:undefined},{customer:undefined},{parent:null},{subscription:'sub_other'}]){
  const f=await fixture(t);
  Object.assign(f.state.sub.latest_invoice,mismatch);
  await f.event('evt_conflictinginvoice','customer.subscription.updated');
  assert.equal(f.store.access('alice',f.state.now),'free');
 }
});

test('sandbox annual and monthly starter caps persist through restart',async t=>{
 for(const annual of [false,true]){
  const env={...proposedEnv(),RADAR_TEST_DEVELOPER_REQUESTS_PER_MINUTE:'3',
   RADAR_TEST_DEVELOPER_STARTER_REQUESTS_PER_MINUTE:'1'};
  const f=await fixture(t,env);
  const priceId=env['STRIPE_TEST_PRICE_DEVELOPER_STARTER_'+(annual?'ANNUAL':'MONTHLY')];
  const p=price(priceId);
  f.state.sub.items.data[0].price={...p,unit_amount:annual?49000:4900,currency:'usd',
    recurring:{...p.recurring,interval:annual?'year':'month'}};
  assert.equal((await f.event('evt_capPaid','customer.subscription.updated')).status,200);
  const result=await fetch(f.origin+'/api/billing/developer-keys',{method:'POST',headers:f.headers,body:JSON.stringify({action:'create'})});
  assert.equal(result.status,201);
  const {key}=await result.json();
  const hit=()=>fetch(f.origin+'/api/billing/developer-probe',{headers:{authorization:f.headers.authorization,'x-radar-developer-key':key}});
  assert.equal((await hit()).status,200);
  f.restart();
  assert.equal((await hit()).status,429);
 }
});

test('signed plan transitions retain consumed quota across upgrade, downgrade, webhook replay and restart',async t=>{
 const env={...proposedEnv(),RADAR_TEST_DEVELOPER_REQUESTS_PER_MINUTE:'4',
  RADAR_TEST_DEVELOPER_STARTER_REQUESTS_PER_MINUTE:'1',RADAR_TEST_DEVELOPER_PRO_REQUESTS_PER_MINUTE:'3'};
 const f=await fixture(t,env);
 f.state.now+=60-f.state.now%60;
 async function change(tier,amount,id){
  const pid=env['STRIPE_TEST_PRICE_'+tier+'_MONTHLY'];
  f.state.sub.items.data[0].price={...price(pid),currency:'usd',unit_amount:amount};
  f.state.now++;
  const event=()=>f.event(id,'customer.subscription.updated');
  assert.equal((await event()).status,200);
  assert.equal((await event()).status,200);
  assert.equal(f.store.access('alice',f.state.now),tier.toLowerCase()+'_monthly');
 }
 await change('DEVELOPER_STARTER',4900,'evt_initial');
 const {key}=await (await fetch(f.origin+'/api/billing/developer-keys',{method:'POST',headers:f.headers,body:JSON.stringify({action:'create'})})).json();
 const probe=async()=> (await fetch(f.origin+'/api/billing/developer-probe',{headers:{authorization:f.headers.authorization,'x-radar-developer-key':key}})).status;
 assert.equal(await probe(),200);assert.equal(await probe(),429);
 await change('DEVELOPER_PRO',9900,'evt_upgrade');
 f.restart();
 assert.equal(await probe(),200);assert.equal(await probe(),200);assert.equal(await probe(),429);
 await change('DEVELOPER_STARTER',4900,'evt_downgrade');
 f.restart();
 assert.equal(await probe(),429);
 f.state.now+=60;
 assert.equal(await probe(),200);assert.equal(await probe(),429);
 await change('PROFESSIONAL',3900,'evt_nonDeveloper');
 assert.equal(await probe(),403);
});
test('a provider URL cannot override a sandbox customer or checkout intent mismatch',async t=>{
 const f=await fixture(t);
 f.state.portalOverride={customer:'cus_fixtureBob'};
 f.state.checkoutOverride={metadata:{radar_checkout_intent:'wrong'}};
 for(const [route,body] of [['portal',{}],['checkout',{plan:'pro'}]]){
  f.state.now+=31;
  const res=await fetch(f.origin+'/api/billing/'+route,{method:'POST',headers:f.headers,body:JSON.stringify(body)});
  assert.equal(res.status,503);assert.equal((await res.json()).url,undefined);
 }
});
test('scheduled cancellation caps durable entitlement even without a deletion event',async t=>{
 const f=await fixture(t),now=f.state.now;
 f.state.sub.cancel_at=now+60;
 assert.equal((await f.event('evt_scheduled','customer.subscription.updated')).status,200);
 f.restart();
 assert.equal(f.store.access('alice',now+59),'pro');
 assert.equal(f.store.access('alice',now+60),'free');
});
test('future billing periods and malformed or ended subscriptions cannot grant access',async t=>{
 const f=await fixture(t),now=f.state.now;
 for(const [i,change] of [{cancel_at:'tomorrow'},{cancel_at:null,ended_at:now-1},{ended_at:null}].entries()){
  Object.assign(f.state.sub,change);
  if(i===2)f.state.sub.items.data[0].current_period_start=now+1;
  assert.equal((await f.event('evt_invalid'+i,'customer.subscription.updated',now+i)).status,200);
  assert.equal(f.store.access('alice',now),'free');
 }
});
for(const endpoint of ['invoices','portal'])test('withholds delayed '+endpoint+' after a customer mapping change',async t=>{
 const f=await fixture(t);
 f.state.beforeReply=()=>{f.store.customer=()=> 'cus_replaced';};
 const response=await fetch(f.origin+'/api/billing/'+endpoint,endpoint==='portal'?
   {method:'POST',headers:f.headers,body:'{}'}:{headers:f.headers});
 assert.equal(response.status,503);
 assert.doesNotMatch(await response.text(),/in_fixture|billing\.stripe\.com/);
});
test('expanded sandbox invoice must cover the active item and interval after a change',async t=>{
 const f=await fixture(t),now=f.state.now,sub=f.state.sub,item=sub.items.data[0];
 item.id='si_test';
 const line={amount:3900,currency:item.price.currency,period:{start:now,end:item.current_period_end},
  pricing:{price_details:{price:item.price.id}},parent:{subscription_item_details:{subscription:sub.id,subscription_item:item.id}}};
 const old={...line,pricing:{price_details:{price:'price_previous'}}};
 const cases=[[old],[{...line,amount:-3900}],[{...line,period:{start:now-10,end:now}}],[{...line,subscription_item:'si_other'}],[line],[old,line]];
 for(const [i,data] of cases.entries()){
  sub.latest_invoice.lines={data,has_more:i===4};
  assert.equal((await f.event('evt_lines'+i,'customer.subscription.updated',now+i)).status,200);
  f.restart();
  assert.equal(f.store.access('alice',now+i),i===5?'pro':'free');
 }
});
test('private sandbox refuses unsupported paid labels and restores from item-bound invoices',async t=>{
 const f=await fixture(t),now=f.state.now,sub=f.state.sub,item=sub.items.data[0];
 Object.assign(item,{id:'si_current',current_period_start:now-10});
 Object.assign(sub.latest_invoice,{amount_remaining:0,currency:item.price.currency});
 const line={amount:1999,quantity:1,livemode:false,currency:item.price.currency,
   subscription_item:item.id,period:{start:now-10,end:item.current_period_end},price:{id:item.price.id}};
 for(const [i,change] of [null,{amount:0},{subscription_item:'si_previous'},{quantity:2},{livemode:true},{},null].entries()){
  f.store.scope='PRIVATE_SANDBOX';
  if(change)sub.latest_invoice.lines={data:[{...line,...change}],has_more:false};
  else delete sub.latest_invoice.lines;
  assert.equal((await f.event('evt_private'+i,'customer.subscription.updated',now+i)).status,200);
  f.restart();
  assert.equal(f.store.access('alice',now+i),i===5?'pro':'free');
 }
});
