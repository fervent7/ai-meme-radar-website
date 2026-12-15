'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('./unified-search.js');
const token='0x'+'a'.repeat(40),pool=n=>'0x'+n.repeat(40);
const target=(p,value,extra={})=>({chain:'bsc',asset_address:token,pool_address:pool(p),status:'SAVED',liquidity_usd:value,liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED',latest_observed_at_utc:'2026-12-01T12:00:00Z',...extra});
test('automatic selection uses only eligible saved liquidity; retains every internal target',()=>{
 const targets=[target('b',100),target('c',500),target('d',900,{status:'EVIDENCE_HELD'})];
 const rows=M.merge(token,[{chainId:'bsc',pairAddress:pool('b'),baseToken:{address:token},liquidity:{usd:99999}}],targets);
 const before=JSON.stringify(rows),result=M.automaticSavedPool(rows);
 assert.equal(result.selected.pool_address,pool('c'));assert.equal(result.reason,'HISTORICAL_REPORTED_LIQUIDITY');
 assert.equal(rows.length,3);assert.equal(JSON.stringify(rows),before);
});
test('known zero precedes unknown; untrusted or missing liquidity is never zero',()=>{
 const rows=M.merge(token,[],[target('b',0),target('c',999,{liquidity_source:'UNVERIFIED'})]);
 assert.equal(M.automaticSavedPool(rows).selected.pool_address,pool('b'));
 assert.equal(rows.find(r=>r.pool_address===pool('c')).saved_liquidity,null);
});
test('unknown liquidity falls back deterministically to latest saved context',()=>{
 const rows=M.merge(token,[],[target('b',null),target('c',null,{latest_observed_at_utc:'2026-12-02T12:00:00Z'})]);
 assert.equal(M.automaticSavedPool(rows).reason,'LATEST_SAVED_CONTEXT');
 assert.equal(M.automaticSavedPool(rows.reverse()).selected.pool_address,pool('c'));
});
test('ambiguous networks require network context and never mix histories',()=>{
 const rows=M.merge(token,[],[target('b',10),target('c',100,{chain:'base'})]);
 assert.equal(M.automaticSavedPool(rows).reason,'NETWORK_REQUIRED');
 assert.equal(M.automaticSavedPool(rows,'bsc').selected.pool_address,pool('b'));
});
test('held, empty and missing exact bookmark never substitute evidence',()=>{
 const rows=M.merge(token,[],[target('b',10,{status:'EVIDENCE_HELD'}),target('c',1)]);
 assert.equal(M.automaticSavedPool(rows,'bsc',pool('b')).reason,'EVIDENCE_HELD');
 assert.equal(M.automaticSavedPool(rows,'bsc',pool('d')).reason,'EXACT_POOL_MISSING');
 assert.equal(M.automaticSavedPool(rows,'bsc',pool('c')).selected.pool_address,pool('c'));
 assert.equal(M.automaticSavedPool(rows.filter(r=>r.saved_held)).reason,'EVIDENCE_HELD');
 assert.equal(M.automaticSavedPool([]).reason,'EMPTY');
});
