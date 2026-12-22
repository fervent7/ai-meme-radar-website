'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('./unified-search.js');
const asset='0x'+'a'.repeat(40),pool='0x'+'b'.repeat(40),other='0x'+'c'.repeat(40);
const pair=(chain,pool_address,value)=>({chainId:chain,pairAddress:pool_address,baseToken:{address:asset},liquidity:{usd:value}});
const saved=(chain,pool_address,value)=>({chain,asset_address:asset,pool_address,status:'SAVED',liquidity_usd:value,liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED',latest_observed_at_utc:'2026-11-29T14:23:38Z',returned_observations:12});
test('ambiguous EVM address requires chain choice; same pool bytes never merge across chains',()=>{
 const rows=M.merge(asset,[pair('bsc',pool,100),pair('base',pool,200)],[]);
 const all=M.choose(rows);assert.equal(all.requires_choice,true);assert.equal(all.pools.length,0);
 const base=M.choose(rows,'base');assert.equal(base.pools.length,1);assert.equal(base.pools[0].chain,'base');assert.equal(base.pools[0].liquidity_usd,200);
});
test('rank available liquidity while preserving real zero, unknown and historical provenance',()=>{
 const rows=M.merge(asset,[pair('bsc',pool,0),pair('bsc',other,null)],[saved('bsc','0x'+'d'.repeat(40),50)]);
 assert.deepEqual(rows.map(x=>x.liquidity_usd),[50,0,null]);assert.equal(rows[0].liquidity_basis,'HISTORICAL_SAVED_REPORTED');assert.equal(rows[1].liquidity_basis,'INDEXED_REPORTED');
 for(const invalid of [true,-1,NaN,Infinity,'100'])assert.equal(M.merge(asset,[pair('bsc',pool,invalid)],[])[0].liquidity_usd,null);
});
test('saved-only targets work, wrong identity is rejected and Solana identity remains case-sensitive',()=>{
 assert.equal(M.merge(asset,[],[saved('bsc',pool,10)])[0].saved,true);
 assert.throws(()=>M.merge(asset,[],[{...saved('base',pool,10),asset_address:other}]));
 const a='A'.repeat(32),p='B'.repeat(32);assert.equal(M.merge('a'.repeat(32),[{chainId:'solana',pairAddress:p,baseToken:{address:a}}],[]).length,0);
 assert.deepEqual(M.choose(M.merge(asset,[],[])).chains,[]);
});
test('duplicate or conflicting identities never manufacture stronger liquidity',()=>{
 assert.throws(()=>M.merge(asset,[],[saved('bsc',pool,1),saved('bsc',pool,2)]));
 assert.equal(M.merge(asset,[pair('bsc',pool,1),pair('bsc',pool,2)],[])[0].indexed_liquidity,null);
 assert.equal(M.merge(asset,[pair('zksync',pool,5)],[saved('zksync_era',pool,2)]).length,1);
 assert.throws(()=>M.merge(asset,Array(201).fill(pair('bsc',pool,1)),[]));
});

test('authenticated all-network saved index is one coalesced read with safe fields only',async t=>{
 const {testServer}=require('./website-test-server.cjs'),{once}=require('node:events');let calls=0;
 const server=testServer({password:'website-fixture',radarKey:'server-fixture',request:async(url)=>{calls++;assert.equal(url.pathname,'/api/research/saved-targets');assert.equal(url.searchParams.get('address'),asset);return Response.json({status:'READY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:asset,targets:[saved('bsc',pool,100),saved('base',pool,200)],security_clearance:false,transaction_authorized:false,private_internal:'must-not-project'});}});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const url='http://127.0.0.1:'+server.address().port+'/api/radar/history-targets?'+new URLSearchParams({address:asset});
 assert.equal((await fetch(url)).status,401);assert.equal(calls,0);
 const options={headers:{Authorization:'Basic '+Buffer.from('reviewer:website-fixture').toString('base64')}};
 const results=await Promise.all([fetch(url,options),fetch(url,options)]);assert.equal(calls,1);
 const data=await results[0].json();assert.equal(data.targets.length,2);assert.ok(!JSON.stringify(data).includes('must-not-project'));
});

test('repeated indexed queries coalesce and cache; Retry-After blocks other address probes',async()=>{
 let calls=0,now=0,release;const wait=new Promise(resolve=>release=resolve);
 const read=M.createIndexedReader({clock:()=>now,request:async()=>{calls++;await wait;return Response.json({pairs:[]});}});
 const first=read(asset),second=read(asset.toUpperCase().replace('0X','0x'));release();await Promise.all([first,second]);await read(asset);assert.equal(calls,1);
 let rateCalls=0;const limited=M.createIndexedReader({clock:()=>now,request:async()=>{rateCalls++;return new Response('',{status:429,headers:{'Retry-After':'90'}});}});
 assert.equal((await limited(asset)).status,429);now=35000;assert.equal((await limited(other)).headers.get('Retry-After'),'55');assert.equal(rateCalls,1);
});

test('held metadata cannot rank from saved values or silently become usable',()=>{
 for(const status of ['EVIDENCE_HELD','UNKNOWN',undefined]){
  const row=M.merge(asset,[],[{...saved('bsc',pool,999),status}])[0];
  assert.equal(row.saved_held,true);assert.equal(row.saved_liquidity,null);
  assert.equal(row.observed_at_utc,null);assert.equal(row.liquidity_usd,null);
 }
 const row=M.merge(asset,[pair('bsc',pool,100)],[{...saved('bsc',pool,999),status:'EVIDENCE_HELD'}])[0];
 assert.equal(row.saved_held,true);assert.equal(row.liquidity_usd,100);
 assert.equal(row.liquidity_basis,'INDEXED_REPORTED');
});
test('gateway held metadata strips liquidity and clocks before browser projection',async()=>{
 const {loadSavedTargets}=require('./radar-history.cjs');
 const result=await loadSavedTargets(asset,'fixture',async()=>Response.json({
  status:'READY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:asset,
  targets:[{...saved('bsc',pool,999),status:'EVIDENCE_HELD'}],security_clearance:false,transaction_authorized:false}));
 assert.equal(result.targets[0].status,'EVIDENCE_HELD');assert.equal(result.targets[0].liquidity_usd,null);
 assert.equal(result.targets[0].latest_observed_at_utc,null);assert.equal(result.targets[0].returned_observations,0);
});

test('research page loads complete chain model before saved-history initialization',()=>{
 const html=require('node:fs').readFileSync(require.resolve('./research.html'),'utf8');
 assert.ok(html.indexOf('src="unified-search.js"')<html.indexOf('src="cached-history.js"'));
 assert.equal((html.match(/src="unified-search.js"/g)||[]).length,1);
});

test('saved window metadata preserves original bounds without claiming total SQL rows',()=>{
 const metadata={...saved('bsc',pool,10),first_observed_at_utc:'2026-11-28T14:23:38Z',returned_observations:2,window_basis:'RETURNED_CACHE_WINDOW_NOT_TOTAL_DATABASE_HISTORY'};
 const row=M.merge(asset,[],[metadata])[0];
 assert.deepEqual(row.saved_window,{observations:2,first:metadata.first_observed_at_utc,last:metadata.latest_observed_at_utc});
 for(const invalid of [{status:'EVIDENCE_HELD'},{returned_observations:85},{first_observed_at_utc:'bad'}]){
  assert.equal(M.merge(asset,[],[{...metadata,...invalid}])[0].saved_window,null);
 }
});
test('empty search falls back once to Solana token pairs and rejects unrelated identities',async()=>{
 const mint='22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh',calls=[];
 const match={chainId:'solana',quoteToken:{address:mint}};
 const read=M.createIndexedReader({request:async url=>{
  calls.push(url);
  return Response.json(calls.length===1?{pairs:[]}:[match,{...match,chainId:'base'},{chainId:'solana'}]);
 }});
 assert.deepEqual((await (await read(mint)).json()).pairs,[match]);
 assert.equal(calls[1],'https://api.dexscreener.com/token-pairs/v1/solana/'+mint);
});

test('automatic evidence selection retains exact bookmarked pool and preferred usable saved context',()=>{
 const rows=M.merge(asset,[pair('bsc',pool,1000),pair('bsc',other,300)],[saved('bsc',other,300)]);
 const choice=M.choose(rows,'bsc');
 assert.equal(M.selectEvidencePool(choice).pool_address,other);
 assert.equal(M.selectEvidencePool(choice,pool).pool_address,pool);
 assert.equal(M.selectEvidencePool(choice,'0x'+'d'.repeat(40)),null);
 const ambiguous=M.choose(M.merge(asset,[pair('bsc',pool,100),pair('base',other,200)],[]));
 assert.equal(M.selectEvidencePool(ambiguous),null);
 const indexed=M.choose(M.merge(asset,[pair('bsc',pool,1000),pair('bsc',other,300)],[]),'bsc');
 assert.equal(M.selectEvidencePool(indexed).pool_address,pool);
});
test('all research views expose no alternate pool controls and preserve network ambiguity choice',()=>{
 const fs=require('node:fs');
 const market=fs.readFileSync(require.resolve('./app.js'),'utf8');
 const history=fs.readFileSync(require.resolve('./saved-history-search.js'),'utf8');
 assert.doesNotMatch(market,/View other .*pools|research-other-row/);
 assert.doesNotMatch(history,/savedPoolSelect/);
 assert.match(history,/M\.selectEvidencePool\(choice,current\.preferredPool\)/);
 assert.match(history,/savedChainSelect/);
 assert.match(market,/section\.append\(pairCard\(pairs\[0\],true\)\)/);
 assert.match(market,/radarPreviewLink\(chain,address,pairs\[0\]\.pairAddress\)/);
});
