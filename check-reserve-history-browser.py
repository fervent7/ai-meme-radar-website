"""Synthetic actual-producer -> gateway -> reserve UI contract; no real chain acceptance."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
fixture=json.loads(Path('test-fixtures/reserve-gateway-v1.json').read_text());mint=fixture['token_address'];pool=fixture['pool_address']
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');const data=require('./test-fixtures/reserve-gateway-v1.json');
const other='So11111111111111111111111111111111111111112';
data.swap_attribution_coverage={scope:'RETURNED_EXACT_POOL_SWAPS_NOT_COMPLETE_MARKET',source_assurance:'SAVED_PRODUCER_ASSERTIONS',complete_history:false,buyer_growth_verified:false,organic_verified:false,transaction_authorized:false,record_limit:24};
data.swaps=[{kind:'pool_swaps',chain:'solana',token_address:data.token_address,pool_address:data.pool_address,reference:'1'.repeat(64),verification:'VERIFIED',observed_at_utc:'2026-12-01T10:00:00Z',source:'https://rpc.invalid',payload:{slot:100,block_time_utc:'2026-12-01T09:59:00Z',direction:'SELL',initiating_signer:'B'.repeat(43),outer_index:0,inner_index:null,input_mint:data.token_address,output_mint:other,input_amount_raw:'9007199254740993',output_amount_raw:'5',vault_balance_history:[{address:'D'.repeat(43),mint:data.token_address,before_raw:'1',after_raw:'9007199254740994'},{address:'E'.repeat(43),mint:other,before_raw:'10',after_raw:'5'}]}}];
const record={chain:'solana',contract_address:data.token_address,pool_address:data.pool_address,address_identity_version:2,source:'DexScreener token-pairs API',observed_at_utc:'2026-12-01T10:00:00Z',holder_status:'UNAVAILABLE',liquidity_usd:0,volume_5m_usd:0};
const server=testServer({password:'reserve-fixture',radarKey:'backend-fixture',request:async url=>Response.json(new URL(url).pathname.includes('onchain-history')?data:{chain:'solana',contract_address:data.token_address,pools:[{pool_address:data.pool_address,observations:[record]}]})});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
'''],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip();results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (1280,1440,1920,768,1024,360,390):
   context=browser.new_context(viewport={'width':width,'height':1000},has_touch=width<=390,
                               http_credentials={'username':'reviewer','password':'reserve-fixture'});requests=[];external=[]
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route);page=context.new_page();page.on('request',lambda r:requests.append(r.url))
   page.goto(origin+'/research.html?source=saved&chain=solana&address='+mint+'&pool='+pool+'#view-liquidity')
   page.get_by_role('button',name='Load finalized on-chain evidence',exact=True).click()
   region=page.get_by_role('region',name='Saved pool reserve workspace',exact=True);expect(region).to_be_visible()
   flow=page.get_by_role('region',name='Saved exact-pool swap signers',exact=True);expect(flow).to_contain_text('Net observed swap vault movement');expect(flow).to_contain_text('+9007199254740993');expect(flow).to_contain_text('Incomplete saved sample')
   flow.get_by_text('Inspect saved SELL swap',exact=True).click();expect(flow).to_contain_text('Pool inflow raw units');expect(flow).to_contain_text('Outflow vault')
   flowTable=flow.get_by_role('region',name='Scrollable saved swap vault movements',exact=True);expect(flowTable.get_by_role('row')).to_have_count(3)
   flow.get_by_label('Saved swap direction',exact=True).select_option('BUY');expect(flow).to_contain_text('Showing 0 of 1 saved swaps');expect(flow).to_contain_text('missing is not zero');expect(flowTable).to_be_hidden()
   flow.get_by_label('Saved swap direction',exact=True).select_option('SELL');expect(flowTable.get_by_role('row').nth(1).locator('td')).to_have_text([mint,'9007199254740993','0','+9007199254740993']);expect(flow).to_contain_text('Showing 1 of 1 saved swaps');flowTable.focus();expect(flowTable).to_be_focused()
   expect(region.locator('tbody tr')).to_have_count(2);expect(region.locator('meter')).to_have_count(3)
   expect(region).to_contain_text('SYNTHETIC CONTRACT EXAMPLE');expect(region).to_contain_text('not classified withdrawals')
   region.get_by_label('Reserve comparison',exact=True).select_option('1')
   expect(region.locator('tbody')).to_contain_text('9007199254740993');expect(region.locator('tbody')).to_contain_text('0.000001');expect(region.locator('tbody')).to_contain_text('+<0.01%')
   assert region.locator('h6').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)>=16')
   scroll=region.get_by_role('region',name='Scrollable reserve comparison',exact=True);scroll.focus();expect(scroll).to_be_focused()
   overflowing=scroll.evaluate('e=>e.scrollWidth>e.clientWidth')
   if width<=390:assert overflowing
   if overflowing:
    page.keyboard.press('ArrowRight');page.wait_for_timeout(100);assert scroll.evaluate('e=>e.scrollLeft>0');scroll.evaluate('e=>e.scrollLeft=0')
   assert region.locator('tbody td').nth(1).evaluate('e=>getComputedStyle(e).whiteSpace')=='nowrap'
   before=len(requests);button=region.get_by_role('button',name='Inspect reserve slot 100',exact=True)
   if width<=390:button.tap()
   else:
    button.focus();page.keyboard.press('Enter');expect(button).to_be_focused()
   expect(region.locator('.reserve-record-detail')).to_contain_text('9007199254740993 raw');expect(region.locator('.reserve-record-detail')).to_contain_text('Vault '+'D'*43)
   expect(region.locator('.reserve-record-detail')).to_contain_text('Gross vault balance 9007199254741000 raw · Excluded from reserve 7 raw')
   region.get_by_label('Reserve baseline',exact=True).select_option('2');expect(region.locator('tbody tr')).to_have_count(0);expect(region).to_contain_text('Comparison requires increasing slots')
   region.get_by_label('Reserve baseline',exact=True).select_option('0');region.get_by_label('Reserve chart mint',exact=True).select_option('So11111111111111111111111111111111111111112')
   expect(region.locator('.reserve-record-detail')).to_contain_text('1500000000 raw')
   assert len(requests)==before and external==[];assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   if width in (1440,390):
    page.evaluate('scrollTo(0,0)');Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/reserve-history-{width}.png',full_page=True)
    region.screenshot(path=f'browser-evidence/reserve-workspace-{width}.png',animations='disabled')
   page.get_by_role('tab',name='Risk',exact=True).click();expect(region).to_be_hidden()
   results.append({'width':width,'exact_reserve_comparison':'PASS','keyboard_no_extra_requests':'PASS','scope_and_no_overflow':'PASS'})
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_RESERVE_PRODUCER_GATEWAY_UI_ONLY','genuine_hosted_acceptance':'NOT_RUN','results':results}))
finally:server.terminate();server.wait(timeout=5)
