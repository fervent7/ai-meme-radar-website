'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { readTarget, readAsset, loadHistory, loadSavedTargets } = require('./radar-history.cjs');

const { createSnapshotLoader } = require('./radar-snapshot.cjs');

const {createHistoryTransport}=require('./history-transport.cjs');
const {createRulePreview}=require('./rule-preview.cjs');
const {createTokenScan}=require('./token-scan.cjs');
const {createPublicMarketGateway}=require('./public-market-gateway.cjs');
const {createDeveloperMarket}=require('./developer-market.cjs');

const ASSETS = new Map([
  ['/dynamic-research.js','dynamic-research.js'],
  ['/scanner-review/index.html','scanner-review/index.html'],
  ['/scanner-review/styles.css','scanner-review/styles.css'],
  ['/scanner-review/app.js','scanner-review/app.js'],
  ['/public-scanner.html','public-scanner.html'], ['/public-scanner.js','public-scanner.js'], ['/public-scanner.css','public-scanner.css'],
  ['/account-review.js','account-review.js'], ['/platform-network.js','platform-network.js'],
  ['/saved-risk-inspector.js','saved-risk-inspector.js'],
  ['/reserve-history-workspace.js','reserve-history-workspace.js'],['/holder-distribution.js','holder-distribution.js'],['/future.html','future.html'],['/future-workspace.js','future-workspace.js'],['/developers.html','developers.html'],['/developer-portal.js','developer-portal.js'],
  ['/saved-evidence-workbench.js','saved-evidence-workbench.js'],
  ['/automation.html','automation.html'],['/automation.js','automation.js'],
  ['/token-scan.js','token-scan.js'], ['/terminal-evidence.js','terminal-evidence.js'],
  ['/saved-history-search.js','saved-history-search.js'], ['/unified-search.js','unified-search.js'],
  ['/products.html','products.html'], ['/research.html','research.html'], ['/intelligence.html','intelligence.html'],
  ['/liquidity.html','liquidity.html'], ['/roadmap.html','roadmap.html'],
  ['/community.html','community.html'], ['/site.js','site.js'],
  ['/wallet-network.js','wallet-network.js'], ['/holder-history.js','holder-history.js'], ['/saved-holder-workspace.js','saved-holder-workspace.js'],
  ['/research-workspace.js','research-workspace.js'], ['/investors.html','investors.html'],
  ['/','index.html'], ['/index.html','index.html'], ['/styles.css','styles.css'],
  ['/ecosystem.js','ecosystem.js'], ['/app.js','app.js'], ['/market-identity.js','market-identity.js'],
  ['/pvi.css','pvi.css'], ['/roadmap-inspector.js','roadmap-inspector.js'],
  ['/passport-preview.js','passport-preview.js'], ['/passport-preview-fixture.json','passport-preview-fixture.json'], ['/research-copy.js','research-copy.js'], ['/cached-history.js','cached-history.js'], ['/config.js','config.js'],
  ['/site.webmanifest','site.webmanifest'], ['/brand-wordmark.webp','brand-wordmark.webp'],
  ['/brand-icon-64.png','brand-icon-64.png'], ['/brand-icon-192.png','brand-icon-192.png'],
  ['/brand-icon-512.png','brand-icon-512.png']
]);
// V4 is a review-only namespace using the existing authenticated gateway.
const FRONTEND_REVIEW = 'frontend-v4-review';
const reviewFiles = [
  'index.html', 'css/styles.css', 'js/app.js', 'js/rules.js', 'js/workspace.js',
  ...['hero-forensics', 'holders', 'liquidity', 'network-globe', 'passport', 'pvi',
      'risk', 'wallet', 'workflow'].map(name => `assets/${name}.svg`),
  ...['account', 'alerts', 'api-access', 'automation', 'company', 'developers', 'holders',
      'intelligence', 'liquidity', 'monitor', 'passport', 'pricing', 'pvi', 'risk', 'roadmap',
      'terminal', 'wallet'].map(name => `pages/${name}.html`)
];
for (const file of reviewFiles) ASSETS.set(`/${FRONTEND_REVIEW}/${file}`, `${FRONTEND_REVIEW}/${file}`);
ASSETS.set(`/${FRONTEND_REVIEW}/`, `${FRONTEND_REVIEW}/index.html`);

const RELEASE_FILES = [
  `/${FRONTEND_REVIEW}/pages/terminal.html`,
  `/${FRONTEND_REVIEW}/pages/pvi.html`,
  `/${FRONTEND_REVIEW}/pages/monitor.html`,
  `/${FRONTEND_REVIEW}/pages/automation.html`,
  '/automation.js',
  `/${FRONTEND_REVIEW}/pages/wallet.html`,
  `/${FRONTEND_REVIEW}/pages/holders.html`,
  `/${FRONTEND_REVIEW}/css/styles.css`,
  '/holder-distribution.js', `/${FRONTEND_REVIEW}/pages/passport.html`,
  '/cached-history.js', '/saved-history-search.js', '/wallet-network.js'
];

