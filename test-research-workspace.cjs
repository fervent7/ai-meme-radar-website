const {test}=require('node:test');const assert=require('node:assert/strict');
const {VIEWS,viewFromHash,visibleFor,requestSavedOnchain}=require('./research-workspace.js');
test('only six known workspace views are selected, unknown hashes fail to overview',()=>{
 assert.deepEqual(VIEWS,['overview','wallet-dna','holders','liquidity','risk','passport']);
 assert.equal(viewFromHash('#view-wallet-dna'),'wallet-dna');
 for(const hash of ['#unknown','#view-<script>','https://example.invalid',''])assert.equal(viewFromHash(hash),'overview');
});
test('evidence filtering retains overview and does not promote other research scopes',()=>{
 assert.equal(visibleFor('overview','wallet-dna'),true);
 assert.equal(visibleFor('wallet-dna','wallet-dna'),true);
 assert.equal(visibleFor('holders','wallet-dna'),false);
 assert.equal(visibleFor('risk','liquidity risk'),true);
 assert.equal(visibleFor('passport','wallet-dna'),false);
});

test('all evidence tabs request saved on-chain evidence once per selected context',()=>{
 for(const view of VIEWS.filter(v=>v!=='overview')){
  let count=0,pending=true;
  const loader={disabled:false,click(){count++;pending=false;}};
  const card={querySelector(selector){assert.equal(selector,'.passport-chain-loader');return pending?loader:null;}};
  assert.equal(requestSavedOnchain('overview',card),false);
  assert.equal(requestSavedOnchain(view,card),true);
  assert.equal(requestSavedOnchain('passport',card),false);
  assert.equal(count,1);
 }
 assert.equal(requestSavedOnchain('wallet-dna',null),false);
 assert.equal(requestSavedOnchain('unknown',{querySelector(){throw Error('must not query');}}),false);
 assert.equal(requestSavedOnchain('wallet-dna',{querySelector(){return {disabled:true,click(){throw Error('must not click');}};}}),false);
});
test('saved context opened on Wallet DNA or Passport loads both authenticated saved paths exactly once',async()=>{
 const vm=require('node:vm'),{readFileSync}=require('node:fs');
 for(const [view,auto] of [['wallet-dna',true],['holders',true],['liquidity',true],['risk',true],['passport',true],['overview',true],['wallet-dna',false],['passport',false]]){
  const calls=[],pending=[];
  function element(){
   const classes=new Set();
   return {children:[],dataset:{},disabled:false,
    get childElementCount(){return this.children.length;},
    classList:{add(x){classes.add(x);},remove(x){classes.delete(x);},contains(x){return classes.has(x);}},
    append(...items){this.children.push(...items);},
    prepend(...items){this.children.unshift(...items);},
    replaceChildren(...items){this.children=items;},setAttribute(){},
    querySelector(selector){
     for(const child of this.children){
      if(selector.startsWith('.')&&child.classList?.contains(selector.slice(1)))return child;
      const match=child.querySelector?.(selector);if(match)return match;
     }return null;
    },
    querySelectorAll(){return [];},
    addEventListener(_name,fn){this.activate=fn;},
    click(){if(!this.disabled&&this.activate)pending.push(this.activate());}
   };
  }
  const window={RADAR_CACHED_HISTORY_ENABLED:true,RadarHolderDistribution:{},
   RadarResearchWorkspace:{viewFromHash,requestSavedOnchain},location:{pathname:'/research.html',hash:'#view-'+view}};
  const context={window,document:{createElement:element},URLSearchParams,AbortController,AbortSignal,
   Date,setTimeout,clearTimeout,
   fetch:async(url,options)=>{calls.push({url,credentials:options.credentials,cache:options.cache});return Response.json({status:'EMPTY'});}
  };
  vm.runInNewContext(readFileSync(require.resolve('./cached-history.js'),'utf8'),context);
  const card=element();card.dataset={chain:'solana',token:'mint-fixture',pool:'pool-fixture'};
  card.classList.add('selected-evidence-context');
  window.RadarCachedHistory.mount(card,{auto});
  await Promise.all(pending);
  assert.equal(calls.filter(x=>x.url.startsWith('/api/radar/history?')).length,auto?1:0);
  assert.equal(calls.filter(x=>x.url.startsWith('/api/radar/onchain-history?')).length,view==='overview'?0:1);
  // Switching from Overview or between evidence tabs must not multiply calls.
  requestSavedOnchain('wallet-dna',card);
  requestSavedOnchain('passport',card);
  await Promise.all(pending);
  assert.equal(calls.filter(x=>x.url.startsWith('/api/radar/onchain-history?')).length,1);
  for(const call of calls){
   const url=new URL(call.url,'https://fixture.invalid');
   assert.equal(url.searchParams.get('chain'),'solana');
   assert.equal(url.searchParams.get('address'),'mint-fixture');
   assert.equal(url.searchParams.get('pool'),'pool-fixture');
   assert.equal(call.credentials,'same-origin');assert.equal(call.cache,'no-store');
  }
 }
});

test('standalone Passport opens without market history and never invents market observations',async()=>{
 const vm=require('node:vm'),{readFileSync}=require('node:fs');
 for(const [marketStatus,body] of [[200,{status:'EMPTY'}],[503,{status:'SAVED_HISTORY_UNAVAILABLE'}],[503,{status:'EVIDENCE_HELD'}]]){
  const calls=[],pending=[];
  function element(tag){
   return {tag,children:[],dataset:{},disabled:false,className:'',
    get childElementCount(){return this.children.length;},
    append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;},setAttribute(){},
    querySelector(selector){
     for(const child of this.children){
      if(selector.startsWith('.')&&(child.className||'').split(' ').includes(selector.slice(1)))return child;
      const match=child.querySelector?.(selector);if(match)return match;
     }return null;
    },
    querySelectorAll(){return [];},
    addEventListener(_name,fn){this.activate=fn;},
    click(){if(!this.disabled&&this.activate)pending.push(this.activate());}
   };
  }
  const window={RADAR_CACHED_HISTORY_ENABLED:true,RadarHolderDistribution:{},
   location:{pathname:'/frontend-v4-review/pages/passport.html'}};
  const context={window,document:{createElement:element},URLSearchParams,AbortController,AbortSignal,Date,setTimeout,clearTimeout,
   fetch:async(url)=>{calls.push(url);return url.startsWith('/api/radar/onchain-history?')?
       Response.json({status:'EMPTY'}):Response.json(body,{status:marketStatus});}
  };
  vm.runInNewContext(readFileSync(require.resolve('./cached-history.js'),'utf8'),context);
  const card=element('article');card.dataset={chain:'solana',token:'mint-fixture',pool:'pool-fixture'};
  window.RadarCachedHistory.mount(card,{auto:true,savedView:'passport'});
  await Promise.all(pending);
  const dossier=card.querySelector('.selected-passport');
  assert.ok(dossier);
  const flatten=node=>[node.textContent,...node.children.flatMap(flatten)].filter(Boolean);
  const text=flatten(dossier).join(' ');
  assert.match(text,/INCOMPLETE · PVI NOT ISSUED/);
  assert.match(text,/No saved market observations are available for this exact pool/);
  assert.match(text,/Historical value unavailable/);
  assert.doesNotMatch(text,/Historical · REPORTED/);
  assert.equal(calls.filter(x=>x.startsWith('/api/radar/history?')).length,1);
  assert.equal(calls.filter(x=>x.startsWith('/api/radar/onchain-history?')).length,1);
 }
});
