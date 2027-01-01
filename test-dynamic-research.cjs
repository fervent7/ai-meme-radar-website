'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {target,project}=require('./dynamic-research.cjs');
const q={chain:'solana',address:'So11111111111111111111111111111111111111112'};
const body={...q,status:'FINALIZED',slot:15,supply:'12000000000000000000',count:1100,
 observed:'2026-01-01T10:00:00Z',security_clearance:false,pvi_status:'NOT_ISSUED',transaction_authorized:false,notification_enabled:false};
test('dynamic gateway binds slot, safety and exact mint without exporting private fields',()=>{
 assert.deepEqual(target(q),q);
 const out=project({...body,private_pages:[{}]},q);
 assert.equal(out.count,1100);assert.equal(out.supply,body.supply);assert.equal(out.private_pages,undefined);
 for(const patch of [{slot:0},{address:'other'},{pvi_status:'ISSUED'},{transaction_authorized:true},{count:2001},{supply:1},{observed:'future'}])
  assert.throws(()=>project({...body,...patch},q));
 for(const patch of [{url:'https://example.net'},{chain:'polygon'},{pool:q.address},{address:'bad'}])assert.throws(()=>target({...q,...patch}));
});
test('partial pages are never promoted to token counts',()=>{
 const partial={...body,status:'PARTIAL',coverage:{first_page:1,last_page:3,accounts_read:3000,next_page:4}};
 const out=project(partial,q);
 assert.equal(out.count,undefined);assert.equal(out.more,true);
 assert.throws(()=>project({...partial,coverage:{...partial.coverage,next_page:2}},q));
});
test('EVM event projection rejects repeated indices and does not substitute other pools',()=>{
 const evm=target({chain:'base',address:'0x'+'aa'.repeat(20),pool:'0x'+'bb'.repeat(20)});
 const event={transaction_hash:'0x'+'cc'.repeat(32),log_index:1,kind:'DEPOSIT'};
 const sample={...body,...evm,block:3,block_hash:event.transaction_hash,decimals:6,status:'CONTRACT',source:'fixture',
  reserves:{block_number:3,protocol:'uniswap-v2',token0_address:evm.address},liquidity:{block_number:3,events:[event]}};
 assert.equal(project(sample,evm).DEPOSIT,1);
 const latest=target({chain:evm.chain,address:evm.address,phase:'latest'});
 assert.equal(project({...sample,cached:true},latest).DEPOSIT,1);
 assert.equal(project(sample,latest).DEPOSIT,undefined);
 assert.equal(project(sample,{...evm,pool:evm.address}).DEPOSIT,undefined);
 sample.liquidity.events.push(event);assert.throws(()=>project(sample,evm));
});
test('matched samples are neither complete windows nor address identities',()=>{
 const activity=target({...q,phase:'activity'});
 const d={...body,status:'SAMPLED',pool:'G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo',
  coverage:{matched:2,unresolved:1,sampled_buying_owners:1,sampled_selling_owners:1,complete:false,buyer_growth_verified:false,anchor_slot:15},
  links:[],events:[],private_records:['never']};
 const indexed={method:'getTransactionsForAddress',pages:2,transactions:18,elapsed_ms:320,more:true,requests:4,cursor:'secret'};
 const batch={...d,indexed,trades:[],coverage:{...d.coverage,matched:0,unresolved:18,sampled_buying_owners:0,sampled_selling_owners:0}};
 assert.equal(project(batch,activity).indexed.cursor,undefined);
 const gap=value=>project({...batch,indexed:{...indexed,gap:value}},activity).indexed.gap;
 assert.equal(gap('NO_VERIFIED_SWAPS'),'NO_VERIFIED_SWAPS');
 assert.equal(gap('private provider response'),undefined);
 assert.equal(project({...batch,indexed:{...indexed,transactions:0,reused:18}},activity).indexed.reused,18);
 assert.throws(()=>project({...batch,indexed:{...indexed,reused:1}},activity));
 assert.throws(()=>project({...batch,indexed:{...indexed,requests:5}},activity));
 assert.throws(()=>project({...batch,indexed:{...indexed,transactions:17}},activity));
 assert.throws(()=>project({...batch,indexed:undefined},activity));
 const sample=project(d,activity);
 assert.equal(sample.buyers,1);assert.equal(sample.private_records,undefined);
 assert.throws(()=>project(d,q));
 assert.throws(()=>project({...d,slot:14},activity));
 assert.throws(()=>project({...d,coverage:{...d.coverage,complete:true}},activity));
 assert.throws(()=>target({address:'0x'+'aa'.repeat(20),chain:'base',phase:'activity'}));
});
test('partial coverage exposes missing amounts without leaking page contents or a count',()=>{
 const data={...body,status:'PARTIAL',coverage:{first_page:1,last_page:3,accounts_read:3000,next_page:4,missing_amount:19},private_pages:[{records:['secret']}]};
 const out=project(data,q);
 assert.equal(out.missing,19);assert.equal(out.count,undefined);assert.equal(out.private_pages,undefined);
 data.coverage.missing_amount=3001;assert.throws(()=>project(data,q));
});
test('scheduled refresh preserves read-only intent, coverage and rejects cross-scope phases',()=>{
 assert.equal(target({...q,phase:'latest'}).phase,'latest');
 assert.equal(target({...q,phase:'latest_activity'}).phase,'latest_activity');
 assert.throws(()=>target({...q,phase:'latest',pool:q.address}));
 assert.equal(project({...body,scheduled:true},q).scheduled,true);
 const partial={...body,status:'PARTIAL',coverage:{first_page:4,last_page:6,accounts_read:3000,next_page:null},
  index_stats:{distinct_accounts:5998,duplicates:2,conflicts:1}};
 assert.equal(project(partial,q).distinct_accounts,5998);
 partial.index_stats.conflicts=3;assert.throws(()=>project(partial,q));
});
test('continued traversal beyond six pages keeps bounded batches and no holder claim',()=>{
 const d={...body,status:'PARTIAL',coverage:{first_page:7,last_page:9,accounts_read:3000,next_page:10},
 index_stats:{distinct_accounts:8912,duplicates:88,conflicts:1}};
 assert.equal(project(d,q).more,true);
 assert.equal(project(d,q).count,undefined);
 d.coverage.last_page=10;
 assert.throws(()=>project(d,q));
});
test('matched trade rows reconcile wallet cardinality independently from signatures',()=>{
 const activity=target({...q,phase:'activity'});
 const owner='11111111111111111111111111111111';
 const trade={signature:'a'.repeat(88),slot:14,owner,direction:'BUY',token_amount_raw:'99',
  quote_mint:owner,quote_amount_raw:'1',chain_time_utc:body.observed};
 const d={...body,status:'SAMPLED',pool:'G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo',
  coverage:{matched:2,unresolved:0,sampled_buying_owners:1,sampled_selling_owners:0,complete:false,buyer_growth_verified:false,anchor_slot:15},
  links:[],events:[],trades:[trade,{...trade,signature:'b'.repeat(88)}]};
 const sample=project(d,activity);
 assert.equal(sample.trades.length,2);assert.equal(sample.buyers,1);
 d.coverage.sampled_buying_owners=2;assert.throws(()=>project(d,activity));
 d.coverage.sampled_buying_owners=1;d.trades[1]=trade;assert.throws(()=>project(d,activity));
});
test('balance movement includes entries and exits and rejects supply mismatches',()=>{
 const {balanceChanges}=require('./holder-distribution.js');
 const row=(slot,owner)=>({verification:'VERIFIED',slot,source:'fixture',holder_count:1,
  owner_distribution:{status:'SAVED_RECONCILED',owners:[{owner,balance_raw:'9007199254740993'}],total_supply_raw:'9007199254740993'}});
 const history=[row(4,'a'),row(8,'b')];
 const change=balanceChanges(history);
 assert.equal(change.supplyChange,0n);
 assert.deepEqual(change.rows.map(r=>r.change),['Departed','Entered']);
 assert.equal(change.rows[0].delta,-9007199254740993n);
 assert.equal(change.rows[1].delta,9007199254740993n);
 history[0].owner_distribution.total_supply_raw='4';assert.throws(()=>balanceChanges(history));
});
test('partial EVM balances require the same block, distinct transfer participants and exact supply bounds',()=>{
 const evm=target({chain:'base',address:'0x'+'aa'.repeat(20)}),hash='0x'+'cc'.repeat(32);
 const owner='0x'+'11'.repeat(20);
 const row={...body,...evm,block:3,block_hash:hash,decimals:6,status:'CONTRACT',source:'fixture',
  holder_sample:{coverage:'ONE_BLOCK_PARTIAL',block_hash:hash,balances:[{owner,balance_raw:body.supply}],
   transfers:[{index:4,transaction:hash,sender:owner,recipient:evm.address,amount:'1'}]}};
 const p=project(row,evm);assert.equal(p.balances[0].balance_raw,body.supply);assert.equal(p.count,undefined);
 for(const change of [{block_hash:'0x'+'bb'.repeat(32)},{balances:[{owner,balance_raw:'12000000000000000001'}]},
   {balances:[{owner:'0x'+'22'.repeat(20),balance_raw:'1'}]},{transfers:[]}])
  assert.throws(()=>project({...row,holder_sample:{...row.holder_sample,...change}},evm));
});
test('linked EVM history exports only bounded progress without disclosing ledger rows',()=>{
 const evm=target({chain:'ethereum',address:'0x'+'aa'.repeat(20)}),hash='0x'+'cc'.repeat(32);
 const history={start:90,high:87,low:85,logs:3,cumulative:5,parent:hash,coverage:'PARTIAL_LINKED_BLOCKS'};
 const row={...body,...evm,block:100,block_hash:hash,decimals:6,status:'CONTRACT',source:'fixture',history,private_history:{blocks:[]}};
 const p=project(row,evm);
 assert.deepEqual(p.history,{start:90,low:85,cumulative:5});
 assert.equal(p.private_history,undefined);
 const checked=change=>project({...row,history:{...history,...change}},evm).history;
 assert.deepEqual(checked({changed:6,reconciled:4}).balanceProgress,{changed:6,reconciled:4,high:87,low:85});
 const transitions={entered:1,exited:0,increased:2,decreased:1};
 assert.deepEqual(checked({changed:6,reconciled:4,transitions}).transitions,transitions);
 for(const entered of [true,-1,2,null])
  assert.equal(checked({changed:6,reconciled:4,transitions:{...transitions,entered}}).transitions,undefined);
 for(const change of [{changed:7,reconciled:0},{changed:1,reconciled:2},{changed:1,reconciled:1,checked:0},{changed:1},{changed:0,reconciled:-1}]){
  assert.equal(checked(change).balanceProgress,undefined);
  assert.equal(checked(change).checkHeld,true);
 }
 assert.deepEqual(checked({checked:2}).reconciliation,{checked:2,high:87,low:85});
 for(const change of [{checked:3},{checked:-1},{checked:1,logs:0},{checked:1,balance_check_held:true},{balance_check_held:true}]){
  assert.equal(checked(change).checkHeld,true);
  assert.equal(checked(change).reconciliation,undefined);
 }
 for(const change of [{start:101},{low:84},{low:88},{cumulative:2},{logs:2000},{parent:'invalid'}])
  assert.throws(()=>project({...row,history:{...history,...change}},evm));
});
test('index supply is diagnostic only after terminal deduplicated coverage',()=>{
 const comparison={index_slot:123,index_raw:'9007199254740993',supply_raw:'9007199254740994'};
 const row={...body,status:'PARTIAL',coverage:{first_page:1,last_page:1,accounts_read:5,next_page:null,missing_amount:0},
  index_stats:{distinct_accounts:5,duplicates:0,conflicts:0,comparison}};
 const out=project(row,q);
 assert.deepEqual(out.comparison,comparison); assert.equal(out.count,undefined);
 for(const change of [{next_page:2},{missing_amount:1}])assert.throws(()=>project({...row,coverage:{...row.coverage,...change}},q));
 assert.throws(()=>project({...row,index_stats:{...row.index_stats,duplicates:1}},q));
});
test('closed window verifies returning and repeat addresses at the half-open boundary',()=>{
 const activity=target({...q,phase:'activity'}),owner='11111111111111111111111111111111';
 const attribution=[301,300,1].map((s,i)=>({owner,signature:'abc'[i].repeat(88),direction:'BUY',slot:10+i,
  chain_time_utc:new Date(Date.parse(body.observed)-1000*s).toISOString()}));
 const zero={previous:0,current:0,transactions:0,delta:0,returning:0,repeated:0,new_to_window:0,growth_pct:null};
 const w={scope:'POOL_AND_TWO_VAULTS',opening_slot:5,closing_slot:15,organic_verified:false,
  start:new Date(Date.parse(body.observed)-600000).toISOString(),end:body.observed,attribution,
  buyers:{...zero,previous:1,current:1,transactions:2,returning:1,repeated:1,growth_pct:0},sellers:zero};
 const row={...body,status:'SAMPLED',pool:'G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo',
  coverage:{matched:0,unresolved:0,sampled_buying_owners:0,sampled_selling_owners:0,complete:false,buyer_growth_verified:false,anchor_slot:15},
  links:[],events:[],trades:[],trader_window:w};
 const fee={signature:'h'.repeat(88),slot:13,chain_time_utc:attribution[2].chain_time_utc,amounts_raw:{[owner]:'11785519'}};
 const checkFees=fee_claims=>project({...row,trader_window:{...w,fee_claims}},activity).window;
 assert.deepEqual(checkFees([fee]).buyers,w.buyers);
 assert.equal(checkFees([fee]).claims.length,1);
 for(const invalid of [[fee,fee],[{...fee,slot:16}],[{...fee,signature:attribution[0].signature}],[{...fee,amounts_raw:{[owner]:'0'}}]])
  assert.throws(()=>checkFees(invalid),/WINDOW_FEE/);
 assert.deepEqual(project(row,activity).window.buyers,w.buyers);
 assert.equal(project(row,activity).window.walletRatio,null);
 const sell={...attribution[2],signature:'d'.repeat(88),direction:'SELL',slot:13};
 const lp={signature:'z'.repeat(88),slot:14,observed:attribution[1].chain_time_utc,owner,kind:'WITHDRAW',
  vaults:[{mint:q.address,address:row.pool},{mint:owner,address:q.address}].map(v=>({...v,amount_raw:'3',before_raw:'9',after_raw:'6'}))};
 const merge=(liquidity,events=[])=>project({...row,events,trader_window:{...w,liquidity}},activity);
 assert.equal(merge([lp]).events.length,1);
 assert.equal(merge([lp],[lp]).events.length,1);
 for(const bad of [[lp,lp],[{...lp,observed:w.end}],[{...lp,signature:attribution[0].signature}],[{...lp,kind:'DEPOSIT'}]])assert.throws(()=>merge(bad));
 const both=project({...row,trader_window:{...w,attribution:[...attribution,sell],
  sellers:{...zero,current:1,transactions:1,new_to_window:1,delta:1}}},activity).window;
 assert.deepEqual(both.participants,[{distinct:1,both:0,buy_only:1,sell_only:0},{distinct:1,both:1,buy_only:0,sell_only:0}]);
 assert.throws(()=>project({...row,trader_window:{...w,participants:both.participants}},activity),/WINDOW_PARTICIPANTS/);
 assert.equal(both.walletRatio,1);
 assert.equal(both.swapRatio,2);
 const expanded=Array.from({length:64},(_,i)=>({...attribution[2],
   signature:'a'.repeat(86)+String.fromCharCode(65+(i>>3))+String.fromCharCode(65+(i%8))}));
 const full={...w,attribution:expanded,buyers:{...zero,current:1,new_to_window:1,repeated:1,transactions:64,delta:1}};
 assert.equal(project({...row,trader_window:full},activity).window.buyers.current,1);
 assert.throws(()=>project({...row,trader_window:{...full,attribution:[...expanded,sell]}},activity),/WINDOW_SCOPE/);
 for(const change of [{buyers:{...w.buyers,current:2}},{attribution:[...attribution,attribution[0]]},{closing_slot:9},{organic_verified:true}])
  assert.throws(()=>project({...row,trader_window:{...w,...change}},activity));
});
test('mint creation attribution excludes private RPC data and requires the same holder snapshot',()=>{
 const activity=target({...q,phase:'activity'});
 const f={role:'SIGNING_MINT_FUNDER_AND_INITIAL_AUTHORITY',owner:'11111111111111111111111111111111',
  signature:'a'.repeat(88),creation_slot:7,timestamp:1000,lamports:'120',snapshot_slot:15,balance_raw:'0',extra:'private'};
 const row={...body,status:'SAMPLED',pool:'G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo',
  coverage:{matched:0,unresolved:0,sampled_buying_owners:0,sampled_selling_owners:0,complete:false,buyer_growth_verified:false,anchor_slot:15},
  links:[],events:[],trades:[],creation_funder:f};
 const out=project(row,activity);
 assert.equal(out.funder.extra,undefined);assert.equal(out.funder.balance_raw,'0');
 for(const patch of [{snapshot_slot:14},{creation_slot:20},{role:'developer'},{balance_raw:'13000000000000000000'}])
  assert.throws(()=>project({...row,creation_funder:{...f,...patch}},activity));
});
test('Birdeye hints cannot replace finalized counts or cross chain boundaries',()=>{
 const b={...q,kind:'overview',source:'Birdeye',verified:false,retrieved:1780000000,holder:602,uniqueBuyer5m:5,apiKey:'discard'};
 const d=project({...body,birdeye:b},q);
 assert.equal(d.count,1100);assert.equal(d.birdeye.holder,602);
 assert.equal(d.birdeye.apiKey,undefined);assert.equal(d.pvi_status,'NOT_ISSUED');
 for(const patch of [{verified:true},{address:'different'},{chain:'base'}])
  assert.equal(project({...body,birdeye:{...b,...patch}},q).birdeye,undefined);
});
test('EVM overlap is limited to the scoped historical batch and never exposes provider hashes',()=>{
 const evm=target({chain:'base',address:'0x'+'aa'.repeat(20)}),hash='0x'+'cc'.repeat(32);
 const history={start:90,high:87,low:85,logs:3,cumulative:5,parent:hash,coverage:'PARTIAL_LINKED_BLOCKS'};
 const b={...evm,source:'Birdeye',scope:'TRANSACTION_OVERLAP_ONLY',kind:'trades',verified:false,complete:false,
  unique_hints:15,matched_signatures:1,retrieved:1780000000,private_hashes:[hash]};
 const row={...body,...evm,block:100,block_hash:hash,decimals:6,status:'CONTRACT',source:'fixture',history};
 const check=patch=>project({...row,birdeye_overlap:{...b,...patch}},evm).history.overlap;
 assert.deepEqual(check({}),{matched:1,hints:15,retrieved:1780000000,low:85,high:87});
 for(const change of [{complete:true},{chain:'ethereum'},{matched_signatures:4},{verified:true}])
  assert.equal(check(change),undefined);
});
test('partial owner observations stay scoped to continuous pages and never become finalized holders',()=>{
 const row={...body,status:'PARTIAL',coverage:{first_page:4,last_page:4,accounts_read:10,next_page:null,missing_amount:0},
  index_stats:{distinct_accounts:3006,duplicates:4,conflicts:2,indexed_owners:2000,positive_accounts:3004}};
 const value=project(row,q);
 assert.equal(value.indexed_owners,2000);assert.equal(value.positive_accounts,3004);
 assert.equal(value.count,undefined);assert.equal(value.growth,undefined);
 for(const patch of [{indexed_owners:3005},{positive_accounts:3005},{indexed_owners:0},{distinct_accounts:3005},{indexed_owners:0.1}])
  assert.equal(project({...row,index_stats:{...row.index_stats,...patch}},q).indexed_owners,undefined);
});
test('LP vault movements require two exact signed u64 deltas',()=>{
 const activity=target({...q,phase:'activity'}),owner='11111111111111111111111111111111';
 const pool='G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo';
 const row={...body,status:'SAMPLED',pool,links:[],trades:[],coverage:{matched:0,unresolved:0,
  sampled_buying_owners:0,sampled_selling_owners:0,complete:false,buyer_growth_verified:false,anchor_slot:15}};
 const vaults=[{mint:q.address,address:pool},{mint:owner,address:q.address}].map(v=>({...v,
  amount_raw:'3',before_raw:'9007199254740995',after_raw:'9007199254740992'}));
 const check=(v,kind='WITHDRAW')=>project({...row,events:[{signature:'a'.repeat(88),slot:15,
  observed:body.observed,owner,kind,vaults:v}]},activity).events[0];
 assert.deepEqual(check(vaults).vaults,vaults);
 assert.throws(()=>check(vaults,'DEPOSIT'),/VAULT_MOVEMENT/);
 assert.throws(()=>check([vaults[0],{...vaults[1],after_raw:'9007199254740993'}]),/VAULT_MOVEMENT/);
 assert.throws(()=>check([vaults[0],{...vaults[1],before_raw:undefined}]),/VAULT_MOVEMENT/);
});
test('direct concentration is bounded by unique observed peers and supply',()=>{
 const activity=target({...q,phase:'activity'}),owner='11111111111111111111111111111111';
 const pool='G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo';
 const flows=[pool,q.address].map((destination_owner,i)=>({signature:'a'.repeat(88),slot:15,source_owner:owner,
  destination_owner,timestamp:1700000000,amount_raw:'1',outer_index:i,inner_index:null}));
 const entry={owner,peers:2,balance_raw:'9007199254740993'};
 const check=patch=>project({...body,status:'SAMPLED',pool,links:[],trades:[],events:[],flows,coverage:{matched:0,
  unresolved:0,sampled_buying_owners:0,sampled_selling_owners:0,complete:false,buyer_growth_verified:false,anchor_slot:15},
  direct_exposure:[{...entry,...patch}]},activity);
 assert.deepEqual(check({private:true}).directExposure,[entry]);
 assert.throws(()=>check({peers:3}),/DIRECT_SCOPE/);
 assert.throws(()=>check({balance_raw:'13000000000000000000'}),/DIRECT_SCOPE/);
 flows[1].destination_owner=pool;
 assert.throws(()=>check({}),/DIRECT_SCOPE/);
});
test('scheduled acceptance hints require both sides on the exact Raydium pool and stay bounded',()=>{
 const {recentCandidate}=require('./dynamic-acceptance.cjs');
 const mint={address:'mint',pool:'pair'};
 const p={chainId:'solana',dexId:'raydium',pairAddress:'pair',baseToken:{address:'mint'},txns:{m5:{buys:2,sells:1}}};
 assert.equal(recentCandidate([mint],[p]),mint);
 for(const bad of [{chainId:'base'},{pairAddress:'other'},{baseToken:null},{txns:{m5:{buys:0,sells:2}}},{txns:{m5:{buys:10,sells:1}}}]){
  assert.equal(recentCandidate([mint],[{...p,...bad}]),undefined);
 }
});
test('bounded discovery moves past inactive pools but stops on throttling',async()=>{
 const {activeMint}=require('./dynamic-acceptance.cjs');
 const pool='A'.repeat(44),address='B'.repeat(44);
 const row={programId:'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C',id:pool,tvl:1200,day:{volume:300},
  mintA:{address,programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'},mintB:{address:'So11111111111111111111111111111111111111112'}};
 const hint={chainId:'solana',dexId:'raydium',pairAddress:pool,baseToken:{address},txns:{m5:{buys:2,sells:1}}};
 const sources=[{data:{data:[row]}},{pairs:[]},{data:{data:[row]}},{pairs:[hint]}];
 const mint=await activeMint(async()=>Response.json(sources.shift()));
 assert.equal(mint.address,address);
 assert.equal(sources.length,0);
 let count=0;
 assert.equal(await activeMint(async()=>{count++;return new Response(null,{status:429})}),undefined);
 assert.equal(count,1);
});
test('post-schedule browser replay cannot admit acquisition, mismatched targets or market traffic',()=>{
 const {storedRequest}=require('./dynamic-acceptance.cjs');
 const path='/api/radar/intelligence',intent={chain:'solana',address:'mint',phase:'latest'};
 for(const phase of ['latest','latest_activity'])assert.equal(storedRequest('POST',path,{...intent,phase},'mint'),true);
 for(const patch of [{phase:'activity'},{phase:undefined},{address:'different'},{pool:'p'},{chain:'base'}])
  assert.equal(storedRequest('POST',path,{...intent,...patch},'mint'),false);
 assert.equal(storedRequest('GET','/api/public/market',null,'mint'),false);
});
test('separate fee balances from usable CPMM reserves and avoid classifying a vault decrease as a withdrawal',()=>{
 const pool='G1aTxqFyW17qnet9J4THEuziimELEvPgnibNurHd9PJo',other='11111111111111111111111111111111';
 const current=[{address:pool,mint:q.address,decimals:9,reserve_raw:'96974188764',balance_raw:'97025532402'},
  {address:q.address,mint:other,decimals:6,reserve_raw:'9007199254740992',balance_raw:'9007199254740993'}];
 const previous=[{...current[0],balance_raw:'97037317921'},current[1]];
 const projectFrame=rows=>project({...body,pool,reserves:{current:rows,previous,previous_slot:14,previous_time:'2026-01-01T09:00:00Z'}},q);
 const d=projectFrame(current);
 assert.equal(d.vaults[1].fee_raw,'1');
 assert.equal(d.vaults[0].reserve_raw,d.prior.vaults[0].reserve_raw);
 assert.equal(BigInt(d.vaults[0].fee_raw)-BigInt(d.prior.vaults[0].fee_raw),-11785519n);
 assert.equal(d.events,undefined);
 assert.throws(()=>projectFrame([{...current[0],balance_raw:'1'},current[1]]),/VAULT_BALANCE/);
});
test('discovery rotates pool coverage without growing the two-batch budget',()=>{
 const {discoveryPages}=require('./dynamic-acceptance.cjs');
 const batches=[0,1,2].map(n=>discoveryPages(n*900000));
 assert.equal(new Set(batches.flat()).size,6);
 assert.ok(batches.every(b=>b.length===2));
 assert.deepEqual(discoveryPages(2700000),batches[0]);
});
test('hosted V4 EVM selections require absent saved evidence per chain and stop at throttling',async()=>{
 const {evmCandidates}=require('./dynamic-acceptance.cjs');
 const pool='0x'+'9'.repeat(40);
 const fresh='0x'+'2'.repeat(40);
 const pairs=['ethereum','base','bsc'].flatMap(chainId=>[1,2].map(n=>({chainId,pairAddress:pool,
  baseToken:{address:'0x'+String(n).repeat(40)},txns:{h24:{buys:1,sells:1}},liquidity:{usd:20000}})));
 let calls=0;
 const read=async(chain,address)=>({chain,address,status:address===fresh?'UNAVAILABLE':'CONTRACT'});
 assert.deepEqual(await evmCandidates(async()=>++calls===2?new Response(null,{status:429}):Response.json({pairs}),read),[['ethereum',fresh]]);
 assert.equal(calls,2);
 assert.deepEqual(await evmCandidates(async()=>Response.json({pairs}),async()=>null),[]);
});
