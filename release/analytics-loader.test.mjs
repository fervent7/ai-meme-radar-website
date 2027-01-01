import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const js=readFileSync('release/analytics-loader.js','utf8');
const source='https://static.cloudflareinsights.com/beacon.min.js';
for(const [origin,injected,count] of [['www',true,1],['www',false,1],['scanner-review',false,0]]){
 test(origin+' injected='+injected,()=>{
  const scripts=injected?[{src:source+'/version'}]:[];
  const document={scripts,currentScript:{dataset:{source,site:'b'.repeat(32)}},head:{append:s=>scripts.push(s)},createElement:()=>({dataset:{}})};
  for(let i=0;i<2;i++)runInNewContext(js,{document,location:{origin:'https://'+origin+'.aimemeradar.com'}});
  assert.equal(scripts.length,count);
  if(!injected&&count)assert.equal(JSON.parse(scripts[0].dataset.cfBeacon).token,'b'.repeat(32));
 });
}
