(function(root){
'use strict';
function instant(value){
 if(typeof value!=='string')return null;
 const m=/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.(\d{1,6}))?(?:Z|[+-]\d\d:\d\d)$/.exec(value),ms=Date.parse(value);
 if(!m||!Number.isFinite(ms)||new Date(m[1]+'T00:00:00Z').toISOString().slice(0,10)!==m[1])return null;
 return BigInt(ms)*1000n+BigInt((m[2]||'').padEnd(6,'0').slice(3));
}
function historyModel(history,identity,now=Date.now()){
 const unavailable={status:'UNAVAILABLE',points:[],reason:'No attributed saved Solana holder lookups in this window.'};
 if(identity?.chain!=='solana')return unavailable;
 const rows=history?.observations;if(!Array.isArray(rows)||rows.length>24)return {...unavailable,status:'HELD',reason:'Invalid saved window.'};
 const samples=new Map();
 for(const row of rows){
  if(row?.holder_count===null||row?.holder_count===undefined)continue;
  const at=instant(row.holder_observed_at_utc);
  if(!Number.isSafeInteger(row.holder_count)||row.holder_count<0||at===null||at>BigInt(Math.floor(now))*1000n)return {...unavailable,status:'HELD',reason:'Invalid or future holder evidence.'};
  const key=String(at),old=samples.get(key);
  if(old&&old.count!==row.holder_count)return {...unavailable,status:'HELD',reason:'Conflicting counts at the same holder lookup time.'};
  if(!old)samples.set(key,{at,count:row.holder_count,time:row.holder_observed_at_utc});
 }
 const points=[...samples.values()].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0).map((p,index)=>({...p,index}));
 return points.length?{status:'SAVED',points,reason:null}:unavailable;
}
function windowModel(points,mode){
 if(!['all','endpoints'].includes(mode))throw Error('INVALID_HOLDER_WINDOW');
 const visible=mode==='endpoints'&&points.length>1?[points[0],points.at(-1)]:points.slice();
 const first=visible[0],last=visible.at(-1),delta=visible.length>1?last.count-first.count:null;
 return {points:visible,delta,pct:delta===null||first.count===0?null:delta/first.count*100};
}
function mount(container,history,identity){
 const doc=container.ownerDocument,el=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const host=el('section');host.className='saved-holder-workspace';host.setAttribute('data-research-views','holders');host.setAttribute('aria-label','Saved holder history workspace');
 host.append(el('h5','Holder history · saved owner-address lookups'));
 const scope=el('details');scope.append(el('summary','Exact holder research scope'),el('p',identity.chain+' · Token '+identity.token+' · Pool '+identity.pool));host.append(scope);
 host.append(el('p','Historical source-reported lookups, not current holdings or a complete supply reconciliation. Repeated lookup times are counted once. Owner addresses are not people.'));
 const model=historyModel(history,identity);
 if(model.status!=='SAVED'){host.append(el('strong',model.status+': '+model.reason),el('p','Distribution and concentration are not supplied by these count-only lookups. Inspect separate saved balance snapshots if supplied. Buyer growth remains unavailable.'));container.prepend(host);return;}
 const controls=el('div');controls.className='evidence-workbench-controls';const label=el('label','Observation window'),mode=el('select');mode.setAttribute('aria-label','Holder observation window');
 for(const [value,text]of [['all','All returned holder lookups'],['endpoints','First and latest lookups']]){const o=el('option',text);o.value=value;mode.append(o);}label.append(mode);controls.append(label);host.append(controls);
 const summary=el('p');summary.className='holder-window-summary';host.append(summary);
 const layout=el('div');layout.className='evidence-workbench-layout';const figure=el('figure'),chart=el('div'),caption=el('figcaption');figure.append(chart,caption);
 const scroll=el('div');scroll.className='evidence-table-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Scrollable holder history table');
 const table=el('table');table.className='saved-evidence-table';table.append(el('caption','Distinct holder lookup times · select a row to inspect'));
 const head=el('thead'),hr=el('tr');let sort='time',ascending=true,selected=model.points[0].index;const headers=[];
 for(const [key,text]of [['time','Original lookup time'],['count','Owner addresses']]){const th=el('th');th.scope='col';const b=el('button',text);b.type='button';b.addEventListener('click',()=>{ascending=sort===key?!ascending:true;sort=key;draw();});th.append(b);hr.append(th);headers.push([th,key]);}head.append(hr);const body=el('tbody');table.append(head,body);scroll.append(table);layout.append(figure,scroll);host.append(layout);
 const detail=el('p');detail.className='holder-point-detail';detail.setAttribute('role','status');detail.setAttribute('aria-live','polite');host.append(detail);
 function inspect(index,focus){selected=index;draw();if(focus)body.querySelector('[data-holder-point="'+index+'"] button')?.focus({preventScroll:true});}
 function draw(){
  const view=windowModel(model.points,mode.value),points=view.points;if(!points.some(p=>p.index===selected))selected=points[0].index;
  summary.textContent=points.length+' distinct lookup(s) shown of '+model.points.length+' returned · '+(view.delta===null?'Growth unavailable: only one lookup':(view.delta===0?'UNCHANGED':view.delta>0?'INCREASING':'DECLINING')+' · '+view.delta+' owner addresses · '+(view.pct===null?'Percentage unavailable: zero baseline':Number(view.pct.toFixed(2))+'%'));
  for(const [th,key]of headers)th.setAttribute('aria-sort',sort===key?(ascending?'ascending':'descending'):'none');
  const sorted=points.slice().sort((a,b)=>(ascending?1:-1)*(sort==='count'?a.count-b.count:a.at<b.at?-1:a.at>b.at?1:0)||a.index-b.index);
  body.replaceChildren();for(const p of sorted){const tr=el('tr');tr.dataset.holderPoint=String(p.index);tr.setAttribute('aria-selected',String(p.index===selected));const td=el('td'),b=el('button',p.time);b.type='button';b.setAttribute('aria-pressed',String(p.index===selected));b.addEventListener('click',()=>inspect(p.index,true));td.append(b);tr.append(td,el('td',String(p.count)));body.append(tr);}
  const chosen=points.find(p=>p.index===selected);detail.textContent=chosen.time+' · '+chosen.count+' owner addresses · Helius getTokenAccounts · Saved lookup only; current supply reconciliation not established.';
  chart.replaceChildren();const svg=(tag,attrs,text)=>{const e=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;};
  const graph=svg('svg',{viewBox:'0 0 560 270',role:'img','aria-label':'Saved holder lookup points; exact counts and original times in the table'}),max=Math.max(1,...points.map(p=>p.count)),first=points[0].at,last=points.at(-1).at;
  graph.append(svg('line',{x1:50,y1:210,x2:530,y2:210}),svg('line',{x1:50,y1:35,x2:50,y2:210}),svg('text',{x:5,y:215},'0'),svg('text',{x:50,y:25},'Owner addresses · max '+Math.max(...points.map(p=>p.count))));
  for(const p of points){const x=last===first?280:50+Number(p.at-first)/Number(last-first)*460,c=svg('circle',{cx:x,cy:210-p.count/max*165,r:p.index===selected?7:5});c.append(svg('title',{},p.time+' · '+p.count+' owner addresses'));graph.append(c);}
  graph.append(svg('text',{x:50,y:245},points[0].time.slice(5,16).replace('T',' ')),svg('text',{x:530,y:245,'text-anchor':'end'},points.at(-1).time.slice(5,16).replace('T',' ')));chart.append(graph);
  caption.textContent='Original lookup times include their timezone offsets. Points only; gaps are not interpolated. No fixed 1m/5m growth window inferred.';
 }
 mode.addEventListener('change',draw);host.append(el('p','Holder distribution and top-wallet concentration unavailable: this history contains counts, not a reconciled balance distribution. Buyer growth and security remain unverified.'));container.prepend(host);draw();
}
const api={instant,historyModel,windowModel,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarSavedHolderWorkspace=api;
})(typeof window==='object'?window:globalThis);
