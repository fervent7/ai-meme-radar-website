"""Synthetic UI acceptance only; no real saved records or provider requests."""
import subprocess,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ASSET_ADDRESS='0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82'
POOL='0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1'
OTHER='0x'+'b'*40
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');
const [address,pool,other]=process.argv.slice(1);
const data={chain:'bsc',contract_address:address,pools:[pool,other].map((p,i)=>({pool_address:p,observations:[0,1].map(j=>({chain:'bsc',contract_address:address,pool_address:p,source:'DexScreener token-pairs API',observed_at_utc:(i?'2026-11-11':'2026-11-12')+(j?'T12:00:00Z':'T11:00:00Z'),holder_status:'UNAVAILABLE',liquidity_usd:i?200:100,volume_5m_usd:j?0:null}))}))};
for(const p of data.pools){
 const time=p.observations.at(-1).observed_at_utc;
 const metrics=Object.fromEntries(['liquidity_usd','volume_5m_usd','buys_5m','sells_5m','holder_count','unique_buyers_5m','holder_growth_pct'].map(name=>[name,{verification:'UNAVAILABLE',value:null,source:null,observed_at_utc:null,fresh_until_utc:null,freshness:'MISSING',reason:'METRIC_MISSING'}]));
 metrics.liquidity_usd={verification:'UNAVAILABLE',value:null,source:'DexScreener token-pairs API',observed_at_utc:time,fresh_until_utc:new Date(Date.parse(time)+120000).toISOString(),freshness:'STALE',reason:'STALE_EVIDENCE'};
 p.evidence_coverage={schema_version:1,scope:'RESEARCH_ONLY',input_basis:'SAVED_HISTORY',identity:{chain:'bsc',token_address:address,pool_address:p.pool_address},transaction_authorized:false,current_security_clearance:false,pvi_issuance_status:'NOT_ISSUED',revocation_status:'NOT_CHECKED',freshness_basis:'SOURCE_OBSERVATION_TIME_NOT_PVI_EXPIRY',evaluated_at_utc:new Date().toISOString(),max_age_seconds:120,metrics};
}
const server=testServer({password:'browser-fixture',radarKey:'backend-fixture',request:async()=>Response.json(data)});
server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
''',ASSET_ADDRESS,POOL,OTHER],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (360,390,1440):
   context=browser.new_context(viewport={'width':width,'height':900},http_credentials={'username':'reviewer','password':'browser-fixture'})
   external=[]
   def intercept(route):
    if route.request.url.startswith(origin+'/'):route.continue_()
    else:external.append(route.request.url);route.abort()
   context.route('**/*',intercept)
   page=context.new_page()
   url=origin+'/research.html?source=saved&chain=bsc&address='+ASSET_ADDRESS+'&pool='+POOL
   requests=[]
   page.on('request',lambda request:requests.append(request.url))
   page.goto(url)
   expect(page.locator('.selected-pool-indicator')).to_contain_text(POOL)
   expect(page.locator('#savedPoolSelect')).to_have_count(0)
   expect(page.locator('.selected-pool-indicator')).to_be_visible()
   expect(page.locator('.selected-pool-indicator')).to_contain_text(POOL)
   saved=page.locator('#savedHistoryResults')
   expect(saved).to_contain_text('Saved observations loaded.')
   expect(saved).to_contain_text(POOL)
   expect(saved).to_contain_text('2026-11-12')
   slider=page.get_by_role('slider',name='Saved observation',exact=True)
   slider.focus();slider.press('Home')
   expect(page.locator('.saved-observation-explorer')).to_contain_text('Observation 1 of 2')
   expect(page.locator('.saved-observation-explorer')).to_contain_text('2026-11-12T11:00:00Z')
   slider.press('End')
   expect(page.locator('.saved-observation-explorer')).to_contain_text('Observation 2 of 2')
   page.get_by_role('tab',name='Passport',exact=True).click()
   dossier=page.get_by_role('region',name='Selected token passport evidence')
   expect(dossier).to_contain_text('PVI NOT ISSUED')
   expect(dossier).to_contain_text(POOL)
   dossier.get_by_role('button',name='Unique buyer wallets',exact=True).click()
   expect(dossier).to_contain_text('Evidence state: UNAVAILABLE')
   expect(dossier).to_contain_text('Value at that assessment: Unavailable')
   dossier.get_by_role('button',name='Reported liquidity',exact=True).click()
   expect(dossier).to_contain_text('STALE')
   expect(dossier).to_contain_text('2026-11-12T12:02:00.000Z')
   before=len(requests)
   page.get_by_label('Passport saved observation',exact=True).select_option('0')
   expect(dossier.locator('dl')).to_contain_text('2026-11-12T11:00:00Z')
   assert len(requests)==before
   page.goto(url.replace(POOL,OTHER))
   expect(saved).to_contain_text('2026-11-11')
   expect(page.get_by_role('region',name='Selected token passport evidence')).to_contain_text(OTHER)
   expect(page.get_by_role('region',name='Selected token passport evidence')).not_to_contain_text(POOL)
   assert '2026-11-12' not in page.locator('#savedHistoryResults article.selected-evidence-context').inner_text()
   assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
   assert external==[],external
   page.evaluate("document.body.insertAdjacentHTML('afterbegin','<p style=\"padding:16px;color:#f6c65b\">SYNTHETIC SAVED-HISTORY UI TEST — NOT GENUINE CAKE RECORDS</p>')")
   Path('browser-evidence').mkdir(exist_ok=True)
   page.screenshot(path=f'browser-evidence/saved-pool-selection-{width}.png',full_page=True)
   page.goto(url.replace(POOL,'0x'+'c'*40))
   expect(page.locator('#savedHistoryStatus')).to_contain_text('Another pool was not substituted.')
   assert page.locator('#savedPoolSelect').count()==0
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_UI_ONLY','widths':[360,390,1440],'exact_pool_selection':'PASS','market_requests':0,'genuine_CAKE_saved_records':'NOT_RUN_AUTHENTICATED_ACCESS_UNAVAILABLE'}))
finally:server.terminate();server.wait(timeout=5)
