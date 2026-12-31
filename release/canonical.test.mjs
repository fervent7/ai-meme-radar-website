import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import worker from './public.mjs';
test('only published HTML redirects and no query leaks',async()=>{
 const base='https://www.aimemeradar.com';
 const env={ASSETS:{fetch:async()=>new Response(null,{status:404})}};
 for(const file of ['index.html',...readdirSync('public-v4/pages').map(x=>'pages/'+x)]){
  for(const method of ['GET','HEAD']){
   const res=await worker.fetch(new Request(base+'/'+file+'?private=1',{method}),env);
   assert.equal(res.status,308);
   assert.equal(res.headers.get('Location'),base+'/'+(file==='index.html'?'':file.slice(0,-5)));
  }
 }
 for(const path of ['/admin.html','/pages/private.html','/pages//terminal.html'])
   assert.equal((await worker.fetch(new Request(base+path),env)).status,404);
});
