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
