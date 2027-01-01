"""Future requirements UI only; no chain/provider or execution acceptance."""
import json,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
server=subprocess.Popen(['node','-e',"const {testServer}=require('./website-test-server.cjs');const server=testServer({password:'future-fixture',radarKey:'backend-fixture',request:async()=>{throw Error('UNEXPECTED_UPSTREAM')}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));"],stdout=subprocess.PIPE,text=True)
origin='http://127.0.0.1:'+server.stdout.readline().strip()
results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  for width in (1280,1440,1920,768,1024,360,390):
   context=browser.new_context(viewport={'width':width,'height':1000},http_credentials={'username':'reviewer','password':'future-fixture'})
   external=[];requests=[]
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   context.route('**/*',route);page=context.new_page();page.on('request',lambda r:requests.append(r.url))
   page.goto(origin+'/roadmap.html');page.get_by_role('link',name='Inspect independent chain and optional token requirements',exact=True).click()
   expect(page.locator('h1')).to_have_text('Multichain Trading & Token Utility')
   # Chromium can request the linked brand icon after the heading renders.
   page.wait_for_load_state("networkidle")
   before=len(requests)
   for chain in ('solana','ethereum','base','bsc'):
    page.get_by_label('Independent execution network',exact=True).select_option(chain)
    record=json.loads(page.get_by_label('Future scope JSON',exact=True).inner_text());assert record['chain']==chain and record['acceptance_verified'] is False
    assert len(record['criteria'])==8 and all(c['state']=='NOT_VERIFIED' for c in record['criteria'])
   button=page.get_by_role('button',name='Individual wallet isolation · Not verified',exact=True);button.focus();page.keyboard.press('Enter')
   expect(button).to_be_focused();expect(page.get_by_role('region',name='Future requirement detail',exact=True)).to_contain_text('No private bot credentials or wallets may be reused')
   page.get_by_label('Roadmap layer',exact=True).select_option('utility');expect(page.get_by_label('Independent execution network',exact=True)).to_be_disabled()
   page.get_by_role('button',name='Transparent service economics · Not verified',exact=True).click()
   expect(page.get_by_role('region',name='Future requirement detail',exact=True)).to_contain_text('No promised returns')
   record=json.loads(page.get_by_label('Future scope JSON',exact=True).inner_text());assert record['chain'] is None and record['token_issued'] is False and record['phase']==6
   page.get_by_label('Roadmap layer',exact=True).select_option('engine');expect(page.get_by_label('Independent execution network',exact=True)).to_be_enabled()
   assert len(requests)==before,'Inspector edits must not fetch evidence or persist preferences'
   assert external==[] and not any('/api/' in r for r in requests)
   assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
   if width>=1280:
    left=page.locator('.future-layout > section').nth(0).bounding_box();right=page.locator('.future-layout > section').nth(1).bounding_box();assert left['x']+left['width']<=right['x']
   if width in (1440,390):
    page.evaluate('scrollTo(0,0)');Path('browser-evidence').mkdir(exist_ok=True);page.screenshot(path=f'browser-evidence/future-requirements-{width}.png',full_page=True)
   results.append({'width':width,'four_independent_chains':'PASS','phase_switch_and_keyboard':'PASS','no_network_or_storage_actions':'PASS','no_overflow':'PASS'})
   context.close()
  browser.close()
 print(json.dumps({'scope':'PLANNED_REQUIREMENTS_UI_ONLY','execution_available':False,'token_issued':False,'results':results}))
finally:server.terminate();server.wait(timeout=5)
