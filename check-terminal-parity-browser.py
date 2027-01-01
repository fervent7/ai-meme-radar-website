"""Actual review gateway/browser flow, synthetic backend evidence; never hosted acceptance."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ASSET='0x'+'a'*40
POOL='0x'+'b'*40
OTHER='0x'+'c'*40
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');
const [asset,pool,other]=process.argv.slice(1);
const observations=[0,1,4].map((n,i)=>({chain:'bsc',contract_address:asset,pool_address:pool,source:'DexScreener token-pairs API',observed_at_utc:'2026-11-29T12:0'+n+':00Z',holder_status:'UNAVAILABLE',liquidity_usd:[100,null,0][i],volume_5m_usd:[300,0,null][i]}));
const data={chain:'bsc',contract_address:asset,pools:[{pool_address:pool,observations},{pool_address:other,observations:observations.map(r=>({...r,pool_address:other,liquidity_usd:999}))}]};
const server=testServer({password:'parity-fixture',radarKey:'backend-fixture',request:async(url,options)=>{
 if(new URL(url).pathname==='/api/research/rules/evaluate'){
  const rule=JSON.parse(options.body),now=new Date().toISOString();
  return Response.json({schema_version:1,rule_id:rule.rule_id,identity:rule.target,scope:'RESEARCH_ONLY',input_basis:'SAVED_HISTORY',notification_enabled:false,transaction_authorized:false,security_clearance:false,evaluated_at_utc:now,conditions:rule.conditions.map(c=>({...c,value:null,decision:'INSUFFICIENT_EVIDENCE',reason:'METRIC_MISSING',source:null,observed_at_utc:null})),decision:'INSUFFICIENT_EVIDENCE',reason:'EVIDENCE_INCOMPLETE'});
 }
 if(new URL(url).searchParams.get('chain')==='solana'){
  const mint='22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh',spool='DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC';
  const rows=[0,1,3,5].map((n,i)=>({chain:'solana',contract_address:mint,pool_address:spool,source:'DexScreener token-pairs API',observed_at_utc:'2026-11-29T12:0'+n+':00Z',address_identity_version:2,holder_status:'VERIFIED',holder_source:'Helius getTokenAccounts',holder_count:[75,75,0,60][i],holder_observed_at_utc:'2026-11-29T12:0'+[0,0,3,5][i]+':00Z',liquidity_usd:100,volume_5m_usd:0}));
  return Response.json({chain:'solana',contract_address:mint,pools:[{pool_address:spool,observations:rows}]});
 }
 return Response.json(data);
}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
''',ASSET,POOL,OTHER],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  denied=browser.new_context();assert denied.request.get(origin+'/research.html').status==401;denied.close()
  for width in (1280,1440,1920,768,1024,360,390):
   context=browser.new_context(viewport={'width':width,'height':1000},http_credentials={'username':'reviewer','password':'parity-fixture'})
   external=[];requests=[]
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route);page=context.new_page();page.on('request',lambda r:requests.append(r.url) if '/api/' in r.url else None)
   page.goto(origin+'/research.html?source=saved&chain=bsc&address='+ASSET+'&pool='+POOL)
   expect(page.locator('.selected-pool-indicator')).to_contain_text(POOL)
   host=page.get_by_role('region',name='Saved evidence workbench',exact=True)
   expect(host).to_be_visible();expect(host).to_contain_text(POOL)
   assert host.evaluate('e=>e.parentElement.firstElementChild===e')
   host.locator('.workbench-scope summary').click();expect(host.locator('.workbench-scope')).to_contain_text(POOL)
   host.locator('.workbench-scope summary').click()
   table=host.locator('table');expect(table.locator('tbody tr')).to_have_count(3)
   expect(host.locator('circle')).to_have_count(2)
   expect(host.locator('figcaption')).to_contain_text('2 reported points of 3')
   before=len(requests)
   sort=table.get_by_role('button',name='Liquidity (USD)',exact=True);sort.focus();page.keyboard.press('Enter')
   expect(sort.locator('..')).to_have_attribute('aria-sort','descending')
   assert table.locator('tbody tr td:nth-child(2)').all_text_contents()==['100','0','Unavailable']
   page.keyboard.press('Enter');expect(sort.locator('..')).to_have_attribute('aria-sort','ascending')
   assert table.locator('tbody tr td:nth-child(2)').all_text_contents()==['0','100','Unavailable']
   point=table.get_by_role('button',name='2026-11-29T12:00:00Z',exact=True);point.focus();page.keyboard.press('Enter')
   expect(host.locator('.evidence-point-detail')).to_contain_text('2026-11-29T12:00:00Z')
   expect(point).to_be_focused();expect(point).to_have_attribute('aria-pressed','true')
   host.get_by_label('Saved chart metric',exact=True).select_option('volume_5m_usd')
   expect(host.locator('svg')).to_have_attribute('aria-label','Reported five-minute volume saved points; inspect exact values in the table')
   host.get_by_label('Only rows with the selected market metric',exact=True).check();expect(table.locator('tbody tr')).to_have_count(2)
   host.get_by_label('Only rows with the selected market metric',exact=True).uncheck();expect(table.locator('tbody tr')).to_have_count(3)
   assert len(requests)==before,'Sorting/inspection/chart filtering requested evidence again'
   page.get_by_role('tab',name='Liquidity',exact=True).click()
   comparison=page.get_by_role('region',name='Saved liquidity comparison',exact=True)
   expect(comparison).to_be_visible();expect(comparison).to_contain_text('Net reported change -100 USD · -100%')
   expect(comparison).to_contain_text('240 seconds');expect(comparison).to_contain_text('not measured deposits')
   comparison.get_by_label('Comparison liquidity observation',exact=True).select_option(label='2026-11-29T12:01:00Z · Unavailable USD')
   expect(comparison.locator('.liquidity-comparison-result')).to_contain_text('UNAVAILABLE')
   comparison.get_by_label('Comparison liquidity observation',exact=True).select_option(label='2026-11-29T12:04:00Z · 0 USD')
   comparison.get_by_label('Baseline liquidity observation',exact=True).select_option(label='2026-11-29T12:04:00Z · 0 USD')
   expect(comparison.locator('.liquidity-comparison-result')).to_contain_text('distinct original times')
   comparison.get_by_label('Baseline liquidity observation',exact=True).select_option(label='2026-11-29T12:00:00Z · 100 USD')
   expect(comparison.locator('.liquidity-comparison-result')).to_contain_text('Net reported change -100 USD')
   comparison.get_by_label('Baseline liquidity observation',exact=True).focus();expect(comparison.get_by_label('Baseline liquidity observation',exact=True)).to_be_focused()
   if width<=600:
    # Keyboard focus can scroll between two browser round trips. Capture both
    # viewport-relative rectangles in the same animation frame.
    controls=[comparison.get_by_label(label+' liquidity observation',exact=True).element_handle()
              for label in ('Baseline','Comparison')]
    baseline,endpoint=page.evaluate('els=>els.map(el=>el.getBoundingClientRect().toJSON())',controls)
    assert baseline['y']+baseline['height']<=endpoint['y'],'Mobile time selectors must stack'
    assert baseline['width']>=comparison.bounding_box()['width']*.75,'Mobile time selector must use available width'
   assert len(requests)==before,requests[before:]
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   page.locator('.terminal-intro').evaluate("e=>e.insertAdjacentHTML('beforeend','<p>SYNTHETIC LIQUIDITY REVIEW — NOT HOSTED RESEARCH ACCEPTANCE</p>')")
   Path('browser-evidence').mkdir(exist_ok=True)
   page.evaluate('scrollTo(0,0)')
   page.screenshot(path=f'browser-evidence/liquidity-comparison-{width}.png',full_page=True)
   page.get_by_role('tab',name='Risk',exact=True).click()
   risk=page.get_by_role('region',name='Saved risk findings',exact=True)
   expect(risk).to_be_visible();expect(risk).to_contain_text(POOL)
   detail=risk.get_by_role('region',name='Risk finding detail',exact=True)
   expect(detail).to_contain_text('DexScreener token-pairs API')
   risk.get_by_label('Risk finding filter',exact=True).select_option('UNAVAILABLE')
   button=risk.get_by_role('button',name='Contract security and sellability · UNAVAILABLE',exact=True)
   button.focus();page.keyboard.press('Enter');expect(detail).to_contain_text('Source and original check time: unavailable.')
   assert len(requests)==before,'Risk inspection requested evidence again'
   Path('browser-evidence').mkdir(exist_ok=True)
   page.locator('.terminal-intro').evaluate("e=>e.insertAdjacentHTML('beforeend','<p>SYNTHETIC REVIEW EVIDENCE — NOT HOSTED RESEARCH ACCEPTANCE</p>')")
   page.screenshot(path=f'browser-evidence/risk-findings-{width}.png',full_page=True)
   page.get_by_role('tab',name='Overview',exact=True).click()
   page.get_by_role('tab',name='Overview',exact=True).focus();page.keyboard.press('ArrowRight');expect(page.get_by_role('tab',name='Wallet DNA',exact=True)).to_be_focused()
   expect(host).to_be_hidden();page.keyboard.press('Home');expect(host).to_be_visible()
   if width>=1280:
    search=page.locator('.terminal-search').bounding_box();tabs=page.locator('.research-view-workspace').bounding_box()
    assert search['x']+search['width']<=tabs['x'] and tabs['width']>search['width']
    if width>=1440:
     figure=host.locator('figure').bounding_box();gridtable=host.locator('.evidence-table-scroll').bounding_box()
     assert figure['x']+figure['width']<=gridtable['x']
    assert page.locator('.site-nav').evaluate("e=>getComputedStyle(e).position")=='sticky'
    page.evaluate('scrollTo(0,600)');assert abs(page.locator('.site-nav').bounding_box()['y'])<2
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   scroll=host.get_by_role('region',name='Scrollable saved evidence table',exact=True);scroll.focus();expect(scroll).to_be_focused()
   # Capture the actual review UI with an explicit synthetic-data banner.
   page.evaluate('scrollTo(0,0)')
   page.evaluate("document.querySelector('.terminal-intro').insertAdjacentHTML('beforeend','<p style=\"padding:12px;color:#ffd98b\">SYNTHETIC REVIEW EVIDENCE — NOT HOSTED RESEARCH ACCEPTANCE</p>')")
   Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/terminal-parity-{width}.png',full_page=True)
   # Select another exact pool, then hand that identity into the real Studio page.
   page.goto(origin+'/research.html?source=saved&chain=bsc&address='+ASSET+'&pool='+OTHER)
   expect(host).to_contain_text(OTHER);expect(host).not_to_contain_text(POOL)
   page.get_by_role('tab',name='Liquidity',exact=True).click()
   expect(page.locator('.liquidity-comparison-result')).to_contain_text('Net reported change 0 USD · 0%')
   audit=page.locator('#savedHistoryResults details.saved-evidence-identity');audit.locator('summary').click()
   audit.get_by_role('link',name='Preview conditions for this exact saved target',exact=True).click()
   expect(page.locator('#ruleToken')).to_have_value(ASSET);expect(page.locator('#rulePool')).to_have_value(OTHER);expect(page.locator('#ruleChain')).to_have_value('bsc')
   page.get_by_role('button',name='Evaluate saved evidence',exact=True).click();expect(page.locator('#ruleStatus')).to_contain_text('INSUFFICIENT_EVIDENCE')
   expect(page.get_by_role('button',name='Enable alert · unavailable',exact=True)).to_be_disabled()
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth');assert external==[],external
   results.append({'width':width,'keyboard_sort_and_inspect':'PASS','missing_vs_zero':'PASS','no_extra_evidence_requests':'PASS','exact_research_to_studio':'PASS','desktop_columns':width>=1280})
   context.close()
  for width in (1280,1440,1920,768,1024,360,390):
   context=browser.new_context(viewport={'width':width,'height':1000},http_credentials={'username':'reviewer','password':'parity-fixture'})
   requests=[];external=[]
   def route_holder(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route_holder);page=context.new_page();page.on('request',lambda r:requests.append(r.url) if '/api/' in r.url else None)
   mint='22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh';spool='DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC'
   page.goto(origin+'/research.html?source=saved&chain=solana&address='+mint+'&pool='+spool+'#view-holders')
   holder=page.get_by_role('region',name='Saved holder history workspace',exact=True);expect(holder).to_be_visible()
   expect(holder.locator('tbody tr')).to_have_count(3);expect(holder.locator('circle')).to_have_count(3)
   assert holder.locator('svg text').first.evaluate("e=>parseFloat(getComputedStyle(e).fontSize)*e.ownerSVGElement.getBoundingClientRect().width/560>=11"),'Holder chart axis labels must remain readable after SVG scaling'
   expect(holder).to_contain_text('DECLINING · -15 owner addresses · -20%');expect(holder).to_contain_text('concentration unavailable')
   holder.locator('summary').click();expect(holder).to_contain_text(mint);expect(holder).to_contain_text(spool)
   before=len(requests)
   sort=holder.get_by_role('button',name='Owner addresses',exact=True);sort.focus();page.keyboard.press('Enter')
   expect(sort.locator('..')).to_have_attribute('aria-sort','ascending')
   assert holder.locator('tbody tr td:nth-child(2)').all_text_contents()==['0','60','75']
   point=holder.get_by_role('button',name='2026-11-29T12:03:00Z',exact=True);point.focus();page.keyboard.press('Enter')
   expect(holder.locator('.holder-point-detail')).to_contain_text('0 owner addresses');expect(point).to_be_focused()
   holder.get_by_label('Holder observation window',exact=True).select_option('endpoints')
   expect(holder.locator('tbody tr')).to_have_count(2);expect(holder.locator('circle')).to_have_count(2)
   holder.get_by_label('Holder observation window',exact=True).select_option('all');expect(holder.locator('tbody tr')).to_have_count(3)
   assert len(requests)==before,'Holder controls requested new evidence'
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth');assert external==[]
   page.locator('.terminal-intro').evaluate("e=>e.insertAdjacentHTML('beforeend','<p>SYNTHETIC HOLDER REVIEW — NOT HOSTED RESEARCH ACCEPTANCE</p>')")
   page.screenshot(path=f'browser-evidence/holder-history-{width}.png',full_page=True)
   page.get_by_role('tab',name='Risk',exact=True).click();expect(holder).to_be_hidden()
   results.append({'holder_width':width,'deduplicated_three_lookups':'PASS','zero_count_keyboard_inspection':'PASS','window_sort_no_extra_requests':'PASS'})
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_REVIEW_GATEWAY_UI_ONLY','genuine_hosted_acceptance':'NOT_RUN','results':results}))
finally:server.terminate();server.wait(timeout=5)
