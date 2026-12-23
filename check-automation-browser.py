"""Synthetic UI flow only; no provider, persistence, alert or trade."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ASSET='0x'+'a'*40
POOL='0x'+'b'*40
server=subprocess.Popen(['node','-e',r'''
const {testServer}=require('./website-test-server.cjs');
const server=testServer({password:'studio-fixture',radarKey:'backend-fixture',request:async(url,options)=>{
 if(url!=='https://ai-meme-radar-verify-test.onrender.com/api/research/rules/evaluate')throw Error('Unexpected upstream');
 const rule=JSON.parse(options.body),now=new Date().toISOString();
 const conditions=rule.conditions.map(c=>{const available=c.metric==='liquidity_usd',matched=available&&({gte:(a,b)=>a>=b,gt:(a,b)=>a>b,lte:(a,b)=>a<=b,lt:(a,b)=>a<b})[c.op](0,c.threshold);
 return{...c,value:available?0:null,decision:available?(matched?'MATCHED':'NOT_MATCHED'):'INSUFFICIENT_EVIDENCE',reason:available?(matched?'THRESHOLD_MET':'THRESHOLD_NOT_MET'):'METRIC_MISSING',source:available?'DexScreener token-pairs API':null,observed_at_utc:available?now:null};});
 const decision=conditions.some(c=>c.decision==='INSUFFICIENT_EVIDENCE')?'INSUFFICIENT_EVIDENCE':conditions.some(c=>c.decision==='NOT_MATCHED')?'NOT_MATCHED':'MATCHED';
 return Response.json({schema_version:1,rule_id:rule.rule_id,identity:rule.target,scope:'RESEARCH_ONLY',input_basis:'SAVED_HISTORY',notification_enabled:false,transaction_authorized:false,security_clearance:false,evaluated_at_utc:now,conditions,decision,reason:decision==='MATCHED'?'ALL_CONDITIONS_MET':decision==='NOT_MATCHED'?'CONDITIONS_NOT_MET':'EVIDENCE_INCOMPLETE'});
}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
'''],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (360,390,1440):
   context=browser.new_context(viewport={'width':width,'height':900},http_credentials={'username':'reviewer','password':'studio-fixture'})
   external=[]
   def route(request):
    if request.request.url.startswith(origin+'/'):request.continue_()
    else:external.append(request.request.url);request.abort()
   context.route('**/*',route)
   page=context.new_page();page.goto(origin+'/automation.html?chain=bsc&address='+ASSET+'&pool='+POOL)
   expect(page.locator('#ruleToken')).to_have_value(ASSET);expect(page.locator('#rulePool')).to_have_value(POOL)
   expect(page.locator('#ruleChain')).to_have_value('bsc')
   submit=page.get_by_role('button',name='Evaluate saved evidence',exact=True)
   assert submit.bounding_box()['height']>=48
   submit.click();expect(page.locator('#ruleStatus')).to_contain_text('INSUFFICIENT_EVIDENCE')
   expect(page.locator('#ruleResult')).to_contain_text('METRIC_MISSING');expect(page.locator('#ruleResult')).to_contain_text('Value 0')
   page.locator('#ruleConditions fieldset').nth(1).get_by_role('button',name='Remove condition').click()
   page.get_by_label('Threshold',exact=True).fill('0');expect(page.locator('#ruleResult')).to_be_empty()
   submit.click();expect(page.locator('#ruleStatus')).to_contain_text('Research preview: MATCHED')
   expect(page.get_by_role('button',name='Enable alert · unavailable',exact=True)).to_be_disabled()
   expect(page.locator('#ruleResult')).to_contain_text('does not schedule an alert')
   page.locator('#ruleChain').select_option('base');expect(page.locator('#ruleResult')).to_be_empty()
   submit.click();expect(page.locator('#ruleResult')).to_contain_text('base · Token '+ASSET+' · Pool '+POOL)
   page.get_by_role('button',name='Add AND condition',exact=True).click()
   page.locator('#ruleConditions fieldset').nth(1).get_by_label('Evidence metric',exact=True).select_option('unique_buyers_5m')
   submit.click();expect(page.locator('#ruleStatus')).to_contain_text('INSUFFICIENT_EVIDENCE')
   calls=[]
   def busy(route):calls.append(route.request.url);route.fulfill(status=429,headers={'Retry-After':'30'},body='{}')
   page.route('**/api/radar/rules/evaluate',busy)
   submit.click();expect(page.locator('#ruleStatus')).to_contain_text('cooldown')
   submit.click();expect(page.locator('#ruleStatus')).to_contain_text('Preview cooldown');assert len(calls)==1
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   assert external==[],external
   page.evaluate("document.body.insertAdjacentHTML('afterbegin','<p>SYNTHETIC AUTOMATION UI TEST — NOT GENUINE RESEARCH OR ALERT ACCEPTANCE</p>')")
   Path('browser-evidence').mkdir(exist_ok=True)
   page.screenshot(path=f'browser-evidence/automation-studio-{width}.png',full_page=True)
   context.close()
  browser.close()
 print(json.dumps({'scope':'SYNTHETIC_RULE_PREVIEW_UI_ONLY','widths':[360,390,1440],'exact_context':'PASS','missing_vs_zero':'PASS','condition_editing':'PASS','cooldown_dedup':'PASS','alerts_enabled':False,'provider_calls':0,'genuine_hosted_acceptance':'NOT_RUN'}))
finally:server.terminate();server.wait(timeout=5)
