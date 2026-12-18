"""V4 address-only acceptance with synthetic saved records; no blockchain requests."""
import json, subprocess, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ASSET = '0x' + 'a' * 40
LOW, BEST, HELD = ['0x' + c * 40 for c in 'bcd']
server = subprocess.Popen(['node', '-e', r'''
const {testServer}=require('./website-test-server.cjs');
const [asset,low,best,held]=process.argv.slice(1);
const targets=[{p:low,v:100},{p:best,v:500},{p:held,v:900,status:'EVIDENCE_HELD'}].map(x=>({chain:'bsc',asset_address:asset,pool_address:x.p,status:x.status||'SAVED',liquidity_usd:x.v,liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED',latest_observed_at_utc:'2026-12-01T12:01:00Z'}));
const server=testServer({password:'fixture-only',radarKey:'backend-fixture-only',request:async url=>{
 if(url.pathname==='/api/research/saved-targets')return Response.json({status:'READY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:asset,targets,security_clearance:false,transaction_authorized:false});
 return Response.json({chain:'bsc',contract_address:asset,pools:targets.map(t=>({pool_address:t.pool_address,observations:[0,1].map(n=>({chain:'bsc',contract_address:asset,pool_address:t.pool_address,source:'DexScreener token-pairs API',observed_at_utc:'2026-12-01T12:0'+n+':00Z',liquidity_usd:t.liquidity_usd,volume_5m_usd:n?0:null,holder_status:'UNAVAILABLE'}))}))});
}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
''', ASSET, LOW, BEST, HELD], stdout=subprocess.PIPE, text=True)
origin = 'http://127.0.0.1:' + server.stdout.readline().strip()
path = '/frontend-v4-review/pages/terminal.html'
results = []
try:
 with sync_playwright() as p:
  browser = p.chromium.launch(executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE"))
  for width in (320, 390, 430, 768, 1366, 1440, 1920):
   height = 900 if width==1440 else 1080 if width==1920 else 1000
   context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width<500,
      is_mobile=width<500, user_agent=('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36' if width<500 else None), http_credentials={'username': 'reviewer', 'password': 'fixture-only'})
   external, api, errors = [], [], []
   def route(r):
    if r.request.url.startswith(origin + '/'):
     if '/api/' in r.request.url: api.append(r.request.url)
     r.continue_()
    else: external.append(r.request.url); r.abort()
   context.route('**/*', route)
   page = context.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
   page.goto(origin + path)
   expect(page.locator('input:not([type=hidden]):not([type=checkbox])')).to_have_count(1)
   page.locator('#address').fill(ASSET)
   if width<500: page.locator('#savedHistorySearch').tap()
   else: page.locator('#address').press('Enter')
   expect(page.locator('.selected-evidence-context')).to_have_attribute('data-pool', BEST)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#savedHistoryResults')).to_contain_text('2026-12-01T12:01:00Z')
   expect(page.locator('#savedHistoryResults')).to_contain_text('Historical liquidity is not current')
   expect(page.locator('#savedPoolSelect')).to_have_count(0)
   assert not any('Pool' == s.strip() for s in page.locator('th').all_text_contents())
   assert len(api)==2, api
   assert 'pool='+BEST in api[1], api
   assert external==[], external
   assert errors==[], errors
   # The actual workbench uses its region label; cells must remain readable.
   scroll=page.get_by_role('region',name='Scrollable saved evidence table',exact=True)
   assert scroll.locator('th').first.bounding_box()['width'] >= 100
   if width<500:
    assert scroll.evaluate('e=>e.scrollWidth>e.clientWidth')
    scroll.focus();scroll.press('ArrowRight')
    expect(scroll).not_to_have_js_property('scrollLeft',0)
   if width>=1366:
    expect(page.locator('.main-nav')).to_be_visible()
    expect(page.locator('.mobile-toggle')).to_be_hidden()
    chart=page.locator('.evidence-workbench-layout figure').bounding_box()
    grid=scroll.bounding_box()
    assert chart['x']+chart['width']<=grid['x'] and abs(chart['y']-grid['y'])<2
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth'), width
   page.evaluate("document.querySelector('.preview-notice').textContent='SYNTHETIC SAVED-HISTORY ACCEPTANCE — NOT GENUINE CHAIN DATA'")
   Path('browser-evidence').mkdir(exist_ok=True)
   page.screenshot(path=f'browser-evidence/v4-auto-pool-{width}.png', full_page=True)
   # Exact bookmarks preserve identities, without restoring a manual selector.
   page.goto(origin+path+'?source=saved&chain=bsc&address='+ASSET+'&pool='+LOW)
   expect(page.locator('.selected-evidence-context')).to_have_attribute('data-pool', LOW)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#savedPoolSelect')).to_have_count(0)
   # A fresh address submission must not inherit a bookmark's hidden chain/pool.
   before_lookup=len(api)
   page.locator('#savedHistorySearch').click()
   expect(page.locator('.selected-evidence-context')).to_have_attribute('data-pool', BEST)
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   assert '/history-targets?' in api[before_lookup], api[before_lookup:]
   # Held-only metadata cannot trigger a history request.
   def held(r): r.fulfill(json={'status':'READY','asset_address':ASSET,'targets':[{'chain':'bsc','asset_address':ASSET,'pool_address':HELD,'status':'EVIDENCE_HELD'}]})
   page.route('**/api/radar/history-targets?*', held)
   before=len([x for x in api if '/history?' in x])
   page.goto(origin+path+'?source=saved&address='+ASSET)
   expect(page.locator('#savedHistoryStatus')).to_contain_text('Saved evidence HELD')
   assert len([x for x in api if '/history?' in x])==before
   page.unroute('**/api/radar/history-targets?*', held)
   # Same EVM address on two networks requires only network disambiguation.
   def ambiguous(r): r.fulfill(json={'status':'READY','asset_address':ASSET,'targets':[{'chain':c,'asset_address':ASSET,'pool_address':BEST,'status':'SAVED','latest_observed_at_utc':'2026-12-01T12:01:00Z'} for c in ('bsc','base')]})
   page.route('**/api/radar/history-targets?*', ambiguous)
   page.goto(origin+path+'?source=saved&address='+ASSET)
   expect(page.locator('#savedChainSelect')).to_be_visible()
   assert len([x for x in api if '/history?' in x])==before
   page.locator('#savedChainSelect').select_option('bsc')
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#savedPoolSelect')).to_have_count(0)
   assert len([x for x in api if '/history?' in x])==before+1
   results.append({'width':width,'height':height,'touch':width<500,'automatic_exact_history':'PASS','overflow':'NONE','initial_saved_requests':2,'external_requests':0,'held_and_network_gates':'PASS'})
   context.close()
  browser.close()
 report={'scope':'SYNTHETIC_BROWSER_ONLY','results':results,'genuine_saved_history':'REQUIRES_HOSTED_AUTHENTICATED_ACCEPTANCE'}
 Path('browser-evidence/v4-auto-pool-report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report))
finally:
 server.terminate(); server.wait(timeout=5)
