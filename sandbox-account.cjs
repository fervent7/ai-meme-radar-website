'use strict';
const {createHash,createPublicKey,verify}=require('node:crypto');

// A separate TEST identity issuer sets this host-only, HttpOnly, Secure cookie.
// No bearer or customer identifier supplied in a form is a login.
function accountResolver(env,clock=()=>Math.floor(Date.now()/1000)){
 const issuer=env.RADAR_SANDBOX_ISSUER, audience=env.STRIPE_TEST_RETURN_ORIGIN;
 if(!issuer||new URL(issuer).origin!==issuer||!issuer.startsWith('https://')||
    !audience||new URL(audience).origin!==audience||!audience.startsWith('https://'))
  throw Error('SANDBOX_IDENTITY_SCOPE');
 const pem=env.RADAR_SANDBOX_ISSUER_PUBLIC_KEY;
 if(!pem?.startsWith('-----BEGIN PUBLIC KEY-----'))throw Error('PUBLIC_KEY_REQUIRED');
 const key=createPublicKey(pem);
 if(key.asymmetricKeyType!=='ed25519')throw Error('ED25519_REQUIRED');
 return async req=>{
  try{
   const cookies=(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith('__Host-radar-sandbox='));
   if(cookies.length!==1||cookies[0].length>4096)return null;
   const parts=cookies[0].slice('__Host-radar-sandbox='.length).split('.');
   if(parts.length!==3||!parts.every(s=>/^[A-Za-z0-9_-]+$/.test(s)&&Buffer.from(s,'base64url').toString('base64url')===s))return null;
   const [header,body,signature]=parts;
   if(!verify(null,Buffer.from(header+'.'+body),key,Buffer.from(signature,'base64url')))return null;
   const h=JSON.parse(Buffer.from(header,'base64url'));
   if(h.alg!=='EdDSA'||h.typ!=='JWT'||Object.keys(h).some(k=>!['alg','typ'].includes(k)))return null;
   const c=JSON.parse(Buffer.from(body,'base64url')),now=clock();
   if(c.iss!==issuer||c.aud!==audience||c.purpose!=='sandbox-billing'||typeof c.sub!=='string'||
      !/^[A-Za-z0-9_-]{1,128}$/.test(c.sub)||![c.iat,c.exp,c.nbf??c.iat].every(Number.isSafeInteger)||
      c.iat>now||(c.nbf??c.iat)>now||c.exp<=now||c.exp-c.iat>900)return null;
   return {id:createHash('sha256').update(JSON.stringify([issuer,c.sub])).digest('hex')};
  }catch{return null;}
 };
}
function sandboxAdapter(env){
 if(env.RADAR_STRIPE_SANDBOX_ENABLED!=='true')return null;
 if(env.RENDER_SERVICE_NAME!=='ai-meme-radar-research-gateway-test'||
    env.STRIPE_TEST_RETURN_ORIGIN!=='https://ai-meme-radar-research-gateway-test.onrender.com'||
    env.RADAR_STRIPE_TEST_CATALOGUE!=='proposed_usd'||Object.keys(env).some(k=>k.startsWith('STRIPE_TEST_AMOUNT_')))throw Error('SANDBOX_GATEWAY_REQUIRED');
 const resolveUser=accountResolver(env);
 const {createSandboxBilling,configuration}=require('./stripe-sandbox.cjs');
 configuration(env);
 const store=require('./stripe-fixture-store.cjs').openSandboxStore(env);
 try{
  const billing=createSandboxBilling({env,store,resolveUser});
  const login=require('./sandbox-login.cjs').sandboxLogin(env,store,resolveUser);
  if(!login)return billing;
  return {...billing,loginEnabled:true,handle:(req,res,url,json)=>url.pathname.startsWith('/api/billing/identity/')
   ?login(req,res,url,json):billing.handle(req,res,url,json)};
 }
 catch(e){store.close();throw e;}
}
module.exports={accountResolver,sandboxAdapter};
