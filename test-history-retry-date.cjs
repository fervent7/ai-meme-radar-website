'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),{readFileSync}=require('node:fs');
function element(){return {children:[],append(...x){this.children.push(...x)},get childElementCount(){return this.children.length},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(_event,callback){this.activate=callback;}};}
const address='0x'+'a'.repeat(40),pool='0x'+'b'.repeat(40);
test('existing history and independent lookup respect HTTP-date Retry-After at an upstream edge',async()=>{
 for(const independent of [false,true]){
  let now=0,calls=0;const button=element(),status=element(),host=element();
  const window={RadarUnifiedSearch:require('./unified-search.js'),RADAR_CACHED_HISTORY_ENABLED:true,location:{search:''}};
  const document={createElement:element,getElementById:id=>({savedHistorySearch:button,savedHistoryStatus:status,savedHistoryResults:host,network:{value:'bsc'},address:{value:address}})[id]};
  window.document=document;
  const context={window,document,URLSearchParams,AbortController,setTimeout,clearTimeout,
   Date:class extends Date{static now(){return now;}},
   fetch:async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'Thu, 01 Jan 1970 00:01:30 GMT'}});}};
  vm.runInNewContext(readFileSync(__dirname+'/'+(independent?'saved-history-search.js':'cached-history.js'),'utf8'),context);
  let action,output;
  if(independent){action=button.activate;output=status;}
  else{const card=element();card.dataset={chain:'bsc',token:address,pool};window.RadarCachedHistory.mount(card);action=card.children[0].children[0].activate;output=card.children[0].children[1];}
  await action();assert.match(output.textContent,/90 seconds/);assert.equal(calls,1);
  now=35000;await action();assert.equal(calls,1);assert.match(output.textContent,/55 seconds/);
 }
});
test('cold start recovery is bounded and respects explicit backoff and authentication',async()=>{
 for(const [code,headers,expected] of [[504,{},3],[504,{'Retry-After':'60'},1],[401,{},1],[429,{},1]]){
  const button=element(),status=element(),host=element(),calls=[];
  const document={createElement:element,getElementById:id=>({savedHistorySearch:button,savedHistoryStatus:status,savedHistoryResults:host,network:{value:'bsc'},address:{value:address}})[id]};
  const window={document,RadarUnifiedSearch:require('./unified-search.js'),RADAR_CACHED_HISTORY_ENABLED:true,location:{search:''}};
  vm.runInNewContext(readFileSync(__dirname+'/saved-history-search.js','utf8'),{window,document,URLSearchParams,AbortController,
   setTimeout:(fn,ms)=>{if(ms<3000)fn()},clearTimeout,fetch:async url=>{calls.push(url);return new Response('',{status:code,headers})}});
  await button.activate();
  assert.equal(calls.length,expected);
  assert.ok(calls.every(url=>url===calls[0]&&url.startsWith('/api/radar/history-pools?')));
 }
});
