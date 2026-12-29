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