const REVIEW_ENTRY=new Set(['index.html','nav.js','styles.css','entry.js','forensics.svg','inter.woff2','jetbrains-mono.woff2']);
const TYPES = {
  woff2:'font/woff2',
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', js: 'application/javascript; charset=utf-8', webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml'
};
const digest = value => createHash('sha256').update(value).digest();
const TEST_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "connect-src 'self' https://api.dexscreener.com",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'"
  ].join('; '),
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer'
};

function testServer({ password, radarKey, request, revision, access=null, billing=null, historyCacheMs=3000, dynamic=false, publicMarketGateway=null }) {
  if (!password || !radarKey || password === radarKey) throw Error('Set distinct website and Radar test credentials');
  const loadSnapshot = createSnapshotLoader({ request });
  const supplement=dynamic&&process.env.RENDER_SERVICE_NAME==='ai-meme-radar-research-gateway-test'
    ?require('./radar-snapshot.cjs').profileFallback({request}):null;
  const intelligence=dynamic?require('./dynamic-research.cjs').createDynamic(radarKey,request):null;
  const scanToken = createTokenScan({key:radarKey,request});
  const developerMarket=createDeveloperMarket({billing,gateway:publicMarketGateway});
  const rulePreview=createRulePreview({key:radarKey,request});
  const ledgerRequest=createHistoryTransport({request,cacheMs:historyCacheMs,log:entry=>console.info(JSON.stringify(entry))});
  const historyRequest=createHistoryTransport({request,cacheMs:historyCacheMs,log:entry=>console.info(JSON.stringify(entry))});
  const commit = typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision) ? revision : null;
  const expected = digest('Basic ' + Buffer.from('reviewer:' + password).toString('base64'));
  let releaseFiles,review;
  async function releaseManifest() {
    releaseFiles ??= Promise.all(RELEASE_FILES.map(async route => {
      const body = await readFile(join(__dirname, ASSETS.get(route)));
      return [route, digest(body).toString('hex')];
    })).then(Object.fromEntries).catch(error => {
      releaseFiles = undefined;
      throw error;
    });
    return { profile: 'AUTHENTICATED_GATEWAY_TEST', source_revision: commit, files: await releaseFiles };
  }

  return createServer(async (req, res) => {
    const send = (code, type, body, headers = {}) => {
      res.writeHead(code, { ...TEST_HEADERS, 'X-Radar-Gateway-Revision':commit||'local', 'Content-Type': type, ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const json = (code, body, headers) => send(code, 'application/json', JSON.stringify(body), headers);
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { return json(400, { status: 'INVALID_URL' }); }
    if(url.pathname==='/robots.txt' && ['GET','HEAD'].includes(req.method))return send(200,'text/plain; charset=utf-8',require('./discovery.cjs').deny);
    if(url.pathname==='/api/billing/stripe-webhook')return billing?billing.handle(req,res,url,json):json(503,{status:'SANDBOX_DISABLED',access_granted:false});
    if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(req.method)) return json(200, { status: 'OK', revision: commit });
    const basic=timingSafeEqual(expected,digest(req.headers.authorization||''));
    const assertion=req.headers['cf-access-jwt-assertion'];
    delete req.headers['cf-access-jwt-assertion'];
    if (!basic&&!(dynamic&&access?.(req.method,url.pathname,assertion))) {
      return send(401, 'text/plain', 'Sign in to the website test environment.', {
        'WWW-Authenticate': 'Basic realm="AI Meme Radar website test", charset="UTF-8"'
      });
    }

    try {
      if(dynamic&&url.pathname.startsWith('/platform/')){
        if(!['GET','HEAD'].includes(req.method))return json(405,{status:'METHOD_NOT_ALLOWED'});
        const file=url.pathname.slice('/platform/'.length)||'index.html';
        if(!REVIEW_ENTRY.has(file))return json(404,{status:'NOT_FOUND'});
        return send(200,TYPES[file.split('.').pop()],await readFile(join(__dirname,'reviewer-v4',file)),{
          'Content-Security-Policy':"default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
        });
      }
      if(dynamic&&url.pathname.startsWith('/staging/')){
        if(!['GET','HEAD'].includes(req.method))return json(405,{status:'METHOD_NOT_ALLOWED'});
        const file=url.pathname.slice('/staging/'.length)||'index.html';
        if(!['index.html','styles.css','app.js','public-scanner.js'].includes(file))return json(404,{status:'NOT_FOUND'});
        return send(200,TYPES[file.split('.').pop()],await readFile(join(__dirname,'staging',file)),{
          'Content-Security-Policy':"default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
        });
      }
      if(url.pathname.startsWith('/candidate/')){
        if(!['GET','HEAD'].includes(req.method))return json(405,{status:'METHOD_NOT_ALLOWED'});
        const prefix='/candidate/'+commit+'/';
        if(!commit||!url.pathname.startsWith(prefix)||url.search)return json(404,{status:'NOT_FOUND'});
        review??=require('./release-review.cjs').reviewFiles(commit);
        const name=url.pathname.slice(prefix.length)||'index.html';
        if(!review.has(name))return json(404,{status:'NOT_FOUND'});
        return send(200,TYPES[name.split('.').pop()],review.get(name),{
          'Content-Security-Policy':"default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'"
        });
      }
      if (url.pathname === '/release-manifest.json') {
        if (!['GET', 'HEAD'].includes(req.method)) return json(405, { status: 'METHOD_NOT_ALLOWED' });
        if (url.search) return json(400, { status: 'INVALID_TARGET' });
        return json(200, await releaseManifest());
      }
      // Remains behind TEST reviewer auth; never exposes the engine key to browsers.
      if(url.pathname==='/api/billing/developer-market')return developerMarket(req,res,url,json);
      if(url.pathname==='/api/public/market')return publicMarketGateway?publicMarketGateway(req,res,url,json):json(503,{status:'MARKET_UNAVAILABLE'});
      if(url.pathname==='/api/radar/intelligence'&&intelligence)return intelligence(req,res,url,json);
      if(url.pathname==='/api/radar/token-scan')return scanToken(req,res,url,json);
      if(url.pathname==='/api/radar/rules/evaluate')return rulePreview(req,res,url,json);
      if(url.pathname.startsWith('/api/billing/'))return billing?billing.handle(req,res,url,json):json(503,{status:'SANDBOX_ACCOUNT_ADAPTER_UNAVAILABLE',access_granted:false});
      if (url.pathname === '/api/radar/snapshot') {
        if (req.method !== 'GET') return json(405, { status: 'METHOD_NOT_ALLOWED' });
        if (url.search) return json(400, { status: 'INVALID_TARGET' });
        const cached = await loadSnapshot(radarKey);
        const snapshot = supplement ? await supplement(cached) : cached;
        const code = {READY:200, STALE:200, EMPTY:200, DEGRADED:200, RETRY_LATER:429, BACKEND_TIMEOUT:504}[snapshot.status] ?? 503;
        return json(code, {...snapshot,gateway_revision:commit}, code === 429 ? {'Retry-After':String(snapshot.retry_after_seconds)} : undefined);
      }
      if(url.pathname==='/api/radar/history-targets'){
        if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
        const address=url.searchParams.get('address');
        const model=require('./unified-search.js');
        if(url.searchParams.size!==1||!model.CHAINS.some(chain=>model.valid(chain,address)))return json(400,{status:'INVALID_TARGET'});
        const result=await loadSavedTargets(address,radarKey,historyRequest);
        const code={READY:200,EMPTY:200,RETRY_LATER:429,BACKEND_TIMEOUT:504}[result.status]??503;
        return json(code,result,code===429?{'Retry-After':String(result.retry_after_seconds)}:undefined);
      }
      const ledger = url.pathname === '/api/radar/holder-history';
      const onchain = ledger || url.pathname === '/api/radar/onchain-history';
      const index=url.pathname==='/api/radar/history-pools';
      if (index || onchain || url.pathname === '/api/radar/history') {
        if (req.method !== 'GET') return json(405, { status: 'METHOD_NOT_ALLOWED' });
        const target = (index||ledger)?readAsset(url.searchParams):readTarget(url.searchParams);
        if (!target || (onchain && target.chain !== 'solana')) return json(400, { status: 'INVALID_TARGET' });
        const history = await loadHistory(target, radarKey, ledger?ledgerRequest:historyRequest, onchain, index);
        const code = {
          READY: 200, EMPTY: 200, RETRY_LATER: 429, BACKEND_TIMEOUT: 504
        }[history.status] ?? 503;
        const headers = history.retry_after_seconds ? { 'Retry-After': String(history.retry_after_seconds) } : undefined;
        return json(code, history, {...headers,'X-Radar-Gateway-Revision':commit||'UNREPORTED',
         'X-Radar-History-Hop':history.diagnostic?.origin||'GATEWAY_VALIDATION',
         ...(history.diagnostic?.request_id?{'X-Radar-Request-Id':history.diagnostic.request_id}:{})});
      }
      if (!['GET', 'HEAD'].includes(req.method)) return json(405, { status: 'METHOD_NOT_ALLOWED' });
      if (url.pathname === `/${FRONTEND_REVIEW}`) {
        return send(308, 'text/plain', '', { Location: `/${FRONTEND_REVIEW}/` });
      }
      const file = ASSETS.get(url.pathname);
      if (!file) return json(404, { status: 'NOT_FOUND' });
      let body = await readFile(join(__dirname, file));
      if(dynamic&&file.startsWith('frontend-v4-review/')&&file.endsWith('.html'))
        body=body.toString().replace('<html lang="en">','<html lang="en" data-review="authenticated">')
         .replace('DESIGN PREVIEW • Research capabilities in development. No live data, checkout or trading.',
          'Authenticated TEST · Evidence availability varies by network. No trading or live billing.');
      if(dynamic&&/^frontend-v4-review\/pages\/(terminal|wallet|holders|liquidity|risk|passport|pvi|monitor)\.html$/.test(file))
        body=body.toString().replace('</body>','<script defer src="/dynamic-research.js"></script></body>');
      if (file === 'config.js') {
        body = body + '\nwindow.RADAR_CACHED_HISTORY_ENABLED = true;\nwindow.RADAR_READONLY_SNAPSHOT_ENABLED = true;\nwindow.RADAR_ACCOUNT_REVIEW_ENABLED = '+String(billing!==null)+';\nwindow.RADAR_SANDBOX_LOGIN_ENABLED = '+String(billing?.loginEnabled===true)+';\n';
      }
      return send(200, TYPES[file.split('.').pop()], body);
    } catch {
      return json(503, { status: 'UNAVAILABLE' });
    }
  });
}

if (require.main === module) {
  let publicMarketGateway=null;
  if(process.env.RADAR_PUBLIC_MARKET_GATEWAY_ENABLED==='1'){
    // Explicit isolated authenticated review only. No change to public/main hosting.
    const expectedService=process.env.RADAR_PUBLIC_MARKET_GATEWAY_SERVICE_NAME;
    const isolated=expectedService==='ai-meme-radar-research-gateway-test'&&process.env.SCANNER_REVIEW_KEY;
    if(isolated&&!/^[a-f0-9]{64}$/.test(isolated))throw Error('INVALID_SCANNER_REVIEW_KEY');
    const key=isolated||process.env.RADAR_PUBLIC_MARKET_GATEWAY_KEY;
    if(!expectedService||expectedService!==process.env.RENDER_SERVICE_NAME||
       !['ai-meme-radar-research-gateway-test','ai-meme-radar-website-review-test'].includes(expectedService)||
       key===process.env.RADAR_TEST_ACCESS_KEY||key===process.env.RADAR_WEBSITE_TEST_PASSWORD)
      throw Error('INVALID_PUBLIC_MARKET_REVIEW_SCOPE');
    publicMarketGateway=createPublicMarketGateway({endpoint:isolated?'https://radar-market-staging.onrender.com/api/research/public-market':process.env.RADAR_PUBLIC_MARKET_ENDPOINT,key});
  }
  let billing=null;
  try{billing=require('./sandbox-account.cjs').sandboxAdapter(process.env);}
  catch{console.warn('Sandbox billing held. Check isolated identity, storage and test configuration.');}
  let access=null;
  try{access=require('./review-access.cjs').reviewerAccess(process.env);}
  catch{console.warn('Reviewer Access configuration held');}
  const server = testServer({
    billing,access,
    dynamic:process.env.RADAR_DYNAMIC_RESEARCH==='1'&&process.env.RENDER_SERVICE_NAME==='ai-meme-radar-research-gateway-test',
    publicMarketGateway,
    password: process.env.RADAR_WEBSITE_TEST_PASSWORD,
    radarKey: process.env.RADAR_TEST_ACCESS_KEY,
    revision: process.env.RENDER_GIT_COMMIT
  });
  server.listen(Number(process.env.PORT) || 10000, '0.0.0.0',()=>{
    require('./holder-acceptance.cjs').run(server,process.env);
    require('./scanner-acceptance.cjs').run(server,process.env).catch(()=>console.warn('SCANNER_TEST HELD'));
    require('./dynamic-acceptance.cjs').run(server,process.env).catch(()=>console.warn('DYNAMIC_TEST failed'));
    require('./dynamic-acceptance.cjs').schedule(server,process.env).catch(()=>console.warn('SCHEDULE_TEST held'));
    if(process.env.RENDER_SERVICE_NAME==='ai-meme-radar-website-review-test'){
      require('./release-review.cjs').probe(server,process.env.RENDER_GIT_COMMIT,process.env.RADAR_WEBSITE_TEST_PASSWORD)
        .catch(()=>console.warn('RELEASE_REVIEW_HELD'));
    }
  });
}

module.exports = { testServer };

