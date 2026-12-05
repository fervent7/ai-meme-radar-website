"""Actual review portal, loopback gateway and explicitly synthetic upstream only."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');
const chain='bsc',address='0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82',pool='0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1';
testServer({password:'fixture-only',radarKey:'server-only-fixture',historyCacheMs:0,request:async()=>Response.json({chain,contract_address:address,pools:[{pool_address:pool,observations:[{chain,contract_address:address,pool_address:pool,source:'DexScreener token-pairs API',observed_at_utc:'2026-11-12T12:00:00Z',liquidity_usd:100,volume_5m_usd:0,holder_status:'UNAVAILABLE'}]}]})}).listen(10037,'127.0.0.1');
'''])
base='http://127.0.0.1:10037'
scope={'chain':'bsc','address':'0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82','pool':'0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1'}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in [1280,1440,1920,768,1024,360,390]:
   ctx=browser.new_context(viewport={'width':width,'height':900},http_credentials={'username':'reviewer','password':'fixture-only'})
   ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
   page=ctx.new_page();calls=[];page.on('request',lambda r:calls.append(r.url) if '/api/radar/history?' in r.url else None)
   page.goto(base+'/research.html');page.evaluate('''scope=>{const box=document.getElementById('savedHistoryResults');window.RadarSavedWorkbench.mount(box,[],{chain:scope.chain,token:scope.address,pool:scope.pool});}''',scope)
   page.get_by_role('link',name='Inspect this exact context in Developer Portal').click()
   expect(page.get_by_role('heading',name='Developer Portal',exact=True)).to_be_visible()
   assert page.locator('#developer-pool').input_value()==scope['pool'];assert len(calls)==0
   page.locator('#developer-run').focus();page.keyboard.press('Enter')
   expect(page.locator('#developer-status')).to_contain_text('Saved response loaded')
   result=json.loads(page.locator('#developer-response').inner_text());assert result['request_scope']==scope
   row=result['observations'][0];assert row['volume_5m_usd']==0 and row['holder_count'] is None
   assert row['observed_at_utc']=='2026-11-12T12:00:00Z';assert len(calls)==1
   a=page.locator('.developer-workspace > section').nth(0).bounding_box();b=page.locator('.developer-workspace > section').nth(1).bounding_box()
   if width>=1280:assert b['x']>a['x']+a['width'] and abs(b['y']-a['y'])<2
   else:assert b['y']>a['y']
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
   page.evaluate("document.body.prepend(Object.assign(document.createElement('p'),{textContent:'REVIEW BUILD · SYNTHETIC SAVED EVIDENCE · NOT LIVE'}))")
   out=Path('browser-evidence');out.mkdir(exist_ok=True);page.screenshot(path=str(out/f'developer-portal-{width}.png'),full_page=True)
   page.locator('#developer-pool').fill('bad');expect(page.locator('#developer-response')).to_have_text('No saved response loaded.');assert len(calls)==1
   page.locator('#developer-pool').fill(scope['pool'])
   page.route('**/api/radar/history?*',lambda route:route.fulfill(status=429,headers={'Retry-After':'60'},body='private upstream body must not display'))
   page.get_by_role('button',name='Read saved response').click();expect(page.locator('#developer-status')).to_contain_text('No automatic retry')
   count=len(calls);page.get_by_role('button',name='Read saved response').click();expect(page.locator('#developer-status')).to_contain_text('Cooldown active');assert len(calls)==count
   assert 'private upstream' not in page.locator('body').inner_text()
   page.evaluate("document.body.prepend(Object.assign(document.createElement('p'),{textContent:'REVIEW BUILD · SYNTHETIC SAVED EVIDENCE · NOT LIVE'}))")
   out=Path('browser-evidence');out.mkdir(exist_ok=True);page.screenshot(path=str(out/f'developer-held-{width}.png'),full_page=True)
   ctx.close()
  browser.close()
 print('DEVELOPER_PORTAL_BROWSER_PASS: seven widths; exact research handoff; keyboard request; zero/unknown; clearing; cooldown; no external traffic')
finally:server.terminate();server.wait(timeout=10)
