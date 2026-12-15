(function(root){
'use strict';
const METRICS={liquidity_usd:'Reported liquidity',volume_5m_usd:'Reported five-minute volume'};
const displayNumber=value=>value===null?'Unavailable':value>0&&value<0.01?'<0.01':value.toLocaleString('en-US',{maximumFractionDigits:2});
const money=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
function rowsModel(observations){
 if(!Array.isArray(observations)||observations.length>24)throw Error('INVALID_WINDOW');
 return observations.map((r,index)=>{
  const time=typeof r.observed_at_utc==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(r.observed_at_utc)?Date.parse(r.observed_at_utc):NaN;
  if(!Number.isFinite(time))throw Error('INVALID_TIME');
  const attributed=r.market_source==='DexScreener token-pairs API';
  return {index,time,observed_at_utc:r.observed_at_utc,source:attributed?r.market_source:null,
   liquidity_usd:attributed?money(r.liquidity_usd):null,volume_5m_usd:attributed?money(r.volume_5m_usd):null,
   holder_count:Number.isSafeInteger(r.holder_count)&&r.holder_count>=0&&typeof r.holder_observed_at_utc==='string'&&Number.isFinite(Date.parse(r.holder_observed_at_utc))?r.holder_count:null,
   holder_observed_at_utc:r.holder_observed_at_utc||null};
 });
}
function sortRows(rows,key,direction='desc'){
 if(!['time','liquidity_usd','volume_5m_usd','holder_count'].includes(key)||!['asc','desc'].includes(direction))throw Error('INVALID_SORT');
 return rows.slice().sort((a,b)=>a[key]===null?(b[key]===null?a.index-b.index:1):b[key]===null?-1:(direction==='asc'?1:-1)*(a[key]-b[key])||a.index-b.index);
}
function chartPoints(rows,metric){
 if(!Object.hasOwn(METRICS,metric))throw Error('INVALID_METRIC');
 const points=rows.filter(r=>r[metric]!==null).slice().sort((a,b)=>a.time-b.time||a.index-b.index);
 if(!points.length)return [];
 const start=Math.min(...rows.map(r=>r.time)),end=Math.max(...rows.map(r=>r.time)),max=Math.max(1,...points.map(r=>r[metric]));
 return points.map(r=>({...r,x:end===start?280:50+(r.time-start)/(end-start)*460,y:210-r[metric]/max*165}));
}
function marketInstant(value){
 if(typeof value!=='string')return null;
 const match=/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.(\d{1,6}))?(?:Z|\+00:00)$/.exec(value),ms=Date.parse(value);
 if(!match||!Number.isFinite(ms)||new Date(match[1]+'T00:00:00Z').toISOString().slice(0,10)!==match[1])return null;
 return BigInt(ms)*1000n+BigInt((match[2]||'').padEnd(6,'0').slice(3));
}
function liquidityComparison(rows,startIndex,endIndex,now=Date.now()){
 const unavailable=reason=>({status:'UNAVAILABLE',reason});
 if(!Array.isArray(rows)||rows.length>24||!Number.isFinite(now))return unavailable('Invalid saved window.');
 const seen=new Map();
 for(const row of rows){
  if(row.source!=='DexScreener token-pairs API'||row.liquidity_usd===null)continue;
  const at=marketInstant(row.observed_at_utc);
  if(at===null||at>BigInt(Math.floor(now))*1000n||money(row.liquidity_usd)===null)return {status:'HELD',reason:'Invalid or future attributed liquidity evidence.'};
  if(seen.has(String(at))&&seen.get(String(at))!==row.liquidity_usd)return {status:'HELD',reason:'Conflicting liquidity values at the same original time.'};
  seen.set(String(at),row.liquidity_usd);
 }
 const start=rows.find(r=>r.index===startIndex),end=rows.find(r=>r.index===endIndex);
 if(!start||!end||[start,end].some(r=>r.source!=='DexScreener token-pairs API'||money(r.liquidity_usd)===null))return unavailable('Both selected observations need attributed liquidity values.');
 const first=marketInstant(start.observed_at_utc),last=marketInstant(end.observed_at_utc);
 if(first===null||last===null||last<=first)return unavailable('Choose two distinct original times in chronological order.');
 const delta=end.liquidity_usd-start.liquidity_usd,pct=start.liquidity_usd===0?null:delta/start.liquidity_usd*100;
 if(!Number.isFinite(delta)||(pct!==null&&!Number.isFinite(pct)))return {status:'HELD',reason:'Comparison exceeds supported numeric range.'};
 return {status:'SAVED',start,end,delta,pct,elapsedSeconds:Number(last-first)/1e6};
}
function mount(container,observations,identity){
 const evidence=container.ownerDocument.defaultView?.RadarTerminalEvidence;
 const timeLabel=value=>evidence?.formatTime(value)??value;
 const doc=container.ownerDocument,el=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const host=el('section');host.className='saved-evidence-workbench';host.setAttribute('data-research-views','overview liquidity');host.setAttribute('aria-label','Saved evidence workbench');
 let rows;try{rows=rowsModel(observations);}catch{host.append(el('p','Evidence workbench unavailable: invalid saved window.'));container.append(host);return;}
 host.append(el('h5','Saved evidence workbench'));
 const developer=el('a','Inspect this exact context in Developer Portal');developer.href='developers.html?'+new URLSearchParams({chain:identity.chain,address:identity.token,pool:identity.pool});host.append(developer);
 const scope=el('details');scope.className='workbench-scope';scope.append(el('summary','Exact chart/table research scope'),el('p',identity.chain+' · Token '+identity.token+' · Pool '+identity.pool));host.append(scope);
 host.append(el('p','Historical reported points only. Missing values are not plotted; no interpolation, current depth, buyer growth or security clearance is inferred. Holder lookup times remain separate.'));
 const controls=el('div');controls.className='evidence-workbench-controls';
 const metricLabel=el('label','Chart metric'),metric=el('select');metric.setAttribute('aria-label','Saved chart metric');
 for(const [value,text]of Object.entries(METRICS)){const o=el('option',text);o.value=value;metric.append(o);}metricLabel.append(metric);
 const filterLabel=el('label'),filter=el('input');filter.type='checkbox';filterLabel.append(filter,doc.createTextNode('Only rows with the selected market metric'));
 controls.append(metricLabel,filterLabel);host.append(controls);
 const comparison=el('section');comparison.className='liquidity-comparison';comparison.setAttribute('data-research-views','liquidity');comparison.setAttribute('aria-label','Saved liquidity comparison');
 comparison.append(el('h5','Compare reported pool liquidity'),el('p','Selected saved observations for this exact pool. This is a net USD valuation change, not measured deposits, withdrawals or swap flows.'));
 const pairControls=el('div');pairControls.className='evidence-workbench-controls';const pairs=[];
 for(const name of ['Baseline liquidity observation','Comparison liquidity observation']){
  const label=el('label',name),select=el('select');select.setAttribute('aria-label',name);
  for(const row of sortRows(rows,'time','asc')){const option=el('option',timeLabel(row.observed_at_utc)+' · '+displayNumber(row.liquidity_usd)+' USD');option.value=String(row.index);select.append(option);}
  label.append(select);pairControls.append(label);pairs.push(select);
 }
 const chronological=sortRows(rows,'time','asc');if(rows.length){pairs[0].value=String(chronological[0].index);pairs[1].value=String(chronological.at(-1).index);}
 comparison.append(pairControls);const pairResult=el('p');pairResult.className='liquidity-comparison-result';pairResult.setAttribute('role','status');pairResult.setAttribute('aria-live','polite');comparison.append(pairResult);
 comparison.append(el('p','Executable depth, price impact and event-classified flows: unavailable. A decline does not establish a liquidity drain. Price changes and source methodology can change reported USD liquidity.'));
 function drawComparison(){const result=liquidityComparison(rows,Number(pairs[0].value),Number(pairs[1].value));pairResult.textContent=result.status==='SAVED'?'SAVED · '+result.start.observed_at_utc+' → '+result.end.observed_at_utc+' · '+(evidence?.formatDuration(result.elapsedSeconds)??result.elapsedSeconds+' seconds')+' · Net reported change '+displayNumber(result.delta)+' USD · '+(result.pct===null?'Percentage unavailable: zero baseline':Number(result.pct.toFixed(2))+'%')+' · '+result.start.source:result.status+': '+result.reason;}
 for(const select of pairs)select.addEventListener('change',drawComparison);host.append(comparison);drawComparison();
 const layout=el('div');layout.className='evidence-workbench-layout';const figure=el('figure'),chartHost=el('div'),caption=el('figcaption');figure.append(chartHost,caption);
 const scroll=el('div');scroll.className='evidence-table-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Scrollable saved evidence table');
 const table=el('table');table.className='saved-evidence-table';table.append(el('caption','Returned observations · sort columns and inspect original sources'));
 const head=el('thead'),hr=el('tr'),headers=[];let sortKey='time',direction='desc',selected=rows[0]?.index;
 for(const [key,text]of [['time','Original market time'],['liquidity_usd','Liquidity (USD)'],['volume_5m_usd','5m volume (USD)'],['holder_count','Saved holder count']]){
  const th=el('th');th.scope='col';const button=el('button',text);button.type='button';button.addEventListener('click',()=>{direction=sortKey===key&&direction==='desc'?'asc':'desc';sortKey=key;draw();});th.append(button);hr.append(th);headers.push([th,key]);
 }
 const sourceHead=el('th','Source / holder lookup time');sourceHead.scope='col';hr.append(sourceHead);head.append(hr);const body=el('tbody');table.append(head,body);scroll.append(table);layout.append(figure,scroll);host.append(layout);
 const detail=el('p');detail.className='evidence-point-detail';detail.setAttribute('role','status');detail.setAttribute('aria-live','polite');host.append(detail);
 const format=displayNumber;
 function inspect(index,focus=false){selected=index;const r=rows.find(x=>x.index===index);if(!r)return;detail.textContent='Selected original observation: '+r.observed_at_utc+' · '+METRICS[metric.value]+' '+(r[metric.value]===null?'Unavailable':String(r[metric.value]))+' USD · '+(r.source||'Source unavailable')+' · Holder lookup '+(r.holder_count===null?'Unavailable':r.holder_observed_at_utc);draw();if(focus)body.querySelector('[data-observation="'+index+'"] button')?.focus({preventScroll:true});}
 function draw(){
  const visible=filter.checked?rows.filter(r=>r[metric.value]!==null):rows;
  for(const [th,key]of headers)th.setAttribute('aria-sort',sortKey===key?(direction==='asc'?'ascending':'descending'):'none');
  body.replaceChildren();for(const r of sortRows(visible,sortKey,direction)){
   const tr=el('tr');tr.dataset.observation=String(r.index);tr.setAttribute('aria-selected',String(selected===r.index));
   const td=el('td'),button=el('button',r.observed_at_utc);button.type='button';button.setAttribute('aria-pressed',String(selected===r.index));button.addEventListener('click',()=>inspect(r.index,true));td.append(button);tr.append(td);
   for(const key of ['liquidity_usd','volume_5m_usd','holder_count'])tr.append(el('td',format(r[key])));
   tr.append(el('td',(r.source||'Source unavailable')+' · Holder: '+(r.holder_count===null?'Unavailable':r.holder_observed_at_utc)));body.append(tr);
  }
  if(!visible.length){const tr=el('tr'),td=el('td','No returned observations have this metric.');td.colSpan=5;tr.append(td);body.append(tr);}
  chartHost.replaceChildren();const points=chartPoints(rows,metric.value);
  caption.textContent=points.length+' reported points of '+rows.length+' returned observations · zero baseline · Original market time (UTC)';
  if(!points.length){chartHost.append(el('p','Chart unavailable: no attributed values.'));return;}
  const svg=(tag,attrs,text)=>{const x=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))x.setAttribute(k,String(v));if(text!==undefined)x.textContent=text;return x;};
  const graph=svg('svg',{viewBox:'0 0 560 270',role:'img','aria-label':METRICS[metric.value]+' saved points; inspect exact values in the table'});
  graph.append(svg('line',{x1:50,y1:210,x2:530,y2:210}),svg('line',{x1:50,y1:35,x2:50,y2:210}),svg('text',{x:5,y:215},'0'),svg('text',{x:50,y:25},'USD · max '+format(Math.max(...points.map(r=>r[metric.value])))));
  const start=Math.min(...rows.map(r=>r.time)),end=Math.max(...rows.map(r=>r.time));
  graph.append(svg('text',{x:50,y:245},new Date(start).toISOString().slice(5,16).replace('T',' ')),svg('text',{x:530,y:245,'text-anchor':'end'},new Date(end).toISOString().slice(5,16).replace('T',' ')));
  for(const r of points){const c=svg('circle',{cx:r.x,cy:r.y,r:selected===r.index?7:5,'data-observation':r.index});c.append(svg('title',{},r.observed_at_utc+' · '+(r[metric.value]===null?'Unavailable':String(r[metric.value]))+' USD · '+r.source));graph.append(c);}chartHost.append(graph);
 }
 metric.addEventListener('change',()=>inspect(selected));filter.addEventListener('change',draw);container.prepend(host);if(rows.length)inspect(selected);else draw();
}
const api={rowsModel,sortRows,chartPoints,displayNumber,marketInstant,liquidityComparison,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarSavedWorkbench=api;
})(typeof window==='object'?window:globalThis);
