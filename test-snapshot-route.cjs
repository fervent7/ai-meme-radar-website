'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {once}=require('node:events'),{readFileSync}=require('node:fs');
const {testServer}=require('./website-test-server.cjs');
test('snapshot requires website auth, fixed read-only route and server-held backend key',async()=>{
 let calls=0;
 const server=testServer({password:'website-fixture',radarKey:'backend-fixture',revision:'a'.repeat(40),request:async(url,opts)=>{
  calls++;assert.equal(new URL(url).pathname,'/api/research/snapshot');
  assert.equal(opts.headers['X-Radar-Test-Key'],'backend-fixture');
  return Response.json({status:'EMPTY',tokens:[]},{headers:{'X-Radar-Backend-Revision':'b'.repeat(40)}});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const headers={Authorization:'Basic '+Buffer.from('reviewer:website-fixture').toString('base64')};
 try{
  assert.equal((await fetch(base+'/api/radar/snapshot')).status,401);assert.equal(calls,0);
  assert.equal((await fetch(base+'/api/radar/snapshot?url=elsewhere',{headers})).status,400);
  assert.equal((await fetch(base+'/api/radar/snapshot',{headers,method:'POST'})).status,405);assert.equal(calls,0);
  const response=await fetch(base+'/api/radar/snapshot',{headers});
  assert.equal(response.status,200);
  const snapshot=await response.json();
  assert.ok(!JSON.stringify(snapshot).includes('backend-fixture'));
  assert.equal(snapshot.backend_revision,'b'.repeat(40));
  assert.equal(snapshot.gateway_revision,'a'.repeat(40));
  const cached=await (await fetch(base+'/api/radar/snapshot',{headers})).json();
  assert.equal(cached.backend_revision,snapshot.backend_revision);
  assert.equal(calls,1);
  const config=await (await fetch(base+'/config.js',{headers})).text();
  assert.match(config,/RADAR_READONLY_SNAPSHOT_ENABLED = true/);assert.ok(!config.includes('backend-fixture'));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
function home(enabled,reply){
 const elements=new Map();const element=()=>({textContent:'',children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}});
 for(const key of ['healthBadge','connection','statusText','updated','radarNotice','tokenRows'])elements.set(key,element());
 const calls=[];
 const source=readFileSync(__dirname+'/app.js','utf8'),end=source.indexOf("const results=$('researchResults')");
 const context={window:{RADAR_READONLY_SNAPSHOT_ENABLED:enabled},document:{getElementById:id=>elements.get(id),createElement:element},AbortController,setTimeout,clearTimeout,URLSearchParams,
 fetch:async url=>{calls.push(url);return reply;}};
 const load=vm.runInNewContext(source.slice(0,end)+'return load;})()',context);
 return {load,elements,calls};
}
test('static homepage makes zero requests; authenticated homepage never calls scanning status endpoint',async()=>{
 const staticHome=home(false);await staticHome.load();assert.equal(staticHome.calls.length,0);assert.match(staticHome.elements.get('radarNotice').textContent,/does not connect to production/);
 const current=home(true,{ok:true,json:async()=>({status:'READY',scan_completed_at_utc:'2026-11-29T11:00:00Z',tokens:[{address:'0x'+'a'.repeat(40),chain:'bsc',symbol:'FIXTURE'}]})});
 await current.load();assert.deepEqual(current.calls,['/api/radar/snapshot']);
 assert.match(current.elements.get('updated').textContent,/2026-11-29T11:00:00Z/);
 assert.match(current.elements.get('radarNotice').textContent,/does not verify/);
});
