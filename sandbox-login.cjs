'use strict';
const {randomBytes,createHash}=require('node:crypto');
const stateCookie='__Host-radar-login=';
const prefix='/api/billing/identity/';
function sandboxLogin(env,store,resolveUser,clock=()=>Math.floor(Date.now()/1000)){
 const issuer=env.RADAR_SANDBOX_ISSUER,origin=env.STRIPE_TEST_RETURN_ORIGIN;
 if(!env.RADAR_SANDBOX_LOGIN_URL)return null;
 const login=new URL(env.RADAR_SANDBOX_LOGIN_URL);
 if(login.origin!==issuer||login.protocol!=='https:'||login.username||login.password||login.search||login.hash||
    !origin.startsWith('https://')||origin===issuer)throw Error('INVALID_LOGIN_SCOPE');
 return async(req,res,url,json)=>{
  const reject=()=>json(403,{status:'SANDBOX_LOGIN_REJECTED',access_granted:false});
  try{
   if(url.search||req.method!=='POST'||req.headers.host!==new URL(origin).host)return reject();
   if(url.pathname===prefix+'start'&&req.headers.origin===origin){
    const nonce=randomBytes(32).toString('base64url'),target=new URL(login);
    target.searchParams.set('nonce',nonce);
    target.searchParams.set('redirect_uri',origin+prefix+'callback');
    return json(200,{login:target.href},{'Set-Cookie':stateCookie+nonce+'; Max-Age=180; Path=/; Secure; HttpOnly; SameSite=None'});
   }
   if(url.pathname!==prefix+'callback'||req.headers.origin!==issuer||
      req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return reject();
   const cookies=(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(stateCookie));
   if(cookies.length!==1)return reject();
   const nonce=cookies[0].slice(stateCookie.length);
   if(!/^[A-Za-z0-9_-]{43}$/.test(nonce))return reject();
   req.setTimeout?.(5000,()=>req.destroy());
   let size=0;const chunks=[];
   for await(const b of req){size+=b.length;if(size>4096)return reject();chunks.push(b);}
   const params=new URLSearchParams(Buffer.concat(chunks).toString());
   const jwt=params.get('assertion');
   if(params.size!==1||!jwt||!/^[A-Za-z0-9_.-]{1,3800}$/.test(jwt))return reject();
   const cookie='__Host-radar-sandbox='+jwt;
   if(!await resolveUser({headers:{cookie}}))return reject();
   const payload=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url'));
   const now=clock();
   if(payload.nonce!==nonce||payload.iat<now-180||payload.exp<=now)return reject();
   if(!store.consumeLogin(createHash('sha256').update(nonce).digest('hex'),payload.exp,now))return reject();
   return json(303,{}, {'Location':'/products.html#account-review','Set-Cookie':[
    stateCookie+'; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=None',
    cookie+'; Max-Age='+(payload.exp-now)+'; Path=/; Secure; HttpOnly; SameSite=Strict']});
  }catch{return reject();}
 };
}
module.exports={sandboxLogin};
