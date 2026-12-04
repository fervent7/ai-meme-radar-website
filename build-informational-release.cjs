'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const FILES=['account-review.js','reserve-history-workspace.js','holder-distribution.js','future.html','future-workspace.js','saved-holder-workspace.js','saved-risk-inspector.js','developers.html','developer-portal.js','saved-evidence-workbench.js','automation.html','automation.js','index.html','research.html','intelligence.html','liquidity.html','roadmap.html','community.html','products.html','investors.html',
 'styles.css','pvi.css','site.js','app.js','config.js','ecosystem.js','market-identity.js','cached-history.js','saved-history-search.js','unified-search.js','wallet-network.js','holder-history.js',
 'research-workspace.js','passport-preview.js','roadmap-inspector.js','research-copy.js','passport-preview-fixture.json','site.webmanifest',
 'brand-wordmark.webp','brand-icon-64.png','brand-icon-192.png','brand-icon-512.png'];
function informationalHome(html){
 const start=html.indexOf('<section class="metrics wrap dashboard-workspace"'),end=html.indexOf('<section class="wrap community-panel"');
 if(start<0||end<start)throw Error('HOME_BOUNDARY_NOT_FOUND');
 return (html.slice(0,start)+'<section id="radar" class="wrap page-note" aria-labelledby="release-service-status"><h2 id="release-service-status">Research service launch gate: not passed</h2><p>This informational candidate does not connect to the Radar worker or display live discovery, verified holders, alerts or PVI issuance. The token research interface can query third-party indexed markets; missing authenticated intelligence stays unavailable.</p><a href="research.html">Inspect indexed market research and its limits →</a></section>\n'+html.slice(end))
  .replace(/\s*<script src="(?:app|config)\.js" defer><\/script>/g,'');
}
function build(output,{source=__dirname,revision=process.env.GITHUB_SHA||null}={}){
 const dir=path.resolve(output);fs.mkdirSync(dir,{recursive:false});
 for(const name of FILES){let bytes=fs.readFileSync(path.join(source,name));
  if(name==='index.html')bytes=Buffer.from(informationalHome(bytes.toString()));
  if(name.endsWith('.html'))bytes=Buffer.from(bytes.toString().replace(/<a\b[^>]*href="https:\/\/github\.com\/fervent7\/(?:ai-meme-radar|personal-bsc-auto-trader)(?=\/|")[^"]*"[^>]*>[\s\S]*?<\/a>/g,'<span>Backend/private-project evidence requires owner access; public service acceptance remains pending.</span>'));
  if(name==='config.js')bytes=Buffer.from('// Informational candidate: no worker/gateway connection or credentials.\nwindow.RADAR_API_BASE = "";\nwindow.RADAR_CACHED_HISTORY_ENABLED = false;\n');
  fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
 }
 const manifest={profile:'INFORMATIONAL_CANDIDATE_NOT_RESEARCH_PRODUCT_LAUNCH',source_revision:/^[a-f0-9]{40}$/.test(revision||'')?revision:null,
  deployment_authorized:false,public_deployment_verified:false,live_radar_connection:false,authenticated_history:false,pvi_issuance:false,
  enquiries:'UNAVAILABLE_NO_COLLECTION_BACKEND',private_bot_included:false,full_research_launch_gate:'NOT_PASSED',
  files:Object.fromEntries(FILES.map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex')]))};
 fs.writeFileSync(path.join(dir,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 return manifest;
}
if(require.main===module){const out=process.argv[2];if(!out)throw Error('NEW_OUTPUT_DIRECTORY_REQUIRED');console.log(JSON.stringify(build(out)));}
module.exports={FILES,build,informationalHome};
