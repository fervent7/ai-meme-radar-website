'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {build,FILES}=require('./build-informational-release.cjs');
const {prepare}=require('./indexnow-preview.cjs');
const {testServer}=require('./website-test-server.cjs');
function candidate(t,env){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'discovery-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const dir=path.join(root,'preview');
 build(dir,{env});
 return {dir,read:n=>fs.readFileSync(path.join(dir,n),'utf8')};
}
const pages=FILES.filter(n=>n.endsWith('.html'));
test('one public identity per document, social image and matching structured data',t=>{
 const {read}=candidate(t,{});
 const titles=new Set(),descriptions=new Set();
 for(const n of pages){
  const html=read(n),url='https://aimemeradar.com/'+(n==='index.html'?'':n);
  assert.equal((html.match(/<title>/g)||[]).length,1);
  const title=html.match(/<title>([^<]+)<\/title>/)[1];
  titles.add(title);
  const desc=html.match(/<meta name="description" content="([^"]+)"/)[1];
  descriptions.add(desc);
  for(const tag of ['property="og:title" content="'+title+'"','name="twitter:description" content="'+desc+'"',
    'property="og:url" content="'+url+'"','name="twitter:image" content="https://aimemeradar.com/brand-icon-512.png"'])
   assert.ok(html.includes(tag),n+' '+tag);
  assert.doesNotMatch(html,/onrender\.com|frontend-v4-review|noindex|\baggregateRating\b/);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
  assert.equal(graph[0]['@type'],'Organization');
  assert.equal(graph[2].url,url);
  assert.equal(graph[2].description,desc);
  assert.equal(graph.some(x=>x['@type']==='SoftwareApplication'),n==='research.html');
 }
 assert.equal(titles.size,pages.length);assert.equal(descriptions.size,pages.length);
 assert.match(read('index.html'),/href="methods.html"/);
 for(const agent of ['*','OAI-SearchBot','bingbot','Googlebot']){
  const group=read('robots.txt').split('User-agent: '+agent+'\n')[1].split('\n\n')[0];
  assert.ok(group.includes('Allow: /\n')&&group.includes('Disallow: /api/')&&group.includes('Disallow: /frontend-v4-review/'));
 }
});
test('verification tokens are optional, scoped and safe. IndexNow is offline and allowlisted',t=>{
 const env={GOOGLE_SITE_VERIFICATION:'Example-123',BING_SITE_VERIFICATION:'BING1234',INDEXNOW_KEY:'example-key-123'};
 const {dir,read}=candidate(t,env);
 assert.match(read('index.html'),/google-site-verification" content="Example-123/);
 assert.match(read('index.html'),/msvalidate.01" content="BING1234/);
 assert.deepEqual(prepare(dir,['index.html','methods.html','methods.html']).urlList,
  ['https://aimemeradar.com/','https://aimemeradar.com/methods.html']);
 for(const n of ['../other.html','frontend-v4-review/pages/terminal.html','/api/','https://example.com/','research.html?address=foo'])
  assert.throws(()=>prepare(dir,[n]));
 assert.throws(()=>candidate(t,{INDEXNOW_KEY:'../unsafe'}));
 assert.throws(()=>candidate(t,{GOOGLE_SITE_VERIFICATION:'"><script>'}));
 for(const config of [{RENDER:'true'},{DISCOVERY_PROFILE:'preview'}]){
  const preview=candidate(t,{...env,...config});
  assert.equal(preview.read('robots.txt'),'User-agent: *\nDisallow: /\n');
  assert.throws(()=>preview.read('sitemap.xml'));
  assert.throws(()=>prepare(preview.dir,['index.html']));
  for(const n of pages){
   assert.match(preview.read(n),/noindex,nofollow/);
   assert.doesNotMatch(preview.read(n),/google-site-verification|msvalidate.01/);
  }
 }
});
test('TEST crawlers receive only denial rules and protected pages retain authentication',async t=>{
 const server=testServer({password:'website-fixture',radarKey:'backend-fixture'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 for(const route of ['/robots.txt','/sitemap.xml','/research.html','/frontend-v4-review/pages/terminal.html','/api/radar/history']){
  const res=await fetch(root+route);
  assert.match(res.headers.get('x-robots-tag'),/noindex/);
  if(route==='/robots.txt')assert.equal(await res.text(),'User-agent: *\nDisallow: /\n');
  else assert.equal(res.status,401);
 }
});
test('developer example preserves scope, timestamps and zero-baseline semantics',t=>{
 const {read}=candidate(t,{});
 const example=JSON.parse(read('developers.html').match(/id="schema-example"[^>]*><code>([^<]+)<\/code>/)[1]);
 assert.equal(example.schema,'radar.local-holder-comparison.v1');
 assert.equal(example.evidence_status,'USER_SUPPLIED_UNVERIFIED');
 assert.ok(Date.parse(example.earlier.observed_at)<Date.parse(example.later.observed_at));
 assert.equal(example.net_owner_change,example.later.count-example.earlier.count);
 assert.equal(example.earlier.count,0);
 assert.equal(example.change_percent,null);
});

test('discovery descriptions escape HTML attributes and preserve structured text',()=>{
 const {metadata,settings}=require('./discovery.cjs');
 const description='A & B "evidence" <scope>';
 const page=metadata('methods.html','<head><title>Methods</title></head>',
  description,settings({DISCOVERY_PROFILE:'preview'}));
 const escaped='A &amp; B &quot;evidence&quot; &lt;scope&gt;';
 for(const prefix of ['name="description"','property="og:description"','name="twitter:description"']){
  assert.ok(page.includes(prefix+' content="'+escaped+'"'));
 }
 const graph=JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
 assert.equal(graph.find(node=>node['@type']==='Article').description,description);
 assert.match(page,/noindex,nofollow/);
});

test('revision-specific owner review serves only the blocked informational build',async t=>{
 const revision='b'.repeat(40),password='candidate-fixture';
 const server=testServer({revision,password,radarKey:'backend-fixture'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 await require('./release-review.cjs').probe(server,revision,password);
 const origin='http://127.0.0.1:'+server.address().port+'/candidate/';
 const headers={authorization:'Basic '+Buffer.from('reviewer:'+password).toString('base64')};
 for(const target of ['old/index.html',revision+'/research.html?address=foo',revision+'/website-test-server.cjs']){
  assert.equal((await fetch(origin+target,{headers})).status,404);
 }
 const publicFiles=candidate(t,{});
 const preview=require('./release-review.cjs').reviewFiles(revision);
 for(const n of pages){
  const html=preview.get(n).toString();
  assert.ok(html.includes('noindex,nofollow'));
  assert.doesNotMatch(html,/Personal BSC Auto-Trader|github\.com\/fervent7|onrender\.com|Open Pool evidence|Open Saved holder evidence/);
  assert.equal(html.split('<body')[1],publicFiles.read(n).split('<body')[1].replace('Build unversioned','Build bbbbbbbb'));
 }
});
