'use strict';
// Offline payload preparation only. Never sends a request or reads credentials.
const fs=require('node:fs'),path=require('node:path');
const {ORIGIN,urlFor}=require('./discovery.cjs');
const {FILES}=require('./build-informational-release.cjs');
function prepare(dir,changed){
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'release-manifest.json'),'utf8'));
 if(manifest.discovery!=='PUBLIC_CANDIDATE')throw Error('Public candidate required');
 const keys=Object.keys(manifest.files).filter(f=>/^[A-Za-z0-9-]{8,128}\.txt$/.test(f));
 if(keys.length!==1)throw Error('Build with a valid INDEXNOW_KEY');
 const key=keys[0].slice(0,-4);
 if(fs.readFileSync(path.join(dir,keys[0]),'utf8')!==key)throw Error('Key file mismatch');
 const pages=FILES.filter(f=>f.endsWith('.html'));
 if(!changed.length||changed.some(f=>!pages.includes(f)||!manifest.files[f]))throw Error('Specify changed public pages only');
 return {host:new URL(ORIGIN).hostname,key,keyLocation:urlFor(keys[0]),urlList:[...new Set(changed)].map(urlFor)};
}
if(require.main===module)console.log(JSON.stringify(prepare(process.argv[2],process.argv.slice(3)),null,2));
module.exports={prepare};
