const test=require('node:test'),assert=require('node:assert/strict');
const {testServer}=require('./website-test-server.cjs');
const {once}=require('node:events');
for(const dynamic of [true,false])test('reviewer entry isolation dynamic='+dynamic,async t=>{
 const server=testServer({dynamic,password:'website-fixture',radarKey:'backend-fixture',revision:'a'.repeat(40)});
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port+'/platform/';
 const headers={authorization:'Basic '+Buffer.from('reviewer:website-fixture').toString('base64')};
 for(const file of ['','entry.js','forensics.svg','styles.css']){
  assert.equal((await fetch(root+file)).status,401);
  const r=await fetch(root+file,{headers});
  assert.equal(r.status,dynamic?200:404);
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.match(r.headers.get('x-robots-tag'),/noindex/);
  if(dynamic)assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);
 }
 assert.equal((await fetch(root+'website-test-server.cjs',{headers})).status,404);
});
