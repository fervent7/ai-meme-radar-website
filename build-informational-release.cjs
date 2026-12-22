'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PAGES=['methods.html','index.html','research.html','developers.html','community.html','products.html','intelligence.html',
 'liquidity.html','roadmap.html','investors.html','automation.html','future.html'];
const {urlFor,settings,metadata,robots}=require('./discovery.cjs');
const DESCRIPTIONS={
 'methods.html':'Learn how to verify holder growth, distinguish pool reserves from withdrawals and assess Wallet DNA relationships without assuming common ownership.',
 'index.html':'Explore independent multichain blockchain intelligence from AI Meme Radar. Read our research methods and compare token holder counts in your browser.',
 'research.html':'Calculate net holder change and percentage growth from two complete owner counts. The free worksheet runs locally and labels supplied figures as unverified.',
 'developers.html':'Read the local holder comparison JSON schema and interpret its scope and evidence fields.',
 'community.html':'Find the official AI Meme Radar community channels for research questions and feedback.',
 'products.html':'Explore the planned AI Meme Radar research tiers and the available local worksheet.',
 'intelligence.html':'Explore the planned AI Meme Radar tools for wallet, holder, liquidity and token-risk research.',
 'liquidity.html':'Learn about AI Meme Radar’s planned research tools for source-attributed liquidity observations.',
 'roadmap.html':'Review the AI Meme Radar roadmap and the status of planned research capabilities.',
 'investors.html':'Read the AI Meme Radar product overview, development roadmap and official enquiry channels.',
 'automation.html':'Explore the planned AI Meme Radar Automation Studio for repeatable research conditions.',
 'future.html':'Review future AI Meme Radar research capabilities and their current development status.'
};
const FILES=[...PAGES,'robots.txt','sitemap.xml','public-evidence-comparison.js','platform-network.js','styles.css','pvi.css','site.js','ecosystem.js','future-workspace.js',
 'passport-preview.js','roadmap-inspector.js','passport-preview-fixture.json','site.webmanifest',
 'brand-wordmark.webp','brand-icon-64.png','brand-icon-192.png','brand-icon-512.png'];
function replaceSection(html, boundary, replacement) {
 if(!boundary.test(html))throw Error('PUBLIC_RELEASE_BOUNDARY_NOT_FOUND: '+boundary.source);
 return html.replace(boundary,()=>replacement);
}

function informationalHome(html){
 return replaceSection(html,/<section class="wrap workspace-heading">[\s\S]*?(?=<section class="wrap community-panel")/,
  '<section id="radar" class="wrap page-note" aria-labelledby="release-service-status"><h2 id="release-service-status">Research preview</h2><p>Compare saved holder observations you already have. Live token lookup, wallet monitoring, alerts and Passport issuance are in development.</p><a href="research.html">Compare holder observations →</a></section>\n')
  .replace('Review build · Hosted intelligence is in development.', 'Public preview · Hosted intelligence is in development.')
  .replace('Open Research Terminal', 'Compare holder observations')
  .replace('Find a token and scope the research to its pool.', 'Compare two holder observations using the local worksheet.')
  .replace('Inspect available relationships and holder observations.', 'View the holder worksheet. Hosted wallet research is in development.');
}

const comparison = `<section class="wrap page-intro"><h1>Compare holder observations</h1>
<p>Calculate net owner change from two complete counts for the same chain, token, source and counting method. Use the original UTC time from each observation. Leave this comparison unused if coverage is incomplete or unknown.</p>
<p>The worksheet runs in your browser. Live lookup and saved Radar history are unavailable in this preview.</p></section>
<div class="wrap"><form class="search-card" id="public-comparison" method="post">
<label for="comparison-scope">Chain and token address</label>
<input id="comparison-scope" name="scope" required maxlength="160" autocomplete="off" spellcheck="false">
<label for="comparison-source">Source and counting method</label>
<input id="comparison-source" name="source" required maxlength="160" autocomplete="off">
<label for="earlier-time">Earlier observation (UTC)</label>
<input id="earlier-time" name="earlier-time" required maxlength="20" placeholder="YYYY-MM-DDThh:mm:ssZ" autocomplete="off">
<label for="earlier-count">Earlier distinct positive-balance owners</label>
<input id="earlier-count" name="earlier-count" type="number" min="0" max="9007199254740991" step="1" inputmode="numeric" required>
<label for="later-time">Later observation (UTC)</label>
<input id="later-time" name="later-time" required maxlength="20" placeholder="YYYY-MM-DDThh:mm:ssZ" autocomplete="off">
<label for="later-count">Later distinct positive-balance owners</label>
<input id="later-count" name="later-count" type="number" min="0" max="9007199254740991" step="1" inputmode="numeric" required>
<label><input name="complete" type="checkbox" required> Both counts are complete and use the same scope and counting method.</label>
<button class="primary" type="submit">Calculate change</button></form>
<p id="comparison-result" role="status"></p>
<figure id="comparison-chart" class="comparison-chart" hidden>
  <figcaption>Distinct positive-balance owners · your unverified inputs</figcaption>
  <dl><div><dt>Earlier</dt><dd id="chart-earlier-count"></dd></div><div><dt>Later</dt><dd id="chart-later-count"></dd></div></dl>
  <svg viewBox="0 0 300 65" aria-hidden="true" focusable="false">
    <path d="M0 4h300v23H0zm0 34h300v23H0z" fill="#204357"/>
    <rect id="chart-earlier-bar" y="4" height="23" width="0" fill="#5ed5ec"/>
    <rect id="chart-later-bar" y="38" height="23" width="0" fill="#76ecc8"/>
  </svg>
</figure>
<pre id="comparison-record" aria-label="Local comparison record" tabindex="0" hidden></pre>
<p><a href="developers.html">Read the comparison record documentation →</a></p></div>`;

