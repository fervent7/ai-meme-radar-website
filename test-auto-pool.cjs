'use strict';
// Run the actual main-site app with controlled DOM/fetch/timer doubles.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.handlers={};this.textContent='';this.innerHTML='';this.value='';this.disabled=false;this.isConnected=true;this.classList={toggle:()=>false,remove:()=>{}}}
 addEventListener(k,fn){this.handlers[k]=fn}
 setAttribute(){}
 append(...items){items.forEach(e=>{e.parent=this;this.children.push(e)})}
 replaceChildren(){this.children.forEach(e=>e.isConnected=false);this.children=[];this.innerHTML=''}
 replaceWith(e){const i=this.parent.children.indexOf(this);this.parent.children[i]=e;e.parent=this.parent;this.isConnected=false}
 querySelectorAll(q){const out=[];for(const e of this.children){if(q.startsWith('.research-primary')&&e.className?.includes('research-primary'))out.push(e);out.push(...e.querySelectorAll(q))}return out}
}
const ids={};const get=id=>ids[id]??=new Element();
let incoming=[],refresh;
const document={getElementById:get,createElement:t=>new Element(t),hidden:false};
const context={document,window:{RADAR_API_BASE:''},AbortController,Date,Map,Set,Number,String,Array,Promise,console,encodeURIComponent,setTimeout,clearTimeout,setInterval:fn=>{refresh=fn;return 1},clearInterval:()=>{refresh=undefined},fetch:async()=>({ok:true,json:async()=>({pairs:incoming})})};
vm.runInNewContext(src,context);
const mint='So11111111111111111111111111111111111111112',p1='A'.repeat(44),p2='B'.repeat(44),wrong='so'+mint.slice(2),other='C'.repeat(44),evm='0x'+'ab'.repeat(20),q1='0x'+'12'.repeat(20),q2='0x'+'34'.repeat(20);
const pair=(chain,address,pool,usd,quote=false)=>({chainId:chain,pairAddress:pool,baseToken:{address:quote?other:address,symbol:quote?'O':'T'},quoteToken:{address:quote?address:other,symbol:quote?'T':'O'},liquidity:{usd},marketCap:5000,fdv:6000,priceUsd:'2',priceChange:{m5:3},txns:{m5:{buys:2,sells:1}}});
async function scan(address){get('address').value=address;await get('searchBtn').handlers.click()}
const cards=()=>get('researchResults').querySelectorAll('.research-primary');
(async()=>{
 incoming=[pair('solana',mint,p1,100),pair('solana',mint,p2,200),pair('solana',wrong,other,9999),pair('solana',mint,p2,200)];
 await scan(mint);
 assert.equal(cards().length,1);assert.equal(cards()[0].dataset.pool,p2);
 assert.equal(get('researchResults').children[0].children.length,2);
 assert.doesNotMatch(src,/View other|research-other-row/);
 assert.match(get('searchHelp').textContent,/automatically detected/);
 incoming=[pair('solana',mint,p2,300)];
 get('address').value=other;await refresh();
 assert.match(cards()[0].innerHTML,/\$300/);
 assert.equal(cards()[0].dataset.token,mint);
 incoming=[pair('solana',mint,p1,100,true)];await scan(mint);
 assert.match(cards()[0].innerHTML,/<small>Price USD<\/small><b>Unavailable<\/b>/);
 assert.match(cards()[0].innerHTML,/<small>Market cap \(reported\)<\/small><b>Unavailable<\/b>/);
 incoming=[pair('bsc',evm,q1,300),pair('bsc',evm,q2,100),pair('base',evm,q2,400)];
 await scan('0x'+evm.slice(2).toUpperCase());
 assert.equal(cards().length,2);assert.equal(cards()[0].dataset.pool,q1);assert.match(get('searchHelp').textContent,/separate token identities/);
 incoming=[pair('solana',wrong,p1,500)];await scan(mint);
 assert.equal(cards().length,0);assert.match(get('searchHelp').textContent,/No exact-address/);
 console.log('PASS: selected strongest pool, no manual pool list, case-sensitive Solana identity, stable refresh, quote-side attribution, separate EVM networks, no exact match');
})().catch(err=>{console.error(err);process.exitCode=1});
