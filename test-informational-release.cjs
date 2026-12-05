'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {build,FILES,informationalHome}=require('./build-informational-release.cjs');
test('candidate uses exact asset allowlist, isolated config and explicit release boundary',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-info-')),source=path.join(root,'source'),output=path.join(root,'candidate');
 try{fs.mkdirSync(source);for(const name of FILES)fs.writeFileSync(path.join(source,name),name==='index.html'?'<body><script src="app.js" defer></script><section class="metrics wrap dashboard-workspace"><section>old live</section></section><section class="wrap community-panel">community</section><a href="https://github.com/fervent7/ai-meme-radar/actions/runs/1">private evidence</a><a href="https://github.com/fervent7/ai-meme-radar-website/pull/3">public review</a></body>':'fixture');
 const m=build(output,{source,revision:'a'.repeat(40)});const html=fs.readFileSync(path.join(output,'index.html'),'utf8');
 assert.doesNotMatch(html,/old live|src="app.js"/);assert.match(html,/launch gate: not passed/);assert.match(html,/community/);assert.doesNotMatch(html,/href="https:\/\/github.com\/fervent7\/ai-meme-radar\//);assert.match(html,/requires owner access/);assert.match(html,/ai-meme-radar-website\/pull/);
 assert.equal(m.live_radar_connection,false);assert.equal(m.deployment_authorized,false);assert.equal(m.private_bot_included,false);
 assert.equal(Object.keys(m.files).length,FILES.length);assert.match(fs.readFileSync(path.join(output,'config.js'),'utf8'),/RADAR_API_BASE = ""/);
 assert.throws(()=>build(output,{source}));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('unexpected home boundaries fail closed rather than silently changing release scope',()=>{
 assert.throws(()=>informationalHome('<body>different structure</body>'),/HOME_BOUNDARY_NOT_FOUND/);
 assert.ok(!FILES.some(n=>/server|test-|\.py$|^evidence/.test(n)));
});
