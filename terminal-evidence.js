(function(root){
 'use strict';
 function formatTime(value){
  const ms=Date.parse(value);if(!Number.isFinite(ms))return value;
  return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC',hour12:false}).format(ms)+' UTC';
 }
 function formatDuration(seconds){
  if(!Number.isFinite(seconds)||seconds<0)return 'Unavailable';
  let remaining=Math.round(seconds);
  const parts=[];
  for(const [size,label] of [[86400,'d'],[3600,'h'],[60,'min'],[1,'s']]){
   const count=Math.floor(remaining/size);
   if(count)parts.push(count+' '+label);
   remaining%=size;
  }
  return parts.slice(0,2).join(' ')||'0 s';
 }
 if(typeof module==='object'&&module.exports){module.exports={formatTime,formatDuration};return;}
 root.RadarTerminalEvidence={formatTime,formatDuration};
 const doc=root.document,hosts=Array.from(doc?.querySelectorAll('#savedHistoryResults, #freshScanResults')||[]);if(!hosts.length)return;
 let scheduled=false;
 const observer=new MutationObserver(()=>{if(!scheduled){scheduled=true;queueMicrotask(compact);}});
 function compact(){
  scheduled=false;observer.disconnect();
  for(const host of hosts){
  for(const p of host.querySelectorAll('p')){
   if(p.closest('details')||! /^(Historical reported points only|Original saved records for this exact|Source validity assessment unavailable|Historical research only|Returned cache window only|Executable depth, price impact)/.test(p.textContent))continue;
   const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='Evidence methodology and limitations';p.before(details);details.append(summary,p);
  }
  const walker=doc.createTreeWalker(host,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
   if(node.parentElement.closest('time,code,pre,script,style,option,details,svg'))continue;
   const pattern=/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)/g;
   const matches=[...node.textContent.matchAll(pattern)];if(!matches.length)continue;
   const parent=node.parentElement;
   if(parent.tagName==='BUTTON'&&!parent.hasAttribute('aria-label'))parent.setAttribute('aria-label',parent.textContent);
   const fragment=doc.createDocumentFragment();let offset=0;
   for(const m of matches){fragment.append(doc.createTextNode(node.textContent.slice(offset,m.index)));const time=doc.createElement('time');time.dateTime=m[0];time.title=m[0];time.textContent=formatTime(m[0]);fragment.append(time);offset=m.index+m[0].length;}
   fragment.append(doc.createTextNode(node.textContent.slice(offset)));node.replaceWith(fragment);
  }
  }
  observe();
 }
 function observe(){for(const host of hosts)observer.observe(host,{childList:true,subtree:true,characterData:true});}
 observe();
})(typeof window==='object'?window:globalThis);
