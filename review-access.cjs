'use strict';
// Dedicated TEST Access application only. No account or API entitlement claims.
const {createPublicKey,verify}=require('node:crypto');
const methods={
 GET:new Set(['snapshot','holder-history','onchain-history','history','history-pools','history-targets']),
 POST:new Set(['intelligence','token-scan','rules/evaluate'])
};
function eligible(method,path){
 if(path.startsWith('/api/radar/'))return methods[method]?.has(path.slice(11))===true;
 return method==='GET'&&(path==='/api/public/market'||path.startsWith('/platform/')||
  path.startsWith('/frontend-v4-review/')||/^\/[A-Za-z0-9._-]+\.(js|css|woff2|png|svg)$/.test(path));
}
function reviewerAccess(env,clock=()=>Math.floor(Date.now()/1000)){
 if(env.RENDER_SERVICE_NAME!=='ai-meme-radar-research-gateway-test'||env.RADAR_DYNAMIC_RESEARCH!=='1'||
    env.RADAR_REVIEW_ACCESS_ENABLED!=='1')return null;
 const {RADAR_REVIEW_ISSUER:issuer,RADAR_REVIEW_AUD:aud,RADAR_REVIEW_SUB:sub,
        RADAR_REVIEW_KEY_ID:kid,RADAR_REVIEW_PUBLIC_KEY:pem}=env;
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')||
    !/^[0-9a-f]{64}$/.test(aud||'')||!/^[-a-zA-Z0-9]{16,128}$/.test(sub||'')||
    !/^[A-Za-z0-9_-]{1,128}$/.test(kid||'')||!pem?.startsWith('-----BEGIN PUBLIC KEY-----'))throw Error('REVIEW_CONFIG');
 const key=createPublicKey(pem);
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048)throw Error('REVIEW_KEY');
 return (method,path,token)=>{
  if(!eligible(method,path)||typeof token!=='string'||token.length>8192)return false;
  try{
   const parts=token.split('.');
   if(parts.length!==3||!parts.every(p=>/^[\w-]+$/.test(p)&&Buffer.from(p,'base64url').toString('base64url')===p))return false;
   const [h,p,s]=parts;
   const header=JSON.parse(Buffer.from(h,'base64url'));
   if(header.alg!=='RS256'||header.kid!==kid||header.crit||header.jku||header.jwk||
     !verify('RSA-SHA256',Buffer.from(h+'.'+p),key,Buffer.from(s,'base64url')))return false;
   const c=JSON.parse(Buffer.from(p,'base64url')),now=clock();
   return c.iss===issuer&&c.sub===sub&&c.type==='app'&&Array.isArray(c.aud)&&c.aud.length===1&&c.aud[0]===aud&&
    Number.isSafeInteger(c.iat)&&Number.isSafeInteger(c.exp)&&c.iat<=now&&now<c.exp&&c.exp-c.iat<=3600&&
    (c.nbf===undefined||Number.isSafeInteger(c.nbf)&&c.nbf<=now);
  }catch{return false;}
 };
}
module.exports={reviewerAccess};