const developerDocs = `<section class="page-intro"><h1>Developer documentation</h1>
<p>The <a href="research.html">holder comparison worksheet</a> produces a copyable JSON record locally. Public API access is in development.</p>
<h2>Local comparison record</h2><dl>
<dt><code>schema</code></dt><dd><code>radar.local-holder-comparison.v1</code></dd>
<dt><code>evidence_status</code></dt><dd><code>USER_SUPPLIED_UNVERIFIED</code> identifies visitor inputs.</dd>
<dt><code>scope</code> and <code>source</code></dt><dd>Chain, token and counting method supplied by the researcher.</dd>
<dt><code>earlier</code> and <code>later</code></dt><dd>Each contains an original UTC <code>observed_at</code> and a whole owner <code>count</code>.</dd>
<dt><code>net_owner_change</code></dt><dd>Later count minus earlier count. Equal counts produce zero.</dd>
<dt><code>change_percent</code></dt><dd>Net change divided by the earlier count, times 100. A zero baseline yields JSON <code>null</code>.</dd>
</dl><p>A comparison carries no Radar verification, PVI or transaction authorization.</p>
<h2>Example JSON output</h2>
<p>This synthetic example uses a zero baseline. Preserve the null percentage and original observation times when importing a comparison. The worksheet accepts nonnegative safe integers and requires the second UTC timestamp to be later than the first.</p>
<pre id="schema-example" tabindex="0" aria-label="Synthetic holder comparison JSON"><code>{
  "schema": "radar.local-holder-comparison.v1",
  "evidence_status": "USER_SUPPLIED_UNVERIFIED",
  "scope": "Example chain and mint",
  "source": "Example owner counts",
  "earlier": {"observed_at": "2026-01-01T00:00:00Z", "count": 0},
  "later": {"observed_at": "2026-01-02T00:00:00Z", "count": 3},
  "net_owner_change": 3,
  "change_percent": null
}</code></pre>
<p><a href="community.html#support">Give developer feedback →</a></p></section>`;

function publicPage(name, html) {
 // Public research and developer pages have their own scope. Other routes keep their review labels.
 if(name==='index.html')return informationalHome(html);
 if(name==='research.html' || name==='developers.html'){
  const markup=name==='research.html'?comparison:developerDocs;
  const script=name==='research.html'?'<script src="public-evidence-comparison.js" defer></script>':'';
  return replaceSection(html,/(<main id="main"[^>]*>)[\s\S]*?<\/main>/,
   `<main id="main" tabindex="-1"${name==='developers.html'?' class="wrap"':''}>${markup}</main>`)
   .replace(/<script src="(?!site\.js)[^"]+" defer><\/script>/g,'')
   .replace('</head>',script+'</head>');
 }
 if(name==='automation.html')return replaceSection(html,/<form id="ruleForm">[\s\S]*?<\/form>/,
  '<section class="page-note"><h2>Rule evaluation is in development</h2><p>Hosted evaluation and alert delivery are unavailable in this preview.</p></section>')
  .replace('<script src="automation.js" defer></script>','')
  .replace('Build a research condition workflow','Automation Studio')
  .replace('Edit AND conditions and inspect the saved evidence behind each decision. No rule is saved, scheduled or delivered.','Automation Studio is being built for repeatable research conditions based on saved evidence.')
  .replace(/<p>Supported preview networks:[^<]*<\/p>/,'');
 if(name==='liquidity.html')return html.replace(/<a\b[^>]*href="research.html#view-liquidity"[^>]*>[\s\S]*?<\/a>/,
  '<span>Hosted liquidity history is in development.</span>');
 if(name==='community.html')return replaceSection(html,/<span id="support"><\/span>/,
  '<section id="support" class="wrap page-intro"><h2>Feedback and early access</h2><p>Ask a research question in Telegram or follow X for early-access announcements. Registration is currently closed.</p><div class="community-links"><a href="https://t.me/AIMemeRadarCommunity">Ask in Telegram</a><a href="https://x.com/aimemeradar">Follow updates on X</a></div></section>');
 if(name==='products.html')return replaceSection(html,/<button[^>]+disabled>Check sandbox account<\/button>[\s\S]*?<\/ul>/,
  '<p>Checkout and paid access are unavailable. <a href="community.html#support">Follow availability updates</a>.</p>')
  .replace('Basic discovery, pool detection, basic evidence and limited history are the intended free scope.','The local holder comparison worksheet is available. Discovery, pool detection and hosted history are in development.');
 return html;
}

