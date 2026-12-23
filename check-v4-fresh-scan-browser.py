"""Synthetic engine-to-V4 acceptance; no live provider calls or external alerts."""
import json,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
TOKEN,POOL='A'*43,'B'*43
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');const [token,pool]=process.argv.slice(1);
const server=testServer({password:'fresh-browser-fixture',radarKey:'backend-fixture',request:async(target,options)=>{const url=new URL(target);
 if(url.pathname==='/api/research/token-scan'){
 const now=Date.now(),first=new Date(now-717000).toISOString(),latest=new Date(now-4000).toISOString();
 return Response.json({status:'MARKET_ONLY',chain:'solana',contract_address:token,
 token:{name:'Synthetic fixture',symbol:'FIXTURE'},pool:{address:pool},source:'DexScreener token-pairs API',observed_at_utc:new Date(now).toISOString(),
 market:{liquidity_usd:5000,volume_5m_usd:200,buys_5m:2,sells_5m:0},verification:{holder_status:'VERIFIED',holder_count:1359,holder_lookup_mode:'NEW',holder_source:'Helius getTokenAccounts',holder_observed_at_utc:latest},
 risk_monitor:{storage_error:null,history_persistence:'SUPABASE_POSTGRESQL',holder_growth_pct:0.97,holder_trend:{status:'INCREASING',first_holder_count:1346,latest_holder_count:1359,holder_source:'Helius getTokenAccounts',verified_observations:2,first_observed_at_utc:first,latest_observed_at_utc:latest,growth_count:13}},scan_scope:'USER_REQUESTED_BOUNDED_RESEARCH',
 notification_enabled:false,transaction_authorized:false,security_clearance:false,pvi_status:'NOT_ISSUED',
 research_alerts:{scope:'RESEARCH_ONLY',external_notifications_enabled:false,target:{chain:'solana',token_address:token,pool_address:pool},categories:{QUALIFIED_ORGANIC_VOLUME:{decision:'UNVERIFIED'}}}},
 {headers:{'X-Radar-Backend-Revision':'a'.repeat(40)}}); }
 if(url.pathname==='/api/research/saved-targets')return Response.json({status:'READY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:token,
 targets:[{chain:'solana',asset_address:token,pool_address:pool,status:'SAVED',liquidity_usd:1000,liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED',latest_observed_at_utc:'2026-11-19T12:11:00Z'}],security_clearance:false,transaction_authorized:false});
 return Response.json({chain:'solana',contract_address:token,pools:[{pool_address:pool,observations:Array.from({length:12},(_,i)=>({chain:'solana',contract_address:token,pool_address:pool,source:'DexScreener token-pairs API',observed_at_utc:'2026-11-19T12:'+String(i).padStart(2,'0')+':00Z',liquidity_usd:1000,volume_5m_usd:10,holder_status:'UNAVAILABLE'}))}]});
}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
''',TOKEN,POOL],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width,height in [(390,844),(1440,900),(1920,1080)]:
   context=browser.new_context(viewport={'width':width,'height':height},has_touch=width<500,is_mobile=width<500,http_credentials={'username':'reviewer','password':'fresh-browser-fixture'})
   external,scans,errors=[],[],[]
   def route(r):
    if r.request.url.startswith(origin+'/'):
     if '/api/radar/token-scan' in r.request.url:scans.append(r.request.url)
     r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route);page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(origin+'/frontend-v4-review/pages/terminal.html')
   page.locator('#address').fill(TOKEN)
   expect(page.get_by_role('button',name='Scan Token',exact=True)).to_be_visible()
   expect(page.get_by_role('button',name='Saved History',exact=True)).to_be_visible()
   page.get_by_role('button',name='Saved History',exact=True).click()
   expect(page.locator('#savedHistoryResults')).to_contain_text('Saved observations loaded.')
   expect(page.locator('#savedHistoryResults')).to_contain_text('19 Nov 2026')
   assert scans==[],'Saved History must never start a fresh scan'
   expect(page.locator('#savedPoolSelect')).to_have_count(0)
   page.get_by_role('button',name='Scan Token',exact=True).click()
   fresh=page.get_by_role('region',name='Fresh engine research',exact=True)
   expect(page.locator('#freshScanStatus')).to_contain_text(re.compile('Engine market observation received|Cached gateway response received; original evidence times retained'))
   if 'Cached gateway response' in page.locator('#freshScanStatus').inner_text():
    assert 'Gateway response: CACHED' in fresh.locator('details').first.text_content()
   expect(fresh).to_contain_text('5,000');expect(fresh).to_contain_text('1,359');expect(fresh).to_contain_text('0.97%')
   expect(fresh).to_contain_text('1,346 → 1,359 (+13)');expect(fresh).to_contain_text('11 min 53 s')
   expect(fresh).to_contain_text('Unique buyers'); expect(fresh).to_contain_text('Unavailable — verified swap-owner evidence required')
   expect(fresh).to_contain_text('Insufficient evidence · dispatch disabled')
   expect(fresh).to_contain_text('Not issued')
   assert '2026-11-19' not in fresh.locator('time').first.get_attribute('datetime')
   assert len(scans)==1 and external==[] and errors==[],(scans,external,errors)
   assert page.locator('.site-header').bounding_box()['height']<=84
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   if width>=1440:
    cells=fresh.locator('.fresh-metric');assert cells.nth(1).bounding_box()['x']>cells.first.bounding_box()['x']
   page.evaluate("document.querySelector('.preview-notice').textContent='SYNTHETIC SCAN ACCEPTANCE — NOT GENUINE HOSTED EVIDENCE';scrollTo(0,0)")
   Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/v4-fresh-scan-{width}.png',full_page=True)
   # A late response for the previous input must not populate the new token.
   held=[]
   page.route('**/api/radar/token-scan',lambda r:held.append(r))
   page.get_by_role('button',name='Scan Token',exact=True).click()
   expect(page.locator('#freshScanStatus')).to_contain_text('Scanning through the research engine')
   page.locator('#address').fill('C'*43)
   assert len(held)==1
   held[0].fulfill(json={'status':'OBSERVED'})
   expect(page.locator('#freshScanStatus')).to_contain_text('address or network changed')
   expect(fresh.locator('.fresh-metric')).to_have_count(0)
   results.append({'width':width,'height':height,'saved_history_preserved':'PASS','scan_to_dashboard_to_negative_alert_preview':'PASS','external_notifications':False,'external_requests':0})
   context.close()
  browser.close()
 report={'scope':'SYNTHETIC_ENGINE_GATEWAY_UI_ONLY','results':results,'genuine_hosted_scan':'NOT_RUN'}
 Path('browser-evidence/v4-fresh-scan-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
finally:server.terminate();server.wait(timeout=5)
