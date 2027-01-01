'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {historyModel,windowModel,instant}=require('./saved-holder-workspace.js');
const identity={chain:'solana'},row=(count,time)=>({holder_count:count,holder_observed_at_utc:time});
const t='2026-11-12T12:00:00.000001Z';
test('holder history deduplicates lookup times without merging conflicting counts or inventing samples',()=>{
 const m=historyModel({observations:[row(75,t),row(75,t),row(0,'2026-11-12T12:03:00Z'),row(60,'2026-11-12T12:05:00Z'),row(null,null)]},identity);
 assert.equal(m.status,'SAVED');assert.equal(m.points.length,3);assert.deepEqual(m.points.map(p=>p.count),[75,0,60]);
 assert.equal(windowModel(m.points,'all').delta,-15);assert.equal(windowModel(m.points,'all').pct,-20);
 assert.equal(windowModel(m.points,'endpoints').points.length,2);
 const held=historyModel({observations:[row(75,t),row(76,t)]},identity);assert.equal(held.status,'HELD');assert.deepEqual(held.points,[]);
});
test('distinct microsecond lookups stay separate and equivalent UTC representations deduplicate',()=>{
 const m=historyModel({observations:[row(75,t),row(75,t.replace('Z','+00:00')),row(76,'2026-11-12T12:00:00.000002Z')]},identity);
 assert.equal(m.points.length,2);assert.equal(m.points[1].at-m.points[0].at,1n);
});
test('future malformed fractional negative and oversized windows are held; unsupported chains stay unavailable',()=>{
 for(const rowValue of [row(-1,t),row(2.5,t),row(75,'2026-02-30T12:00:00Z'),row(75,'2026-11-12T12:00:00'),row(75,'2099-11-12T12:00:00Z')]){
  const m=historyModel({observations:[rowValue]},identity);assert.equal(m.status,'HELD');assert.deepEqual(m.points,[]);
 }
 assert.equal(historyModel({observations:Array(25).fill(row(75,t))},identity).status,'HELD');
 assert.equal(historyModel({observations:[row(75,t)]},{chain:'bsc'}).status,'UNAVAILABLE');
 assert.equal(historyModel({observations:[row(null,null)]},identity).status,'UNAVAILABLE');
 assert.equal(instant('bad'),null);
});
test('single lookup and zero baseline have no invented growth percentage or fixed time window',()=>{
 let m=historyModel({observations:[row(0,t)]},identity);assert.equal(windowModel(m.points,'all').delta,null);
 m=historyModel({observations:[row(0,t),row(2,'2026-11-12T12:02:00Z')]},identity);assert.equal(windowModel(m.points,'all').pct,null);assert.equal(windowModel(m.points,'all').delta,2);
 assert.throws(()=>windowModel(m.points,'5m'),/INVALID_HOLDER_WINDOW/);
});

test('equivalent offset timestamps represent one Trilly lookup',()=>{
 const first='2026-12-22T16:13:03.605520Z';
 const replay='2026-12-22T17:13:03.605520+01:00';
 const latest='2026-12-22T16:24:56.396152Z';
 const now=Date.parse('2026-12-22T17:00:00Z');
 const observations=[row(1359,latest),row(1346,replay),row(1346,first)];
 const model=historyModel({observations},identity,now);
 assert.deepEqual(model.points.map(point=>point.count),[1346,1359]);
 assert.equal(windowModel(model.points,'all').delta,13);
 assert.equal(historyModel({observations:[...observations,row(1347,replay)]},identity,now).status,'HELD');
});
