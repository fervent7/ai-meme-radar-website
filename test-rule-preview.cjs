'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {once}=require('node:events');const fixture=require('./test-fixtures/rule-preview-gateway-v1.json');
const {ruleModel,projectResult}=require('./rule-model.cjs');const {testServer}=require('./website-test-server.cjs');
const auth='Basic '+Buffer.from('reviewer:fixture-login').toString('base64');
function current(){const r=structuredClone(fixture.response),now=Date.now();r.evaluated_at_utc=new Date(now).toISOString();for(const c of r.conditions)c.observed_at_utc=new Date(now-1000).toISOString();return r;}
async function start(t,request){const server=testServer({password:'fixture-login',radarKey:'backend-only',request});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});const origin='http://127.0.0.1:'+server.address().port;return{origin,headers:{authorization:auth,origin,'content-type':'application/json','x-radar-research-preview':'1'}};}
test('shared actual-backend contract is read-only and validates original source clocks',()=>{
 assert.equal(fixture.fixture_scope,'SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_EVIDENCE');
 const result=projectResult(fixture.response,fixture.rule,Date.parse(fixture.response.evaluated_at_utc));
 assert.equal(result.status,'EVALUATED');assert.equal(result.transaction_authorized,false);assert.equal(result.notification_enabled,false);
 assert.equal(result.conditions[0].source,'Helius getTokenAccounts');
 assert.equal(result.conditions[0].observed_at_utc,fixture.response.conditions[0].observed_at_utc);
 for(const change of [r=>r.target.chain='arbitrum',r=>r.target.token_address='bad',r=>r.conditions[0].threshold=true,r=>r.conditions[0].max_age_seconds=0,r=>r.actions=['send']]){const r=structuredClone(fixture.rule);change(r);assert.throws(()=>ruleModel(r));}
});
test('authenticated POST uses fixed backend, coalesces exact bodies, rejects actions/origins and serves no helper source',async t=>{
 let calls=0;const f=await start(t,async(url,options)=>{calls++;assert.equal(url,'https://ai-meme-radar-verify-test.onrender.com/api/research/rules/evaluate');assert.equal(options.method,'POST');assert.equal(options.headers['X-Radar-Test-Key'],'backend-only');assert.equal(options.headers.Authorization,undefined);assert.equal(options.redirect,'manual');await new Promise(r=>setTimeout(r,15));return Response.json({...current(),private:'DO_NOT_PROJECT'});});
 const url=f.origin+'/api/radar/rules/evaluate',body=JSON.stringify(fixture.rule);
 assert.equal((await fetch(url,{method:'POST',body})).status,401);assert.equal(calls,0);
 assert.equal((await fetch(url,{headers:f.headers})).status,405);
 assert.equal((await fetch(url,{method:'POST',headers:{...f.headers,origin:'https://evil.invalid'},body})).status,403);
 assert.equal((await fetch(url,{method:'POST',headers:f.headers,body:JSON.stringify({...fixture.rule,actions:['send']})})).status,400);assert.equal(calls,0);
 const res=await Promise.all([0,1].map(()=>fetch(url,{method:'POST',headers:f.headers,body})));assert.ok(res.every(x=>x.status===200));assert.equal(calls,1);
 const text=await res[0].text();assert.doesNotMatch(text,/DO_NOT_PROJECT|backend-only/);assert.match(text,/EVALUATED/);
 assert.equal((await fetch(url,{method:'POST',headers:f.headers,body})).status,200);assert.equal(calls,1);
 assert.equal((await fetch(f.origin+'/rule-preview.cjs',{headers:{authorization:auth}})).status,404);
 const page=await fetch(f.origin+'/automation.html',{headers:{authorization:auth}});assert.equal(page.status,200);assert.match(await page.text(),/No rule is saved, scheduled or delivered/);
});
test('wrong identity, forged match, stale evaluation and source failure never become a match',()=>{
 for(const mutate of [r=>r.identity.chain='bsc',r=>r.notification_enabled=true,r=>r.conditions[0].value=null,r=>r.conditions[0].source='https://key.invalid/private',r=>r.evaluated_at_utc='2020-01-01T00:00:00Z']){const r=current();mutate(r);assert.throws(()=>projectResult(r,fixture.rule));}
 const r=current();r.decision='INSUFFICIENT_EVIDENCE';r.reason='EVIDENCE_INCOMPLETE';for(const c of r.conditions){c.decision='INSUFFICIENT_EVIDENCE';c.reason='METRIC_MISSING';c.value=null;c.source=null;c.observed_at_utc=null;}
 assert.equal(projectResult(r,fixture.rule).conditions[0].value,null);
});
test('upstream cooldown prevents repeated evaluation and raw duplicate fields are never satisfied from clean cache',async t=>{
 let calls=0;const f=await start(t,async(_url,options)=>{calls++;assert.equal(options.body.includes('studio'),false);return new Response('',{status:429,headers:{'Retry-After':'7200'}});});
 const url=f.origin+'/api/radar/rules/evaluate',body=JSON.stringify(fixture.rule);
 for(let i=0;i<2;i++){const r=await fetch(url,{method:'POST',headers:f.headers,body});assert.equal(r.status,429);assert.ok(Number(r.headers.get('Retry-After'))>=7199);}
 assert.equal(calls,1);
 let raw='';const g=await start(t,async(_url,options)=>{raw=options.body;return raw.includes('"rule_id": "'+fixture.rule.rule_id+'"')?new Response('',{status:400}):Response.json(current());});
 const good=await fetch(g.origin+'/api/radar/rules/evaluate',{method:'POST',headers:g.headers,body});assert.equal(good.status,200);
 const ambiguous=body.slice(0,-1)+', "rule_id": "'+fixture.rule.rule_id+'"}';
 assert.equal((await fetch(g.origin+'/api/radar/rules/evaluate',{method:'POST',headers:g.headers,body:ambiguous})).status,400);assert.equal(raw,ambiguous);
});
test('timeout clears the pending preview and allows a later bounded manual retry',async t=>{
 let fail=true,calls=0;const f=await start(t,async(_url,{signal})=>{calls++;if(!fail)return Response.json(current());return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Fixture timeout')),{once:true}));});
 const url=f.origin+'/api/radar/rules/evaluate',body=JSON.stringify(fixture.rule);
 const res=await fetch(url,{method:'POST',headers:f.headers,body});assert.equal(res.status,504);assert.equal(calls,1);
 fail=false;assert.equal((await fetch(url,{method:'POST',headers:f.headers,body})).status,200);assert.equal(calls,2);
});
test('one deadline also bounds a stalled response body',async()=>{
 const {Readable}=require('node:stream');const {createRulePreview}=require('./rule-preview.cjs');
 const handle=createRulePreview({key:'fixture',timeoutMs:20,request:async()=>new Response(new ReadableStream({start(){}}))});
 const req=Readable.from([Buffer.from(JSON.stringify(fixture.rule))]);req.method='POST';req.setTimeout=()=>{};
 req.headers={host:'fixture.test',origin:'https://fixture.test','content-type':'application/json','x-radar-research-preview':'1'};
 let code;const keepAlive=setTimeout(()=>{},500);
 try{await handle(req,{},new URL('https://fixture.test/api/radar/rules/evaluate'),(status,data)=>{code=status;assert.equal(data.status,'BACKEND_TIMEOUT');});assert.equal(code,504);}finally{clearTimeout(keepAlive);}
});
