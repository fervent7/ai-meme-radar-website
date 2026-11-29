'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {viewModel,pviSummary}=require('./passport-preview.js');
const fixture=JSON.parse(fs.readFileSync('passport-preview-fixture.json','utf8'));
test('PVI source inspector never issues proof across current expiry revocation unknown',()=>{
 for(const key of ['current','expired','revoked','unknown']){const row=viewModel(fixture,key).row,p=pviSummary(row);
 assert.equal(p.issuance_status,'NOT_ISSUED');assert.equal(p.evidence_state,row.state);assert.equal(p.required,3);
 assert.equal(p.current,row.checks.filter(c=>c.state==='CURRENT_RECORDED_CHECK').length);
 assert.equal(p.proof_verified,false);assert.equal(p.transaction_authorized,false);assert.equal(p.security_clearance,false);}
});
test('PVI and eight-phase interfaces use local assets and retain honest labels',()=>{
 const html=fs.readFileSync('intelligence.html','utf8'),road=fs.readFileSync('roadmap.html','utf8'),css=fs.readFileSync('pvi.css','utf8');
 assert.match(html,/PROOF OF VERIFIED INTELLIGENCE/);assert.match(html,/Synthetic test data/);assert.match(road,/Proof of Verified Intelligence/);
 assert.match(road,/roadmap-inspector.js/);assert.match(css,/brand-icon-192.png/);assert.doesNotMatch(css,/@import|https:/);
 assert.doesNotMatch(html,/Programmable Layer|cdn.tailwindcss/);
});
