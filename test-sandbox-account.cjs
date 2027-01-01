'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {accountResolver,sandboxAdapter}=require('./sandbox-account.cjs');
test('sandbox identity requires separate current signed account scope',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const env={RADAR_SANDBOX_ISSUER:'https://accounts.invalid',STRIPE_TEST_RETURN_ORIGIN:'https://terminal.invalid',
  RADAR_SANDBOX_ISSUER_PUBLIC_KEY:publicKey.export({format:'pem',type:'spki'})};
 const resolve=accountResolver(env,()=>100);
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 function cookie(patch={}){
  const payload=encode({alg:'EdDSA',typ:'JWT'})+'.'+encode({sub:'alice',iss:env.RADAR_SANDBOX_ISSUER,aud:env.STRIPE_TEST_RETURN_ORIGIN,
   purpose:'sandbox-billing',iat:95,exp:150,...patch});
  return '__Host-radar-sandbox='+payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
 }
 const read=cookie=>resolve({headers:{cookie,authorization:'Basic reviewer'}});
 const a=await read(cookie());
 assert.match(a.id,/^[a-f0-9]{64}$/);assert.notEqual(a.id,(await read(cookie({sub:'bob'}))).id);
 for(const patch of [{purpose:'other'},{iss:'other'},{aud:'other'},{exp:100},{iat:101},{nbf:101},{exp:1200}])
  assert.equal(await read(cookie(patch)),null);
 for(const token of ['',cookie()+'; '+cookie(),cookie().slice(0,-6)])assert.equal(await read(token),null);
});
test('missing private volume or wrong gateway never enables sandbox',()=>{
 assert.equal(sandboxAdapter({}),null);
 assert.throws(()=>sandboxAdapter({RADAR_STRIPE_SANDBOX_ENABLED:'true'}),/GATEWAY/);
 assert.throws(()=>require('./stripe-fixture-store.cjs').openSandboxStore({}),/PRIVATE_VOLUME/);
});
test('hosted identity exchange binds origin, browser nonce and signed assertion across storage restart',async t=>{
 const {mkdtempSync,rmSync}=require('node:fs'),{join}=require('node:path');
 const folder=mkdtempSync(join(require('node:os').tmpdir(),'radar-stripe-fixture-'));
 const {FixtureStore}=require('./stripe-fixture-store.cjs');
 const open=()=>new FixtureStore(join(folder,'state.sqlite'));
 let store=open();t.after(()=>{store.close();rmSync(folder,{recursive:true});});
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const origin='https://terminal.invalid',issuer='https://accounts.invalid';
 const env={RADAR_SANDBOX_ISSUER:issuer,STRIPE_TEST_RETURN_ORIGIN:origin,RADAR_SANDBOX_LOGIN_URL:issuer+'/login',
  RADAR_SANDBOX_ISSUER_PUBLIC_KEY:publicKey.export({format:'pem',type:'spki'})};
 const clock=()=>100,resolve=accountResolver(env,clock);
 const {sandboxLogin}=require('./sandbox-login.cjs');
 const handle=async(name,source,cookie='',assertion='')=>{
  const req=require('node:stream').Readable.from([Buffer.from(new URLSearchParams({assertion}).toString())]);
  req.method='POST';req.headers={origin:source,host:'terminal.invalid',cookie,'content-type':'application/x-www-form-urlencoded'};
  return sandboxLogin(env,store,resolve,clock)(req,{},new URL('/api/billing/identity/'+name,origin),(status,body,headers)=>({status,body,headers}));
 };
 const start=await handle('start',origin);
 assert.equal(start.status,200);
 const cookie=start.headers['Set-Cookie'].split(';')[0],nonce=new URL(start.body.login).searchParams.get('nonce');
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const payload=encode({alg:'EdDSA',typ:'JWT'})+'.'+encode({sub:'alice',iss:issuer,aud:origin,
   purpose:'sandbox-billing',iat:95,exp:150,nonce});
 const jwt=payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
 for(const args of [[origin,cookie,jwt],[issuer,cookie+'X',jwt],[issuer,cookie,jwt+'X']])
  assert.equal((await handle('callback',...args)).status,403);
 const logged=await handle('callback',issuer,cookie,jwt);
 assert.equal(logged.status,303);
 assert.match(logged.headers['Set-Cookie'][1],/Secure; HttpOnly; SameSite=Strict$/);
 store.close();store=open();
 assert.equal((await handle('callback',issuer,cookie,jwt)).status,403);
});