function build(output,{source=__dirname,revision=process.env.GITHUB_SHA||null,env=process.env}={}){
 const config=settings(env);
 const files=FILES.filter(n=>!config.preview||n!=='sitemap.xml');
 if(config.key)files.push(config.key+'.txt');
 const sourceRevision=/^[a-f0-9]{40}$/.test(revision||'')?revision:null;
 const dir=path.resolve(output);fs.mkdirSync(dir,{recursive:false});
 for(const name of FILES){
  if(name==='robots.txt'||name==='sitemap.xml')continue;
  let bytes=fs.readFileSync(path.join(source,name==='methods.html'?'developers.html':name));
  let page;
  if(name.endsWith('.html')){
   page=publicPage(name==='methods.html'?'developers.html':name,bytes.toString());
   if(name==='methods.html')page=replaceSection(page.replace(/ aria-current="page"/g,''),/<main id="main"[^>]*>[\s\S]*?<\/main>/,
    '<main id="main" class="wrap" tabindex="-1">'+fs.readFileSync(path.join(source,'research-methods.fragment'),'utf8')+'</main>');
   else if(['index.html','research.html','developers.html','intelligence.html','liquidity.html'].includes(name))
    page=page.replace('</main>','<p class="wrap page-note"><a href="methods.html">How to verify holder growth, wallet relationships and liquidity</a></p></main>');
  }
  if(name.endsWith('.html'))bytes=Buffer.from(metadata(name,require('./public-copy.cjs')(page),DESCRIPTIONS[name],config)
    .replace('</head>', `<meta name="radar-source-revision" content="${sourceRevision||'unversioned'}"></head>`)
    .replace('</head>',  `<meta http-equiv="Content-Security-Policy" content="connect-src 'self'; form-action 'none'"></head>`)
     .replace('<p class="platform-status">Public preview · Hosted intelligence is in development.</p>', `<p class="platform-status">Public preview · Hosted intelligence is in development. <a id="preview-revision" href="release-manifest.json">Build ${sourceRevision?.slice(0,8)||'unversioned'}</a></p>`)
    .replace(/\s*<script src="(?:app|config|account-review)\.js" defer><\/script>/g,'').replace(/<a\b[^>]*href="https:\/\/github\.com\/fervent7\/(?:ai-meme-radar|personal-bsc-auto-trader)(?=\/|")[^"]*"[^>]*>[\s\S]*?<\/a>/g,'<span>Backend/private-project evidence requires owner access; public service acceptance remains pending.</span>'));
  if(name==='index.html'&&!config.preview)bytes=Buffer.from(require('./homepage-analytics.cjs').homepageAnalytics(bytes.toString()));
  if(name==='passport-preview.js')bytes=Buffer.from(bytes.toString().replace("fetch('/passport-preview-fixture.json'","fetch('passport-preview-fixture.json'"));
  if(!/\.(png|webp)$/.test(name)&&/onrender\.com|github\.com\/fervent7|frontend-v4-review|\/api\/|\b(?:sk|rk)_(?:live|test)_|whsec_|BEGIN [A-Z ]*PRIVATE KEY|localhost:|RADAR_TEST_ACCESS_KEY|HELIUS_API_KEY|postgres(?:ql)?:\/\//i.test(bytes.toString()))
   throw Error('Restricted public file: '+name);
  fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
 }
 fs.writeFileSync(path.join(dir,'robots.txt'),robots(config.preview),{flag:'wx'});
 if(config.key)fs.writeFileSync(path.join(dir,config.key+'.txt'),config.key,{flag:'wx'});
 const entries=PAGES.map(name=>'  <url><loc>'+urlFor(name)+'</loc></url>').join('\n');
 if(!config.preview)fs.writeFileSync(path.join(dir,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+entries+'\n</urlset>\n',{flag:'wx'});
 const manifest={profile:'INFORMATIONAL_CANDIDATE_NOT_RESEARCH_PRODUCT_LAUNCH',source_revision:sourceRevision,
  deployment_authorized:false,public_deployment_verified:false,live_radar_connection:false,authenticated_history:false,pvi_issuance:false,
  research:'LOCAL_USER_SUPPLIED_HOLDER_COMPARISON',
  enquiries:'COMMUNITY_AND_EXTERNAL_CALENDLY',early_access_registration:false,private_bot_included:false,full_research_launch_gate:'NOT_PASSED',
  discovery:config.preview?"NOINDEX_PREVIEW":"PUBLIC_CANDIDATE",files:Object.fromEntries(files.map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex')]))};
 fs.writeFileSync(path.join(dir,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 return manifest;
}
if(require.main===module){const out=process.argv[2];if(!out)throw Error('NEW_OUTPUT_DIRECTORY_REQUIRED');console.log(JSON.stringify(build(out)));}
module.exports={FILES,build,informationalHome};
