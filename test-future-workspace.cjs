'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events');
const {model,CHAINS}=require('./future-workspace.js');
const {testServer}=require('./website-test-server.cjs');
test('each proposed chain has independent unverified requirements without inherited private acceptance',()=>{
 for(const chain of Object.keys(CHAINS)){
  const data=model(chain,'engine');assert.equal(data.chain,chain);assert.equal(data.phase,5);assert.equal(data.criteria.length,8);
  assert.equal(data.execution_available,false);assert.equal(data.acceptance_verified,false);assert.equal(data.private_bot_integrated,false);assert.equal(data.availability,'PLANNED_NOT_AVAILABLE');
  assert.ok(data.criteria.every(c=>c.state==='NOT_VERIFIED'&&c.evidence===null));
 }
 const modified=model('bsc','engine');modified.criteria[0].state='ACCEPTED';assert.equal(model('bsc','engine').criteria[0].state,'NOT_VERIFIED');
 for(const chain of ['unknown','BSC','__proto__'])assert.throws(()=>model(chain,'engine'),/INVALID_FUTURE_SCOPE/);
 assert.throws(()=>model('bsc','activate'),/INVALID_FUTURE_SCOPE/);
});
test('token feasibility has no issuance network, token or payment-dependent risk clearance',()=>{
 const data=model('solana','utility');assert.equal(data.phase,6);assert.equal(data.chain,null);assert.equal(data.token_issued,false);assert.equal(data.criteria.length,5);
 assert.match(data.criteria.find(c=>c.id==='integrity').requirement,/critical risk warnings/);assert.match(data.criteria.find(c=>c.id==='economics').requirement,/No promised returns/);
 assert.ok(data.criteria.every(c=>c.state==='NOT_VERIFIED'));
});
test('future page and script retain test authentication, original branding and zero upstream calls',async t=>{
 const server=testServer({password:'future-fixture',radarKey:'backend-fixture',request:async()=>assert.fail('Future inspector must not call upstream')});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const origin='http://127.0.0.1:'+server.address().port,headers={authorization:'Basic '+Buffer.from('reviewer:future-fixture').toString('base64')};
 for(const path of ['/future.html','/future-workspace.js']){assert.equal((await fetch(origin+path)).status,401);assert.equal((await fetch(origin+path,{headers})).status,200);}
 const html=await(await fetch(origin+'/future.html',{headers})).text();assert.equal([...html.matchAll(/<h1[ >]/g)].length,1);assert.match(html,/brand-wordmark.webp/);assert.match(html,/Future · not available/);assert.match(html,/private wallets, credentials and historical tests do not become public service acceptance/);
 assert.deepEqual([...html.matchAll(/data-nav-section="([a-z]+)"/g)].map(m=>m[1]),['home','research','automation','ecosystem','developers','investors']);
 assert.doesNotMatch(html,/<input|type="submit"|seed phrase|api key/i);
});
