'use strict';
const Stripe=require('stripe');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(x).digest('hex');
const RESEARCH_FEATURES=['advanced_research','extended_history','monitoring','alerts','critical_risk_warnings'];
const TIERS=Object.freeze({
 free:['basic_discovery','pool_detection','basic_evidence','limited_history','critical_risk_warnings'],
 pro:RESEARCH_FEATURES,studio:[...RESEARCH_FEATURES,'automation','exports','higher_limits'],
 professional:RESEARCH_FEATURES,developer_starter:['developer_api'],
 developer_pro:['developer_api','higher_limits'],developer_advanced:['developer_api','higher_limits','exports']
});
const LEGACY_PRICES={pro:{tier:'pro',amount:1999},studio:{tier:'studio',amount:4999}};
const PROPOSED_PRICES={
 professional:[3900,39000],developer_starter:[4900,49000],
 developer_pro:[9900,99000],developer_advanced:[29900,299000]
};
function sandboxPriceBook(env){
 const mode=env.RADAR_STRIPE_TEST_CATALOGUE||'legacy_eur';
 if(!['legacy_eur','proposed_usd'].includes(mode))throw Error('INVALID_SANDBOX_CATALOGUE');
 const book={};
 if(mode==='legacy_eur'){
  for(const [key,entry]of Object.entries(LEGACY_PRICES))book[key]={...entry,currency:'eur',interval:'month'};
 }else{
  for(const [tier,amounts]of Object.entries(PROPOSED_PRICES)){
   for(const [index,interval]of ['month','year'].entries()){
    const key=tier+(interval==='year'?'_annual':'_monthly');
    const custom=env['STRIPE_TEST_AMOUNT_'+key.toUpperCase()];
    const amount=custom===undefined?amounts[index]:Number(custom);
    if((custom!==undefined&&!/^[1-9][0-9]{0,7}$/.test(custom))||!Number.isSafeInteger(amount)||amount<50)throw Error('INVALID_SANDBOX_AMOUNT');
    book[key]={tier,amount,currency:'usd',interval};
   }
  }
 }
 return book;
}
function matchesPrice(price,id,entry){
 return Boolean(entry&&price?.id===id&&price.livemode===false&&price.active===true&&
  price.type==='recurring'&&price.currency===entry.currency&&price.unit_amount===entry.amount&&
  price.recurring?.interval===entry.interval&&price.recurring?.interval_count===1);
}
async function rawBody(req){req.setTimeout?.(5000,()=>req.destroy());const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536)throw Error('BODY_LIMIT');chunks.push(chunk);}return Buffer.concat(chunks);}
function configuration(env){
 if(env.RADAR_STRIPE_SANDBOX_ENABLED!=='true')throw Error('SANDBOX_DISABLED');
 if(!env.STRIPE_SECRET_KEY?.startsWith('sk_'+'test_')||!env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))throw Error('TEST_SECRETS_REQUIRED');
 const priceBook=sandboxPriceBook(env);
 const prices=Object.fromEntries(Object.keys(priceBook).map(key=>[key,env['STRIPE_TEST_PRICE_'+key.toUpperCase()]]));
 if(Object.values(prices).some(p=>!/^price_[a-zA-Z0-9]{4,100}$/.test(p||''))||new Set(Object.values(prices)).size!==Object.keys(prices).length)throw Error('SANDBOX_PRICES_REQUIRED');
 const origin=new URL(env.STRIPE_TEST_RETURN_ORIGIN);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/')throw Error('TRUSTED_ORIGIN_REQUIRED');
 return{prices,priceBook,origin:origin.origin,webhookSecret:env.STRIPE_WEBHOOK_SECRET,key:env.STRIPE_SECRET_KEY};
}
function createSandboxBilling({env,store,resolveUser,clock=()=>Math.floor(Date.now()/1000),httpClient}){
 const config=configuration(env);
 if(!['ISOLATED_TEST_FIXTURE','PRIVATE_SANDBOX'].includes(store?.scope)||typeof resolveUser!=='function')throw Error('ACCOUNT_AND_ISOLATED_STORE_REQUIRED');
 const developerPlans=new Set(Object.keys(config.priceBook).filter(key=>TIERS[config.priceBook[key].tier].includes('developer_api')));
 const quota=env.RADAR_TEST_DEVELOPER_REQUESTS_PER_MINUTE;
 const developerLimit=quota!==undefined&&/^[1-9][0-9]{0,2}$/.test(quota)?Number(quota):0;
 // Optional tier ceilings only narrow the existing global TEST quota.
 const ceilings=new Map();
 for(const plan of developerPlans){
  const tier=config.priceBook[plan].tier.toUpperCase();
  const cap=env['RADAR_TEST_'+tier+'_REQUESTS_PER_MINUTE'];
  if(cap===undefined)continue;
  if(!/^[1-9][0-9]{0,2}$/.test(cap)||Number(cap)>developerLimit)throw Error('INVALID_TIER_CEILING');
  ceilings.set(plan,Number(cap));
 }
 const stripe=new Stripe(config.key,{maxNetworkRetries:0,timeout:5000,...(httpClient?{httpClient}:{})}); // SDK default version; no guessed API override.
 if(Stripe.PACKAGE_VERSION!=='23.2.0')throw Error('SDK_VERSION_NOT_VALIDATED');
 let queue=Promise.resolve();const pending=new Map(),last=new Map();
 const customer=uid=>{const value=store.customer(uid);if(!value)throw Error('CUSTOMER_MAPPING_REQUIRED');return value;};
 function paidPeriod(sub, now){
  const items=sub.items?.data;let plan='free',until=0;
  if(Array.isArray(items)&&items.length===1&&!sub.items.has_more){
   const item=items[0],price=item.price;
   const tier=Object.keys(config.prices).find(k=>config.prices[k]===price?.id);
   until=item.current_period_end;
   // A scheduled cancellation may precede the invoiced period boundary.
   if(sub.cancel_at!=null){
    if(!Number.isSafeInteger(sub.cancel_at)||!Number.isSafeInteger(until))return {plan:'free',until:0};
    until=Math.min(until,sub.cancel_at);
   }
   if(sub.ended_at!=null||item.current_period_start!=null&&
      (!Number.isSafeInteger(item.current_period_start)||item.current_period_start>now))
    return {plan:'free',until:0};
   const invoice=sub.latest_invoice;
   const modern=invoice?.parent?.subscription_details?.subscription;
   const legacy=invoice?.subscription;
   const bound=(modern===sub.id||legacy===sub.id)&&(modern==null||modern===sub.id)&&(legacy==null||legacy===sub.id);
   // The previous plan's paid invoice must not unlock an unbilled upgrade.
   // Stripe can include a credit for the prior price and a new-price line.
   // Real sandbox responses must prove the current invoice item. Legacy
   // isolated fixtures can omit the collection but cannot bypass a contradiction.
   const strict=store.scope==='PRIVATE_SANDBOX';
   if(strict&&(!invoice?.lines||!/^si_[A-Za-z0-9]+$/.test(item.id||'')||
       !Number.isSafeInteger(item.current_period_start)||invoice.amount_remaining!==0||
       invoice.currency!==price?.currency))return {plan:'free',until:0};
   if(invoice?.lines!==undefined){
    const lines=invoice.lines;
    const billed=Array.isArray(lines?.data)&&lines.has_more===false&&lines.data.some(line=>{
     const details=line?.parent?.subscription_item_details;
     const id=line?.pricing?.price_details?.price;
     const old=line?.price?.id;
     if(strict&&((details?.subscription_item??line.subscription_item)!==item.id||
         line.period?.start<item.current_period_start||line.livemode!==false||
         line.quantity!==1||line.amount<=0))return false;
     return (id===price?.id||old===price?.id)&&price?.id&&
      (id==null||id===price.id)&&(old==null||old===price.id)&&
      (details?.subscription==null||details.subscription===sub.id)&&
      (details?.subscription_item==null||details.subscription_item===item.id)&&
      (line.subscription_item==null||line.subscription_item===item.id)&&
      Number.isSafeInteger(line.amount)&&line.amount>=0&&line.currency===price.currency&&
      Number.isSafeInteger(line.period?.start)&&line.period.start<=now&&
      line.period.end===item.current_period_end;
    });
    if(!billed)return {plan:'free',until:0};
   }
   // A paid label cannot override contradictory collection or currency evidence.
   if(invoice&&((invoice.amount_remaining!==undefined&&invoice.amount_remaining!==0)||
       (invoice.paid!==undefined&&invoice.paid!==true)||
       (invoice.currency!==undefined&&invoice.currency!==price?.currency)||
       (invoice.currency!==undefined&&sub.currency!==undefined&&invoice.currency!==sub.currency)))
    return {plan:'free',until:0};
   if(item.quantity===1&&matchesPrice(price,config.prices[tier],config.priceBook[tier])&&sub.status==='active'&&
    !sub.pause_collection&&sub.latest_invoice?.status==='paid'&&
    invoice.livemode===false&&invoice.customer===sub.customer&&bound&&Number.isSafeInteger(until)&&until>now)plan=tier;
  }
  return {plan,until};
 }
 function takeRequestSlot(account,now){
  for(const [id,stamp] of last)if(now-stamp>60)last.delete(id);
  if(last.size>=256||pending.size>=2)return 'SANDBOX_BUDGET';
  if(last.has(account)&&now-last.get(account)<30)return 'SANDBOX_COOLDOWN';
  last.set(account,now);
  return null;
 }
 async function accountPlan(uid, mappedCustomer){
  const now=clock(),plan=store.access(uid,now);
  if(plan!=='free'||!mappedCustomer)return plan;
  const previous=store.paidState(uid);
  if(!previous||!Object.hasOwn(config.prices,previous.plan)||previous.until<=now||
      previous.verified>now||!/^sub_[a-zA-Z0-9]+$/.test(previous.subscription||''))return 'free';

  const key='account-refresh:'+uid;
  if(!pending.has(key)){
   if(takeRequestSlot(key,now))return 'free';
   const refresh=(async()=>{
    try{
     const sub=await stripe.subscriptions.retrieve(previous.subscription,{expand:['latest_invoice']});
     if(sub.id!==previous.subscription||sub.livemode!==false||
        sub.customer!==mappedCustomer||store.customer(uid)!==mappedCustomer||
        (sub.metadata?.radar_user_id&&sub.metadata.radar_user_id!==uid))return;
     const checkedAt=clock(),period=paidPeriod(sub,checkedAt);
     // A read may confirm an existing paid period. Only a signed webhook may change it.
     if(period.plan===previous.plan&&period.until===previous.until)
      store.refreshPaidState(previous,checkedAt);
    }catch{/* Leave stale evidence unverified. */}
   })().finally(()=>pending.delete(key));
   pending.set(key,refresh);
  }
  await pending.get(key);
  return store.access(uid,clock());
 }

 async function canonical(event,digest){
  if(store.seen(event.id,digest))return;
  const object=event.data?.object;
  if(event.type==='checkout.session.expired'){
   if(!/^cs_test_[a-zA-Z0-9]+$/.test(object?.id||''))throw Error('TEST_SESSION_REQUIRED');
   const session=await stripe.checkout.sessions.retrieve(object.id),uid=session.client_reference_id;
   if(session.id!==object.id||session.livemode!==false||session.mode!=='subscription'||session.status!=='expired'||session.payment_status!=='unpaid'||session.subscription!=null||!/^[a-zA-Z0-9_-]{1,80}$/.test(uid||''))throw Error('VERIFIED_EXPIRY_REQUIRED');
   const intent=store.intent(uid),mapped=store.customer(uid);
   if(!intent||intent.session!==session.id||intent.intent!==session.metadata?.radar_checkout_intent||(mapped&&session.customer!==mapped)||(!mapped&&session.customer!=null))throw Error('CHECKOUT_EXPIRY_CONFLICT');
   store.expireIntent(event,digest,{uid,intent:intent.intent,session:session.id});return;
  }
  const legacy=object?.subscription,modern=object?.parent?.subscription_details?.subscription;
  if(legacy&&modern&&legacy!==modern)throw Error('SUBSCRIPTION_ID_CONFLICT');
  const id=event.type.startsWith('customer.subscription.')?object?.id:legacy||modern;
  if(!/^sub_[a-zA-Z0-9]+$/.test(id||''))throw Error('SUBSCRIPTION_ID_REQUIRED');
  const sub=await stripe.subscriptions.retrieve(id,{expand:['latest_invoice']});
  if(sub.livemode!==false||sub.id!==id||!/^cus_[a-zA-Z0-9]+$/.test(sub.customer||'')||(object?.customer&&object.customer!==sub.customer))throw Error('TEST_SUBSCRIPTION_REQUIRED');
  let uid=store.user(sub.customer),binding=null;
  if(event.type==='checkout.session.completed'){
   if(!/^cs_test_[a-zA-Z0-9]+$/.test(object?.id||''))throw Error('TEST_SESSION_REQUIRED');
   const session=await stripe.checkout.sessions.retrieve(object.id);
   if(session.id!==object.id||session.livemode!==false||session.mode!=='subscription'||session.status!=='complete'||session.payment_status!=='paid'||session.subscription!==id||session.customer!==sub.customer)throw Error('CHECKOUT_COMPLETION_REQUIRED');
   const owner=session.client_reference_id;
   if(!/^[a-zA-Z0-9_-]{1,80}$/.test(owner||'')||sub.metadata?.radar_user_id!==owner||(uid&&uid!==owner))throw Error('CHECKOUT_OWNER_CONFLICT');
   const intent=store.intent(owner);
   if(!intent||intent.intent!==session.metadata?.radar_checkout_intent||sub.metadata?.radar_checkout_intent!==intent.intent)throw Error('CHECKOUT_INTENT_REQUIRED');
   if(intent.session!==null&&intent.session!==session.id)throw Error('CHECKOUT_SESSION_CONFLICT');
   // A signed completion can arrive after Stripe accepted a request whose reply was lost.
   // Require the server-recorded intent and the original Stripe session creation window.
   if(intent.session===null&&(!Number.isSafeInteger(session.created)||
      session.created<intent.created-60||session.created>intent.created+3600))throw Error('CHECKOUT_SESSION_OUTSIDE_INTENT_WINDOW');
   uid=owner;binding={customer:sub.customer,intent:intent.intent,session:session.id,plan:intent.plan};
  }
  if(!uid||(sub.metadata?.radar_user_id&&sub.metadata.radar_user_id!==uid))throw Error('CUSTOMER_MAPPING_REQUIRED');
  if(!binding&&store.intent(uid)&&!store.hasSubscription(uid))throw Error('CHECKOUT_COMPLETION_REQUIRED');
  const {plan,until}=paidPeriod(sub,clock());
  if(binding&&plan!==binding.plan)throw Error('CHECKOUT_PLAN_MISMATCH');
  store.apply(event,digest,{uid,subscription:id,plan,until:Number.isSafeInteger(until)?until:0},clock(),binding);
 }
 async function handle(req,res,url,json){
  const webhook=url.pathname==='/api/billing/stripe-webhook';
  if(!webhook&&!['/api/billing/checkout','/api/billing/portal','/api/billing/account','/api/billing/invoices','/api/billing/developer-keys','/api/billing/developer-probe'].includes(url.pathname))return json(404,{status:'NOT_FOUND'});
  if(url.search)return json(400,{status:'INVALID_REQUEST'});
  try{
   if(url.pathname==='/api/billing/developer-probe'){
    if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
    if(!developerLimit)return json(503,{status:'DEVELOPER_FIXTURE_DISABLED'});
    const result=store.admitDeveloperRequest(req.headers['x-radar-developer-key'],clock(),developerLimit,developerPlans,ceilings);
    const code={ADMITTED:200,KEY_REQUIRED:401,ENTITLEMENT_REQUIRED:403,RETRY_LATER:429}[result.status];
    return json(code,{test_mode:true,scope:'SYNTHETIC_PROBE_ONLY',...result},
     result.retry_after?{'Retry-After':String(result.retry_after)}:undefined);
   }
   if(webhook){
    if(req.method!=='POST')return json(405,{status:'METHOD_NOT_ALLOWED'});
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(415,{status:'JSON_REQUIRED'});
    const raw=await rawBody(req);let event;
    try{event=stripe.webhooks.constructEvent(raw,req.headers['stripe-signature'],config.webhookSecret,300);}catch{return json(400,{status:'INVALID_SIGNATURE'});}
    if(event.api_version!==Stripe.API_VERSION)return json(400,{status:'SNAPSHOT_API_VERSION_REQUIRED'});
    if(event.livemode!==false||!/^evt_[a-zA-Z0-9]+$/.test(event.id||'')||!Number.isSafeInteger(event.created)||event.created<=0||event.created>clock()+300)return json(400,{status:'TEST_EVENT_REQUIRED'});
    const supported=['checkout.session.completed','checkout.session.expired','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.paid','invoice.payment_failed','invoice.payment_action_required'];
    if(!supported.includes(event.type))return json(200,{received:true,ignored:true});
    const task=queue.then(()=>canonical(event,hash(raw)));queue=task.catch(()=>{});await task;
    return json(200,{received:true,test_mode:true});
   }
   const user=await resolveUser(req);
   if(!user||!/^[a-zA-Z0-9_-]{1,80}$/.test(user.id||''))return json(403,{status:'CUSTOMER_AUTH_REQUIRED'});
   const uid=user.id;
   // Trusted identities can inspect Free Research before any Stripe customer exists.
   if(url.pathname==='/api/billing/account'){
    if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
    const mappedCustomer=store.customer(uid),plan=await accountPlan(uid,mappedCustomer);
    if(store.customer(uid)!==mappedCustomer)throw Error('CUSTOMER_CHANGED');
    const mapped=!!mappedCustomer;
    const tier=plan==='free'?'free':config.priceBook[plan]?.tier;
    if(!tier||!Object.hasOwn(TIERS,tier))throw Error('INVALID_ACCOUNT_PLAN');
    const checkoutState=store.hasSubscription(uid)?'SUBSCRIPTION_RECORDED':store.intent(uid)?'CHECKOUT_AWAITING_RECONCILIATION':'NO_CHECKOUT_RECORDED';
    return json(200,{test_mode:true,plan,features:[...new Set([...TIERS.free,...TIERS[tier]])],critical_risk_warnings:true,customer_mapped:mapped,checkout_state:checkoutState,product_access_verified:false});
   }
   if(url.pathname==='/api/billing/developer-keys'){
    if(req.method!=='POST')return json(405,{status:'METHOD_NOT_ALLOWED'});
    if(!developerLimit)return json(503,{status:'DEVELOPER_FIXTURE_DISABLED'});
    if(req.headers.origin!==config.origin||String(req.headers['content-type']||'').split(';')[0]!=='application/json')
     return json(403,{status:'ORIGIN_OR_CONTENT_TYPE_REJECTED'});
    const body=JSON.parse((await rawBody(req)).toString('utf8'));
    const action=body?.action;
    const validCreate=action==='create'&&Object.keys(body).length===1;
    const validRevoke=action==='revoke'&&Object.keys(body).length===2&&typeof body.key_id==='string'&&/^[a-f0-9]{24}$/.test(body.key_id);
    if(!validCreate&&!validRevoke)return json(400,{status:'INVALID_REQUEST'});
    const result=store.developerKey(uid,action,body.key_id,clock(),developerPlans);
    const code={CREATED:201,REVOKED:200,NOT_FOUND:404,ENTITLEMENT_REQUIRED:403,KEY_LIMIT:409}[result.status];
    return json(code,{test_mode:true,...result});
   }
   const checkout=url.pathname.endsWith('/checkout');
   const cus=checkout?store.customer(uid):customer(uid);
   if(url.pathname==='/api/billing/invoices'){
    if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
    const result=await stripe.invoices.list({customer:cus,limit:10});
    if(store.customer(uid)!==cus||!Array.isArray(result.data)||result.data.length>10||result.data.some(i=>i.livemode!==false||i.customer!==cus))throw Error('TEST_INVOICES_REQUIRED');
    return json(200,{test_mode:true,invoices:result.data.map(i=>({id:i.id,status:i.status,currency:i.currency}))});
   }
   if(req.method!=='POST')return json(405,{status:'METHOD_NOT_ALLOWED'});
   if(req.headers.origin!==config.origin||!String(req.headers['content-type']||'').startsWith('application/json'))return json(403,{status:'ORIGIN_OR_CONTENT_TYPE_REJECTED'});
   const body=JSON.parse((await rawBody(req)).toString('utf8'));
   if(!body||Array.isArray(body)||typeof body!=='object')return json(400,{status:'INVALID_REQUEST'});
   const nonce=req.headers['idempotency-key'];if(!/^[a-f0-9-]{36}$/.test(nonce||''))return json(400,{status:'IDEMPOTENCY_KEY_REQUIRED'});
   const plan=body.plan;
   if(url.pathname.endsWith('/checkout')&&(typeof plan!=='string'||!Object.hasOwn(config.prices,plan)||Object.keys(body).some(k=>k!=='plan')))return json(400,{status:'PLAN_NOT_ALLOWED'});
   if(url.pathname.endsWith('/portal')&&Object.keys(body).length)return json(400,{status:'INVALID_REQUEST'});
   if(url.pathname.endsWith('/checkout')&&store.hasSubscription(uid))return json(409,{status:'EXISTING_SUBSCRIPTION_USE_PORTAL'});
   const key=hash(JSON.stringify([uid,url.pathname,plan,nonce]));
   if(pending.has(key)){const session=await pending.get(key);if(store.customer(uid)!==cus)throw Error('CUSTOMER_CHANGED');return json(200,{test_mode:true,url:session.url});}
   const hold=takeRequestSlot(uid,clock());
   if(hold)return json(429,{status:hold});
   const task=(async()=>{
    let session;
    if(url.pathname.endsWith('/portal')){
     const return_url=config.origin+'/research.html';
     session=await stripe.billingPortal.sessions.create({customer:cus,return_url},{idempotencyKey:key});
     if(session.livemode!==false||session.customer!==cus||session.return_url!==return_url||
        !/^bps_[A-Za-z0-9]+$/.test(session.id||''))throw Error('PORTAL_SCOPE');
    }
    else{
     const intent=store.intent(uid);
     if(intent&&intent.intent!==key)throw Error('CHECKOUT_INTENT_HELD');
     const price=await stripe.prices.retrieve(config.prices[plan]);
     if(!matchesPrice(price,config.prices[plan],config.priceBook[plan]))throw Error('TEST_RECURRING_PRICE_REQUIRED');
     // Reserve only after read-only preflight, and atomically before creating a session.
     store.reserveIntent(uid,key,plan,clock());
     const metadata={radar_user_id:uid,radar_checkout_intent:key};
     session=await stripe.checkout.sessions.create({ui_mode:'hosted_page',mode:'subscription',billing_address_collection:'auto',phone_number_collection:{enabled:false},automatic_tax:{enabled:false},allow_promotion_codes:false,payment_method_collection:'always',submit_type:'auto',name_collection:{individual:{enabled:true,optional:true}},origin_context:'web',integration_identifier:'hosted_web_0001',...(cus?{customer:cus}:{}),metadata:{radar_checkout_intent:key},client_reference_id:uid,subscription_data:{metadata},line_items:[{price:config.prices[plan],quantity:1}],success_url:config.origin+'/research.html?billing=returned',cancel_url:config.origin+'/research.html?billing=cancelled'},{idempotencyKey:key});
     if(session.livemode!==false||session.mode!=='subscription'||session.client_reference_id!==uid||
        (session.customer||null)!==(cus||null)||session.metadata?.radar_checkout_intent!==key||
        !session.id?.startsWith('cs_'+'test_'))throw Error('TEST_SESSION_REQUIRED');
    }
    if(store.customer(uid)!==cus)throw Error('CUSTOMER_CHANGED');
    const dest=new URL(session.url),host=url.pathname.endsWith('/portal')?'billing.stripe.com':'checkout.stripe.com';
    if(dest.protocol!=='https:'||dest.hostname!==host||dest.username||dest.password||dest.port)throw Error('UNTRUSTED_STRIPE_URL');
    if(checkout)store.recordSession(uid,key,session.id);
    return session;
   })();pending.set(key,task);
   try{const session=await task;if(store.customer(uid)!==cus)throw Error('CUSTOMER_CHANGED');return json(200,{test_mode:true,url:session.url});}finally{pending.delete(key);}
  }catch{return json(503,{status:'SANDBOX_UNAVAILABLE',access_granted:false});}
 }
 return{handle,recordUsage:(...args)=>store.recordUsage(...args),
  admitDeveloperMarket:secret=>developerLimit
   ?store.admitDeveloperRequest(secret,clock(),developerLimit,developerPlans,ceilings)
   :{status:'DEVELOPER_FIXTURE_DISABLED'}};
}
module.exports={createSandboxBilling,configuration,TIERS};
