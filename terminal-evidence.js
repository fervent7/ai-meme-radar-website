(function(root){
 'use strict';
 function formatTime(value){
  const ms=Date.parse(value);if(!Number.isFinite(ms))return value;
  return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC',hour12:false}).format(ms)+' UTC';
 }
 if(typeof module==='object'&&module.exports){module.exports={formatTime};return;}
 root.RadarTerminalEvidence={formatTime};
 const doc=root.document,host=doc?.getElementById('savedHistoryResults');if(!host)return;
 let scheduled=false;
 const observer=new MutationObserver(()=>{if(!scheduled){scheduled=true;queueMicrotask(compact);}});
 function compact(){
  scheduled=false;observer.disconnect();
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
  observer.observe(host,{childList:true,subtree:true,characterData:true});
 }
 observer.observe(host,{childList:true,subtree:true,characterData:true});
})(typeof window==='object'?window:globalThis);
