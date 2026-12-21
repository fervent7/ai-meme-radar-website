"""Synthetic unified-search acceptance; no genuine records or external provider calls."""
import subprocess,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ASSET='0x'+'a'*40
POOL='0x'+'b'*40
DEEP='0x'+'c'*40
MISSING='0x'+'d'*40
HELD='0x'+'f'*40
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');const [asset,pool,deep,held]=process.argv.slice(1);
function target(chain,p,liquidity){return {chain,asset_address:asset,pool_address:p,status:'SAVED',returned_observations:1,latest_observed_at_utc:'2026-11-29T14:23:38Z',liquidity_usd:liquidity,liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED'};}
const targets=[target('bsc',pool,1000),target('bsc',deep,5000),target('base',pool,2000),target('arbitrum',pool,3000),
 {...target('bsc',held,9000),status:'EVIDENCE_HELD'}];
const server=testServer({password:'browser-fixture',radarKey:'backend-fixture',request:async url=>{
 const address=url.searchParams.get('address');
 if(url.pathname==='/api/research/saved-targets')return Response.json({status:address===asset?'READY':'EMPTY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:address,targets:address===asset?targets:[],security_clearance:false,transaction_authorized:false});
 const chain=url.searchParams.get('chain');
 return Response.json({chain,contract_address:address,pools:targets.filter(x=>x.chain===chain&&address===asset).map(x=>({pool_address:x.pool_address,observations:[{chain,contract_address:address,pool_address:x.pool_address,observed_at_utc:x.latest_observed_at_utc,source:'DexScreener token-pairs API',liquidity_usd:x.liquidity_usd,volume_5m_usd:0,holder_status:'UNAVAILABLE'}]}))});
}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
''',ASSET,POOL,DEEP,HELD],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
pairs=[{'chainId':c,'dexId':'pancakeswap','pairAddress':p,'baseToken':{'address':ASSET,'symbol':'FIXTURE'},'quoteToken':{'address':'0x'+'e'*40,'symbol':'QUOTE'},'liquidity':{'usd':v}} for c,p,v in [('bsc',HELD,9000),('bsc',POOL,1000),('bsc',DEEP,5000),('base',POOL,2000)]]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (360,390,1440):
   context=browser.new_context(viewport={'width':width,'height':900},has_touch=width<500,
                               http_credentials={'username':'reviewer','password':'browser-fixture'})
   calls=[]
   def intercept(route):
    if route.request.url.startswith(origin+'/'):route.continue_()
    elif route.request.url.startswith('https://api.dexscreener.com/latest/dex/search'):
     calls.append(route.request.url);route.fulfill(json={'pairs':pairs if ASSET in route.request.url else []},headers={'access-control-allow-origin':'*'})
    else:route.abort()
   context.route('**/*',intercept);page=context.new_page();page.goto(origin+'/research.html')
   page.locator('#address').fill(ASSET)
   if width<500:page.locator('#searchBtn').tap()
   else:page.locator('#searchBtn').press('Enter')
   expect(page.locator('#savedChainSelect')).to_be_visible();expect(page.locator('#savedChainSelect')).to_have_value('')
   assert page.locator('#savedPoolSelect').count()==0
   page.locator('#savedChainSelect').focus()
   page.locator('#savedChainSelect').select_option('bsc')
   expect(page.locator('#savedChainSelect')).to_be_focused()
   expect(page.locator('#savedPoolSelect')).to_have_value(DEEP)
   expect(page.locator('#savedPoolSelect option').first).to_have_attribute('value',HELD)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#research-view-context')).to_contain_text('bsc')
   page.locator('#savedPoolSelect').select_option(HELD,force=True)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved evidence HELD')
   expect(page.locator('.selected-evidence-context')).to_have_attribute('data-pool',HELD)
   page.locator('#savedChainSelect').select_option('base')
   expect(page.locator('#savedPoolSelect')).to_have_value(POOL)
   expect(page.locator('#research-view-context')).to_contain_text('base')
   page.locator('#savedChainSelect').select_option('arbitrum')
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#research-view-context')).to_contain_text('arbitrum')
   assert len(calls)==1,calls
   assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
   page.evaluate("document.body.insertAdjacentHTML('afterbegin','<p>SYNTHETIC UNIFIED SEARCH TEST — NO GENUINE INTELLIGENCE</p>')")
   Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/unified-chain-choice-{width}.png',full_page=True)
   before=len(calls);page.goto(origin+'/research.html?source=saved&address='+ASSET)
   expect(page.locator('#savedChainSelect')).to_be_visible();page.locator('#savedChainSelect').select_option('bsc')
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   assert len(calls)==before,'Saved-only mode requested indexed provider'
   page.goto(origin+'/research.html?source=saved&address='+MISSING)
   expect(page.locator('#savedHistoryStatus')).to_contain_text('Missing evidence does not mean zero')
   held_calls=[]
   def held_metadata(route):
    route.fulfill(json={'status':'READY','asset_address':ASSET,'targets':[{'chain':'bsc','asset_address':ASSET,'pool_address':POOL,'status':'EVIDENCE_HELD','liquidity_usd':999999,'liquidity_source':'HISTORICAL_DEXSCREENER_REPORTED'}]})
   def unexpected_history(route):
    held_calls.append(route.request.url);route.abort()
   page.route('**/api/radar/history-targets?*',held_metadata)
   page.route('**/api/radar/history?*',unexpected_history)
   page.goto(origin+'/research.html?source=saved&address='+ASSET)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved evidence HELD')
   expect(page.locator('#savedPoolSelect')).to_contain_text('Liquidity unknown')
   assert len(calls)==before,'Held saved-only lookup requested market provider'
   assert held_calls==[],'Held metadata auto-loaded history'
   page.unroute('**/api/radar/history-targets?*',held_metadata)
   page.unroute('**/api/radar/history?*',unexpected_history)
   rate_calls=[]
   def limited(route):
    rate_calls.append(1);route.fulfill(status=429,json={'status':'RETRY_LATER'},headers={'Retry-After':'90'})
   page.route('**/api/radar/history-targets?*',limited)
   page.goto(origin+'/research.html');page.locator('#address').fill(ASSET);page.locator('#searchBtn').click()
   expect(page.locator('#savedChainSelect')).to_be_visible()
   expect(page.locator('#savedHistoryStatus')).to_contain_text('HTTP429')
   page.locator('#savedChainSelect').select_option('bsc')
   expect(page.locator('#savedHistoryStatus')).to_contain_text('HTTP429')
   page.locator('#savedHistorySearch').click()
   expect(page.locator('#savedHistoryStatus')).to_contain_text('cooldown remains active')
   assert len(rate_calls)==1,'Cooldown sent another metadata request'
   assert page.locator('.selected-evidence-context').count()==0,'Cooldown retained previous evidence context'
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_UNIFIED_SEARCH_ONLY','viewports':[360,390,1440],'ambiguous_chain_choice':'PASS','liquidity_ranked_exact_pool':'PASS','saved_only_provider_requests':0,'hosted_CAKE_retested':False}))
finally:server.terminate();server.wait(timeout=5)
