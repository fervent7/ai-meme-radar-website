"""Browser acceptance of built informational bytes, not a hosted research service."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import json
from playwright.sync_api import sync_playwright, expect

root=Path('release-candidate').resolve()
handler=partial(SimpleHTTPRequestHandler,directory=str(root))
server=ThreadingHTTPServer(('127.0.0.1',0),handler)
thread=Thread(target=server.serve_forever,daemon=True);thread.start()
origin='http://127.0.0.1:'+str(server.server_port)
shots=Path('browser-evidence');shots.mkdir(exist_ok=True)
rows=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch()
  try:
   for width in (360,390,1440):
    ctx=browser.new_context(viewport={'width':width,'height':900})
    external=[];errors=[]
    def intercept(route):
     if urlsplit(route.request.url).netloc != urlsplit(origin).netloc:
      external.append(route.request.url);route.abort()
     else:route.continue_()
    ctx.route('**/*',intercept)
    page=ctx.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
    for name in ('index.html','research.html','intelligence.html','liquidity.html','roadmap.html','community.html','products.html','investors.html'):
     response=page.goto(origin+'/'+name,wait_until='networkidle');assert response.status==200
     assert page.locator('main h1').count()==1
     assert page.locator('#nav [data-nav-section]').count()==6
     assert page.evaluate('document.documentElement.scrollWidth')<=width
     if name=='index.html':
      expect(page.locator('#release-service-status')).to_have_text('Research service launch gate: not passed')
      assert page.locator('#refresh').count()==0
      assert page.locator('script[src="app.js"]').count()==0
      page.screenshot(path=str(shots/f'informational-home-{width}.png'),full_page=True,animations='disabled')
     if name=='intelligence.html':
      page.locator('#passport-scenario').select_option('revoked')
      expect(page.locator('#passport-status')).to_have_text('Revoked reference (example)')
    assert not external,external
    assert not errors,errors
    rows.append({'width':width,'routes':8,'external_requests':0,'no_horizontal_overflow':True})
    ctx.close()
  finally:browser.close()
finally:
 server.shutdown();thread.join(timeout=5);server.server_close()
report={'profile':'INFORMATIONAL_CANDIDATE_NOT_RESEARCH_PRODUCT_LAUNCH','tested_data':'STATIC_CONTENT_AND_LABELLED_SYNTHETIC_PREVIEW','public_deployment_verified':False,'full_research_launch_gate':'NOT_PASSED','results':rows}
(shots/'informational-browser-report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
