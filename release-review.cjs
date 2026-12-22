'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {build}=require('./build-informational-release.cjs');

// The only inputs are versioned files and the deployment SHA. No ambient keys.
function reviewFiles(revision){
 if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Missing review revision');
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'radar-review-'));
 try{
  const dir=path.join(parent,'candidate');
  const manifest=build(dir,{revision,env:{DISCOVERY_PROFILE:'preview'}});
  const files=new Map();
  for(const name of [...Object.keys(manifest.files),'release-manifest.json']){
   const body=fs.readFileSync(path.join(dir,name));
   files.set(name,body);
  }
  return files;
 }finally{fs.rmSync(parent,{recursive:true,force:true});}
}

async function probe(server,revision,password){
 const url='http://127.0.0.1:'+server.address().port+'/candidate/'+revision+'/';
 const headers={authorization:'Basic '+Buffer.from('reviewer:'+password).toString('base64')};
 const read=(name,auth=true)=>fetch(url+name,{headers:auth?headers:{},redirect:'error',signal:AbortSignal.timeout(5000)});
 const denied=await read('',false);
 if(denied.status!==401)throw Error('Access');
 const expected=reviewFiles(revision);
 for(const [name,bytes] of expected){
  const res=await read(name==='index.html'?'':name);
  if(res.status!==200||!res.headers.get('x-robots-tag')?.includes('noindex')||
    !Buffer.from(await res.arrayBuffer()).equals(bytes))throw Error('Mismatch');
 }
 for(const file of ['app.js','config.js','sitemap.xml','api/radar/history','.env']){
  if((await read(file)).status!==404)throw Error('Boundary');
 }
 console.info('RELEASE_REVIEW_PASS',revision,expected.size,'files, anonymous 401, restricted paths 404');
}
module.exports={reviewFiles,probe};
