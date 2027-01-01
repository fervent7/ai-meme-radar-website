"""Synthetic actual-producer -> gateway -> holder UI contract; no real chain acceptance."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
fixture=json.loads(Path('test-fixtures/owner-balance-gateway-v1.json').read_text());mint=fixture['token_address'];pool=fixture['pool_address']
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');const data=require('./test-fixtures/owner-balance-gateway-v1.json');
const record={chain:'solana',contract_address:data.token_address,pool_address:data.pool_address,address_identity_version:2,source:'DexScreener token-pairs API',observed_at_utc:'2026-12-01T10:00:00Z',holder_status:'UNAVAILABLE',liquidity_usd:0,volume_5m_usd:0};
const server=testServer({password:'distribution-fixture',radarKey:'backend-fixture',request:async url=>Response.json(new URL(url).pathname.includes('onchain-history')?data:{chain:'solana',contract_address:data.token_address,pools:[{pool_address:data.pool_address,observations:[record]}]})});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
'''],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip();results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (1280,1440,1920,768,1024,360,390):
   context=browser.new_context(viewport={'width':width,'height':1000},http_credentials={'username':'reviewer','password':'distribution-fixture'});requests=[];external=[]
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route);page=context.new_page();page.on('request',lambda r:requests.append(r.url))
   page.goto(origin+'/research.html?source=saved&chain=solana&address='+mint+'&pool='+pool+'#view-holders')
   page.get_by_role('button',name='Load finalized on-chain evidence',exact=True).click()
   region=page.get_by_role('region',name='Saved owner balance distribution',exact=True);expect(region).to_be_visible();expect(region.locator('tbody tr')).to_have_count(20);expect(region.locator('meter')).to_have_count(11)
   expect(region.locator('meter').nth(1)).to_have_attribute('aria-valuetext','<0.01%')
   expect(region).to_contain_text('9007199254740993');expect(region).to_contain_text('<0.01%');expect(region).to_contain_text('not people or pool holders')
   assert region.locator('h6').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)>=16')
   scroll=region.get_by_role('region',name='Scrollable owner balances',exact=True);scroll.focus();expect(scroll).to_be_focused()
   before=len(requests);button=region.locator('tbody button').nth(1);button.focus();page.keyboard.press('Enter');expect(button).to_be_focused();expect(region.locator('.distribution-owner-detail')).to_contain_text('1 / 9007199254741017 raw units')
   region.get_by_role('button',name='Next owners',exact=True).click();expect(region.locator('tbody tr')).to_have_count(5)
   region.get_by_role('button',name='Previous owners',exact=True).click();expect(region.locator('tbody tr')).to_have_count(20)
   jump=region.get_by_label('Jump to owner',exact=True)
   jump.select_option('24')
   expect(region.locator('tbody button[aria-pressed=true]')).to_have_attribute('data-owner-index','24')
   expect(region.locator('tbody tr')).to_have_count(5)
   jump.select_option('1')
   expect(region.locator('tbody button[aria-pressed=true]')).to_have_attribute('data-owner-index','1')
   region.get_by_label('Owner distribution snapshot',exact=True).select_option('0');expect(region.locator('.distribution-owner-detail')).to_contain_text('9007199254740993 /')
   assert len(requests)==before and external==[];assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   page.locator('.terminal-intro').evaluate("e=>e.insertAdjacentHTML('beforeend','<p>SYNTHETIC OWNER BALANCE CONTRACT — NOT HOSTED CHAIN ACCEPTANCE</p>')")
   if width in (1440,390):
    page.evaluate('scrollTo(0,0)');Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/owner-distribution-{width}.png',full_page=True)
   page.get_by_role('tab',name='Risk',exact=True).click();expect(region).to_be_hidden()
   results.append({'width':width,'exact_raw_balance_inspection':'PASS','keyboard_no_extra_requests':'PASS','scope_and_no_overflow':'PASS'})
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_PYTHON_PRODUCER_GATEWAY_UI_ONLY','genuine_hosted_acceptance':'NOT_RUN','results':results}))
finally:server.terminate();server.wait(timeout=5)
