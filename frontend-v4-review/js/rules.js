'use strict';
// The existing authenticated automation client owns rule validation and requests.
(()=>{
 const form=document.getElementById('ruleForm');
 if(!form||!window.RadarReviewScope)return;
 const t=window.RadarReviewScope.target();
 const status=document.getElementById('ruleStatus');
 const choose=document.createElement('a');
 choose.href='terminal.html';choose.textContent=t?'Research another token':'Choose a token in the Research Terminal';
 form.querySelector('section').append(choose);
 if(!t){
  form.querySelector('.v4form').hidden=true;
  for(const field of ['ruleToken','rulePool','ruleChain'])document.getElementById(field).disabled=true;
  document.getElementById('evaluateRule').disabled=true;
  status.textContent='Select a token first. The terminal supplies the network and pool.';
  form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();},true);
 }
 if(t){
  for(const [id,value] of [['ruleChain',t.chain],['ruleToken',t.address],['rulePool',t.pool]]){
   const el=document.getElementById(id);
   el.value=value;
   if(el.tagName==='SELECT')el.disabled=true;else el.readOnly=true;
  }
  status.textContent='Research target loaded. Evaluate saved evidence only. No alert delivery.';
  form.addEventListener('submit',e=>{
   const live=window.RadarReviewScope.target();
   if(!live||['address','chain','pool','at'].some(k=>live[k]!==t[k])){
    e.preventDefault();e.stopImmediatePropagation();
    status.textContent='Research context expired or changed. Reopen this page from the terminal.';
   }
  },true);
 }
 form.addEventListener('submit',e=>{
  if(!navigator.onLine){
   e.preventDefault();e.stopImmediatePropagation();
   status.textContent='Standby — Live Feed Disconnected. Retry when connected.';
  }
 },true);
})();
