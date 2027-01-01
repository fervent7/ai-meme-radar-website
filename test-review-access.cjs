const test=require('node:test'),assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {reviewerAccess}=require('./review-access.cjs');
const {testServer}=require('./website-test-server.cjs');
const {once}=require('node:events');
test('review app signature and subject required without granting billing access',async t=>{
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const env={RENDER_SERVICE_NAME:'ai-meme-radar-research-gateway-test',RADAR_DYNAMIC_RESEARCH:'1',
  RADAR_REVIEW_ACCESS_ENABLED:'1',RADAR_REVIEW_ISSUER:'https://fixture.cloudflareaccess.com',
  RADAR_REVIEW_AUD:'a'.repeat(64),RADAR_REVIEW_SUB:'b'.repeat(32),RADAR_REVIEW_KEY_ID:'fixture',
  RADAR_REVIEW_PUBLIC_KEY:publicKey.export({format:'pem',type:'spki'})};
 const access=reviewerAccess(env,()=>100);
 assert.equal(reviewerAccess({...env,RENDER_SERVICE_NAME:'production'}),null);
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const token=patch=>{
  const head=encode({alg:'RS256',kid:'fixture'})+'.'+encode({sub:env.RADAR_REVIEW_SUB,iss:env.RADAR_REVIEW_ISSUER,
   type:'app',aud:[env.RADAR_REVIEW_AUD],iat:90,exp:200,...patch});
  return head+'.'+sign('RSA-SHA256',Buffer.from(head),privateKey).toString('base64url');
 };
 for(const patch of [{iat:101},{exp:100},{exp:4000},{nbf:101},{aud:[]},{sub:'other'},{iss:'other'},{type:'org'}])
  assert.equal(access('GET','/platform/',token(patch)),false);
 const jwt=token({});
 assert.equal(access('POST','/api/radar/intelligence',jwt),true);
 assert.equal(access('GET','/platform/',jwt+'a'),false);
 const server=testServer({access,dynamic:true,password:'fixture',radarKey:'backend'});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const headers={'cf-access-jwt-assertion':jwt};
 for(const path of ['/api/billing/account','/api/billing/developer-market','/release-manifest.json','/candidate/'])
  assert.equal((await fetch(root+path,{headers})).status,401);
 const r=await fetch(root+'/platform/',{headers});
 assert.equal(r.status,200);assert.equal((await r.text()).includes(jwt),false);
});
test('edge forwards only the Access assertion to the fixed gateway and strips cookies',async()=>{
 const {forward}=await import('./review-access-edge.mjs');
 const site='https://research-review.aimemeradar.com';
 const options={method:'POST',headers:{Origin:site,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json',
  'Cf-Access-Jwt-Assertion':'fixture','X-Radar-Research':'1',Cookie:'session=private',Authorization:'Basic private'},body:'{}'};
 let count=0;
 const send=async(url,o)=>{
  count++;
  assert.equal(url,'https://ai-meme-radar-research-gateway-test.onrender.com/api/radar/intelligence');
  assert.equal(o.headers.has('cookie'),false);
  assert.equal(o.headers.has('authorization'),false);
  assert.equal(o.headers.get('Cf-Access-Jwt-Assertion'),'fixture');
  return Response.json({status:'PARTIAL'},{headers:{'Set-Cookie':'private','Access-Control-Allow-Origin':'*'}});
 };
 const url=site+'/api/radar/intelligence';
 const r=await forward(new Request(url,options),send);
 assert.equal(r.status,200);assert.equal(r.headers.has('set-cookie'),false);
 assert.equal(r.headers.has('access-control-allow-origin'),false);
 for(const req of [new Request(url),new Request(site+'/api/billing/account',options),
   new Request(url,{...options,headers:{...options.headers,Origin:'https://example.org'}})])
  assert.equal((await forward(req,send)).status,403);
 assert.equal(count,1);
});
