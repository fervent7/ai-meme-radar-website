'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {viewModel,pviSummary}=require('./passport-preview.js');
const fixture=JSON.parse(fs.readFileSync('passport-preview-fixture.json','utf8'));
test('PVI source inspector never issues proof across current expiry revocation unknown',()=>{
 for(const key of ['current','expired','revoked','unknown']){const row=viewModel(fixture,key).row,p=pviSummary(row);
 assert.equal(p.issuance_status,'NOT_ISSUED');assert.equal(p.evidence_state,row.state);assert.equal(p.required,3);
 assert.equal(p.current,row.checks.filter(c=>c.state==='CURRENT_RECORDED_CHECK').length);
 assert.equal(p.proof_verified,false);assert.equal(p.transaction_authorized,false);assert.equal(p.security_clearance,false);}
});
test('PVI and eight-phase interfaces use local assets and retain honest labels',()=>{
 const html=fs.readFileSync('intelligence.html','utf8'),road=fs.readFileSync('roadmap.html','utf8'),css=fs.readFileSync('pvi.css','utf8');
 assert.match(html,/PROOF OF VERIFIED INTELLIGENCE/);assert.match(html,/Synthetic test data/);assert.match(road,/Proof of Verified Intelligence/);
 assert.match(road,/roadmap-inspector.js/);assert.match(css,/brand-icon-192.png/);assert.doesNotMatch(css,/@import|https:/);
 assert.doesNotMatch(html,/Programmable Layer|cdn.tailwindcss/);
});

test('test gateway serves new local interface assets only after authentication',async()=>{
 const {testServer}=require('./website-test-server.cjs');
 const server=testServer({password:'fixture-password',radarKey:'different-fixture-key',request:()=>{throw Error('no provider');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{for(const [path,type] of [['/pvi.css','text/css'],['/roadmap-inspector.js','application/javascript']]){
  const denied=await fetch(origin+path);assert.equal(denied.status,401);
  const response=await fetch(origin+path,{headers:{Authorization:'Basic '+Buffer.from('reviewer:fixture-password').toString('base64')}});
  assert.equal(response.status,200);assert.ok(response.headers.get('content-type').startsWith(type));
  assert.match(response.headers.get('cache-control'),/no-store/);assert.ok((await response.text()).length>100);
 }}finally{await new Promise(resolve=>server.close(resolve));}
});
