'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateSnapshot,percent,ownerAddress}=require('./holder-distribution.js'),{loadHistory}=require('./radar-history.cjs');
const fixture=require('./test-fixtures/owner-balance-gateway-v1.json'),value=fixture.holder_observations[0].payload,target={chain:'solana',address:fixture.token_address,pool:fixture.pool_address};
const run=data=>loadHistory(target,'fixture-backend',async()=>Response.json(data),true);
test('actual Python producer contract reaches authenticated gateway projection without integer precision loss',async()=>{
 const out=await run(fixture);assert.equal(out.status,'READY');const d=out.holders[0].owner_distribution;
 assert.equal(d.status,'SAVED_RECONCILED');assert.equal(d.owners.length,25);assert.equal(d.owners[0].balance_raw,'9007199254740993');assert.equal(d.total_supply_raw,'9007199254741017');assert.equal(percent('1',d.total_supply_raw),'<0.01%');
 assert.ok(d.owners.every(r=>ownerAddress(r.owner)));assert.equal(fixture.fixture_scope,'SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_OBSERVATION');
});
test('full count, exact supply, top10, positive balances, canonical owners and decimal encoding are mandatory',async()=>{
 for(const change of [s=>s.balances.pop(),s=>s.balances[1].owner=s.balances[0].owner,s=>s.balances[0].balance_raw=9007199254740992,s=>s.balances[1].balance_raw='0',s=>s.balances[1].balance_raw='2',s=>s.balances[1].owner='B'.repeat(32),s=>s.schema_version=true,s=>s.encoding='float']){
  const data=structuredClone(fixture);change(data.holder_observations[0].payload.owner_balance_snapshot);await assert.rejects(()=>run(data));
 }
 const d=structuredClone(value.owner_balance_snapshot);assert.throws(()=>validateSnapshot(d,value.total_supply_raw,25,'1'),/RECONCILIATION/);
 assert.equal(ownerAddress('B'.repeat(32)),false);assert.equal(ownerAddress('0'.repeat(44)),false);
});
test('old records remain compatible but cannot reconstruct owner balances from aggregate counts',async()=>{
 const data=structuredClone(fixture);delete data.holder_observations[0].payload.owner_balance_snapshot;
 const out=await run(data);assert.equal(out.status,'READY');assert.equal(out.holders[0].owner_distribution.status,'UNAVAILABLE');assert.equal(out.holders[0].owner_distribution.owners,undefined);
});
test('Wallet DNA uses the latest unambiguous reconciled distribution, never transfer amounts',async()=>{
 const {walletShares}=require('./holder-distribution.js');
 const rows=(await run(fixture)).holders;
 const owners=rows[0].owner_distribution.owners;
 const edge={source_owner:owners[0].owner,destination_owner:owners[1].owner,amount_raw:'0'};
 assert.match(walletShares(rows,edge),/Saved slot 123 .*From 100% .*To <0.01%/);
 assert.equal(walletShares([...rows,...rows],edge),null);
 assert.equal(walletShares([...rows,{verification:'VERIFIED',slot:124}],edge),null);
});
test('snapshot comparison must reconcile with the projected count and precede the observation',async()=>{
 const data=structuredClone(fixture);
 const c=data.holder_observations[0].payload.snapshot_comparison={
   baseline_slot:100,baseline_holders:26,net_growth:-1,blockhash:fixture.token_address};
 assert.equal((await run(data)).holders[0].comparison.net_growth,-1);
 c.net_growth=1;await assert.rejects(()=>run(data));
 c.net_growth=-1;c.baseline_slot=123;await assert.rejects(()=>run(data));
});
test('owner classifications reconcile token accounts, retain unknowns and reject mismatched proof slots',async()=>{
 const data=structuredClone(fixture),p=data.holder_observations[0].payload;
 const owners=p.owner_balance_snapshot.balances.map(({owner,balance_raw},i)=>({
   owner,kind:i?'ordinary':'unknown',accounts:[{account:owner,balance_raw}],tags:[],references:['synthetic-proof']}));
 const evidence=p.owner_intelligence={version:1,owners,slot:p.slot,groups:[]};
 const project=async()=> (await run(data)).holders[0].owner_distribution;
 const d=await project();
 assert.equal(d.ordinary_count,null);assert.equal(d.totals.unknown,'9007199254740993');
 owners[0].kind='liquidity_pool';
 assert.equal((await project()).ordinary_top_raw,'10');
 evidence.slot++;await assert.rejects(project);evidence.slot--;
 owners[0].accounts[0].account=owners[1].owner;await assert.rejects(project);
});
test('finalized summary keeps baseline growth independent of market history and withholds conflicts',async()=>{
 const {finalizedSummary}=require('./holder-distribution.js');
 const data=structuredClone(fixture),p=data.holder_observations[0].payload;
 p.snapshot_comparison={baseline_slot:93,baseline_holders:26,net_growth:-1,blockhash:fixture.token_address};
 const {holders}=await run(data);
 const s=finalizedSummary(holders);
 assert.equal(s.count,25);assert.equal(s.baseline,26);assert.equal(s.growth,'-3.85%');
 assert.equal(s.ordinary,null);assert.equal(s.owners,25);
 assert.equal(finalizedSummary([...holders,...holders]),null);
 assert.equal(finalizedSummary([]),null);
});
test('release acceptance reaches authenticated V4 pages and projects the exact upstream ledger',async t=>{
 const {testServer}=require('./website-test-server.cjs');
 const {verify}=require('./holder-acceptance.cjs');
 const password='local-smoke-fixture';
 const server=testServer({password,radarKey:'fixture-backend',request:async url=>{
  const address=url.searchParams.get('address'),pool=url.searchParams.get('pool');
  if(url.pathname.endsWith('onchain-history')){
   const h=structuredClone(fixture);
   h.token_address=address;h.pool_address=pool;h.holder_observations[0].token_address=address;
   return Response.json(h);
  }
  return Response.json({chain:'solana',contract_address:address,pools:[]});
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const result=await verify(server.address().port,password);
 assert.equal(result.denied,401);assert.equal(result.pages,4);assert.equal(result.owners,25);
 assert.equal(result.http,200);assert.equal(result.ordinary,null);
});
test('saved discovery distinguishes cold-start timeouts from upstream cooldown',async()=>{
 const {loadSavedTargets}=require('./radar-history.cjs');
 const lookup=headers=>loadSavedTargets(target.address,'fixture',async()=>new Response(null,{status:504,headers}));
 assert.equal((await lookup({})).status,'BACKEND_TIMEOUT');
 assert.deepEqual(await lookup({'Retry-After':'45'}),{status:'RETRY_LATER',retry_after_seconds:45});
});

test('SPL controls require the same mint, supply and slot independent of market indexing',async()=>{
 const data=structuredClone(fixture),p=data.holder_observations[0].payload;
 const facts={source:'FINALIZED_SPL_MINT',mint:target.address,supply_raw:p.total_supply_raw,
              slot:p.slot,decimals:6,mintAuthority:null,freezeAuthority:target.pool,other:'ignored'};
 p.mint_facts=facts;
 const project=async()=> (await run(data)).holders[0].owner_distribution;
 const d=await project();
 assert.equal(d.mint_decimals,6);
 assert.deepEqual(d.authorities,{mintAuthority:null,freezeAuthority:target.pool});
 for(const change of [{slot:p.slot+1},{mint:target.pool},{supply_raw:'1'},{decimals:true},{source:'label'}]){
   p.mint_facts={...facts,...change};
   assert.equal((await project()).authorities,undefined);
 }
 p.mint_facts={...facts,freezeAuthority:'invalid'};
 delete p.mint_facts.mintAuthority;
 assert.deepEqual((await project()).authorities,{});
});
test('earlier activity only binds to its own reconciled snapshot while a newer holder slot waits',async()=>{
 const {historicalActivity,finalizedSummary}=require('./holder-distribution.js');
 const {holders}=await run(structuredClone(fixture));
 const s=finalizedSummary(holders);
 const sample={status:'SAMPLED',chain:'solana',address:fixture.token_address,pool:'11111111111111111111111111111111',
  cached:true,slot:s.slot,supply:s.supply,observed:s.blockTime};
 const current={...sample,status:'FINALIZED',slot:s.slot+100,observed:new Date(Date.parse(s.blockTime)+60000).toISOString()};
 assert.equal(historicalActivity(sample,current,holders).slot,s.slot);
 for(const patch of [{cached:false},{address:sample.pool},{pool:sample.address},{chain:'base'},{supply:'1'},{slot:current.slot},{observed:current.observed}]){
  assert.equal(historicalActivity({...sample,...patch},current,holders),null);
 }
 assert.equal(historicalActivity(sample,current,[...holders,...holders]),null);
 assert.equal(historicalActivity(sample,current,[]),null);
});
