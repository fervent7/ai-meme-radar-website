const {test}=require('node:test');const assert=require('node:assert/strict');
const {rowsModel,sortRows,chartPoints,displayNumber}=require('./saved-evidence-workbench.js');
const {liquidityComparison}=require('./saved-evidence-workbench.js');
const sample=(n,value,source='DexScreener token-pairs API')=>({observed_at_utc:'2026-11-29T12:0'+n+':00Z',liquidity_usd:value,volume_5m_usd:value,market_source:source,holder_count:null,holder_observed_at_utc:null});
test('attributed zero stays plotted, unknown/invalid values and unattributed claims stay missing',()=>{
 const rows=rowsModel([sample(0,0),sample(1,null),sample(2,Infinity),sample(3,-1),sample(4,99,'unknown')]);
 assert.equal(rows[0].liquidity_usd,0);assert.deepEqual(rows.slice(1).map(r=>r.liquidity_usd),[null,null,null,null]);
 const points=chartPoints(rows,'liquidity_usd');assert.equal(points.length,1);assert.equal(points[0].y,210);assert.equal(points[0].x,50);
});
test('numeric stable sorting keeps unknown after zero for both directions without mutating original',()=>{
 const rows=rowsModel([sample(0,null),sample(1,0),sample(2,100),sample(3,100)]);
 assert.deepEqual(sortRows(rows,'liquidity_usd','asc').map(r=>r.index),[1,2,3,0]);assert.deepEqual(sortRows(rows,'liquidity_usd','desc').map(r=>r.index),[2,3,1,0]);assert.equal(rows[0].index,0);
 assert.throws(()=>sortRows(rows,'untrusted'));assert.throws(()=>sortRows(rows,'time','invalid'));
});
test('chart uses real elapsed time and original clocks, with no fabricated intermediate samples',()=>{
 const rows=rowsModel([sample(0,100),sample(1,null),sample(4,200)]),p=chartPoints(rows,'volume_5m_usd');assert.equal(p.length,2);assert.equal(p[0].x,50);assert.equal(p[1].x,510);assert.equal(p[0].observed_at_utc,rows[0].observed_at_utc);
 assert.equal(chartPoints(rowsModel([sample(0,0)]),'liquidity_usd')[0].x,280);assert.deepEqual(chartPoints(rowsModel([sample(0,null)]),'liquidity_usd'),[]);
 assert.throws(()=>chartPoints(rows,'holder_count'));assert.throws(()=>rowsModel(Array(25).fill(sample(0,0))));assert.throws(()=>rowsModel([{observed_at_utc:'invalid'}]));
});

test('positive sub-cent values never become displayed zero; missing and true zero stay distinct',()=>{assert.equal(displayNumber(0.001),'<0.01');assert.equal(displayNumber(1e-15),'<0.01');assert.equal(displayNumber(0),'0');assert.equal(displayNumber(null),'Unavailable');assert.equal(displayNumber(0.01),'0.01');});

test('selected liquidity comparison preserves exact clocks, zero and missing without claiming event flows',()=>{
 const rows=rowsModel([sample(0,100),sample(1,null),sample(4,0)]);
 const result=liquidityComparison(rows,0,2);assert.equal(result.status,'SAVED');assert.equal(result.delta,-100);assert.equal(result.pct,-100);assert.equal(result.elapsedSeconds,240);assert.equal(result.start.observed_at_utc,'2026-11-29T12:00:00Z');
 assert.equal(liquidityComparison(rows,0,1).status,'UNAVAILABLE');assert.equal(liquidityComparison(rows,2,0).status,'UNAVAILABLE');assert.equal(liquidityComparison(rows,0,0).status,'UNAVAILABLE');
 const zero=liquidityComparison(rowsModel([sample(0,0),sample(1,2)]),0,1);assert.equal(zero.delta,2);assert.equal(zero.pct,null);
 assert.equal(liquidityComparison(rowsModel([sample(0,20,'unknown'),sample(1,40)]),0,1).status,'UNAVAILABLE');
 assert.equal(liquidityComparison([],0,1).status,'UNAVAILABLE');
});
test('liquidity comparison holds conflicting duplicate clocks, invalid calendar dates and future evidence',()=>{
 assert.equal(liquidityComparison(rowsModel([sample(0,1),sample(0,2),sample(1,3)]),0,2).status,'HELD');
 assert.equal(liquidityComparison(rowsModel([sample(0,1),sample(0,1),sample(1,3)]),0,2).delta,2);
 for(const observed_at_utc of ['2026-02-30T12:00:00Z','2099-01-01T00:00:00Z']){
  const rows=rowsModel([sample(0,1),{...sample(1,2),observed_at_utc}]);assert.equal(liquidityComparison(rows,0,1).status,'HELD');
 }
 const micro=rowsModel([{...sample(0,1),observed_at_utc:'2026-11-29T12:00:00.000001Z'},{...sample(0,2),observed_at_utc:'2026-11-29T12:00:00.000002Z'}]);assert.equal(liquidityComparison(micro,0,1).elapsedSeconds,0.000001);
 assert.equal(liquidityComparison(rowsModel([sample(0,Number.MIN_VALUE),sample(1,Number.MAX_VALUE)]),0,1).status,'HELD');
});
