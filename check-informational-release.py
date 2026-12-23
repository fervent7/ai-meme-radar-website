"""Browser acceptance of built informational bytes, not a hosted research service."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import json
import os
from playwright.sync_api import sync_playwright, expect

root=Path('release-candidate').resolve()
from xml.etree import ElementTree
sitemap=ElementTree.parse(root/'sitemap.xml')
locations=[node.text for node in sitemap.findall('{http://www.sitemaps.org/schemas/sitemap/0.9}url/{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
expected={'https://aimemeradar.com/'+('' if p.name=='index.html' else p.name) for p in root.glob('*.html')}
assert set(locations)==expected and len(locations)==len(expected)
handler=partial(SimpleHTTPRequestHandler,directory=str(root))
server=ThreadingHTTPServer(('127.0.0.1',0),handler)
thread=Thread(target=server.serve_forever,daemon=True);thread.start()
origin='http://127.0.0.1:'+str(server.server_port)
shots=Path('browser-evidence');shots.mkdir(exist_ok=True)
rows=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.getenv('RADAR_CHROMIUM_BINARY'))
  try:
   for width in (360,390,768,1024,1440):
    device = p.devices['Pixel 7'] if width < 500 else {}
    ctx=browser.new_context(**{**device, 'viewport': {'width':width,'height':900}})
    external=[];errors=[];failures=[]
    def intercept(route):
     if urlsplit(route.request.url).netloc != urlsplit(origin).netloc:
      external.append(route.request.url);route.abort()
     else:route.continue_()
    ctx.route('**/*',intercept)
    page=ctx.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response', lambda response: failures.append(response.url) if response.status >= 400 else None)
    sizes={}
    for name in ('methods.html','index.html','research.html','intelligence.html','liquidity.html','roadmap.html','community.html','products.html','investors.html','developers.html','automation.html','future.html'):
     response=page.goto(origin+'/'+name,wait_until='networkidle');assert response.status==200
     sizes[name]=page.evaluate('performance.getEntriesByType("resource").concat(performance.getEntriesByType("navigation")).reduce((n,r)=>n+r.encodedBodySize,0)')
     assert 0 < sizes[name] < 512*1024, (name,sizes[name])
     if name=='methods.html':
      assert page.locator('article h2[id]').count()==6
      page.keyboard.press('Tab')
      expect(page.locator('.skip-link')).to_be_focused()
      page.keyboard.press('Enter')
      expect(page.locator('main')).to_be_focused()
     assert page.locator('main h1').count()==1
     assert page.locator('#nav [data-nav-section]').count()==6
     assert page.evaluate('document.documentElement.scrollWidth') <= width, (name, width)
     footer = page.locator('.site-footer')
     assert footer.locator('nav').count() == 4
     columns = footer.locator('.site-footer-groups').evaluate(
      '(el) => getComputedStyle(el).gridTemplateColumns.split(" ").length'
     )
     assert columns == (2 if width <= 760 else 4), (name, width, columns)
     footer_links = footer.get_by_role('link')
     for link in footer_links.all():
      assert link.bounding_box()['height'] >= 44, (name, width, link.get_attribute('href'))
     assert footer.locator('.site-footer-copyright').bounding_box()['y'] > footer.locator('nav').last.bounding_box()['y']
     if name=='index.html':
      expect(page.get_by_role('heading', name='Multichain blockchain intelligence')).to_be_visible()
      expect(page.get_by_role('img', name='Wallet relationship evidence graph')).to_be_visible()
      expect(page.locator('#console-caption')).to_contain_text('Example relationships')
      manifest = page.request.get(origin + '/release-manifest.json').json()
      revision = manifest['source_revision'] or 'unversioned'
      expect(page.locator('meta[name=radar-source-revision]')).to_have_attribute('content', revision)
      expect(page.locator('#preview-revision')).to_have_text('Build '+revision[:8] if revision != 'unversioned' else 'Build unversioned')
      canvas = page.locator('#platform-network')
      expect(canvas).to_be_visible()
      assert canvas.evaluate('''(el) => {
        const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;
        return pixels.some((channel, index) => index % 4 === 3 && channel > 0);
      }''')
      architecture = page.get_by_role('link', name='Explore the architecture')
      expect(architecture).to_have_attribute('href', 'roadmap.html#architecture')
      assert page.locator('.capability-grid a').count() == 6
      copy = page.locator('.platform-copy').bounding_box()
      console = page.locator('.forensic-console').bounding_box()
      if width >= 900:
       assert console['x'] >= copy['x'] + copy['width']
      else:
       assert console['y'] >= copy['y'] + copy['height']
      page.emulate_media(reduced_motion='reduce')
      page.locator('.launch-hero').screenshot(path=str(shots/f'redesign-hero-{width}.png'), animations='disabled')
      page.locator('.capability-section').screenshot(path=str(shots/f'redesign-demonstrations-{width}.png'), animations='disabled')
      footer.screenshot(path=str(shots/f'redesign-footer-{width}.png'), animations='disabled')
      expect(page.locator('#release-service-status')).to_have_text('Research preview')
      assert page.locator('#refresh').count()==0
      assert page.locator('script[src="app.js"]').count()==0
      page.screenshot(path=str(shots/f'informational-home-{width}.png'),full_page=True,animations='disabled')
      page.get_by_role('link', name='Compare holder observations').first.click()
      expect(page.get_by_role('heading', name='Compare holder observations')).to_be_visible()
     if name=='research.html':
      for field, value in {
       'comparison-scope': 'Solana / manual test',
       'comparison-source': 'Browser test input',
       'earlier-time': '2026-12-10T20:21:00Z',
       'later-time': '2026-12-10T20:27:00Z',
       'earlier-count': '2',
       'later-count': '2',
      }.items():
       page.locator('#'+field).fill(value)
      button=page.get_by_role('button',name='Calculate change')
      button.click()
      expect(page.locator('#comparison-record')).to_be_hidden()
      page.get_by_role('checkbox').check()
      button.click()
      expect(page.locator('#comparison-result')).to_contain_text('0 net owners. 0% change.')
      expect(page.locator('#chart-earlier-bar')).to_have_attribute('width', '300')
      expect(page.locator('#chart-later-bar')).to_have_attribute('width', '300')
      page.locator('#later-count').fill('3')
      expect(page.locator('#comparison-record')).to_be_hidden()
      expect(page.locator('#comparison-chart')).to_be_hidden()
      button.click()
      expect(page.locator('#chart-earlier-bar')).to_have_attribute('width', '200')
      expect(page.locator('#chart-later-count')).to_have_text('3')
      page.locator('#comparison-chart').screenshot(path=str(shots/f'redesign-chart-{width}.png'), animations='disabled')
      record=json.loads(page.locator('#comparison-record').inner_text())
      assert record['change_percent']==50 and record['evidence_status']=='USER_SUPPLIED_UNVERIFIED'
      page.screenshot(path=str(shots/f'informational-research-{width}.png'),full_page=True,animations='disabled')
      page.locator('#earlier-count').fill('0')
      button.click()
      assert json.loads(page.locator('#comparison-record').inner_text())['change_percent'] is None
      page.locator('#earlier-time').fill('2026-12-10T20:27:00Z')
      button.click()
      expect(page.locator('#comparison-result')).to_contain_text('chronological order')
      expect(page.locator('#comparison-record')).to_be_hidden()
      page.get_by_role('link',name='Read the comparison record documentation').click()
      expect(page.get_by_role('heading',name='Developer documentation')).to_be_visible()
      page.get_by_role('link',name='Give developer feedback').click()
      expect(page.get_by_role('link',name='Ask in Telegram')).to_have_attribute('href','https://t.me/AIMemeRadarCommunity')
      expect(page.get_by_role('link',name='Follow updates on X')).to_have_attribute('href','https://x.com/aimemeradar')
     if name=='investors.html':
      booking=page.get_by_role('link',name='Check meeting availability on Calendly')
      expect(booking).to_be_visible()
      expect(booking).to_have_attribute('href','https://calendly.com/aimemeradar/investor-meeting')
      expect(booking).to_have_attribute('rel','noopener noreferrer')
     if name=='roadmap.html':
      topology = page.locator('#architecture')
      expect(topology.get_by_role('heading')).to_have_text('How research evidence reaches the terminal')
      summary = topology.get_by_text('Rules and delivery', exact=True)
      summary.focus()
      summary.press('Enter')
      expect(topology.get_by_role('link', name='Open Automation Studio')).to_be_visible()
      topology.screenshot(path=str(shots/f'redesign-architecture-{width}.png'), animations='disabled')
     if name=='products.html':
      expect(page.get_by_text('Checkout and paid access are unavailable.',exact=False)).to_be_visible()
      assert page.locator('#account-review button').count()==0
     if name=='automation.html':
      assert page.locator('#ruleForm').count()==0
     if name=='intelligence.html':
      page.locator('#passport-scenario').select_option('revoked')
      expect(page.locator('#passport-status')).to_have_text('Revoked reference (example)')
    assert not external,external
    assert not errors,errors
    assert not failures,failures
    rows.append({'width':width,'routes':12,'encoded_resource_bytes':sizes,'holder_comparison':'PASS','visuals_and_footer':'PASS','touch_emulated':width<500,'external_requests':0,'no_horizontal_overflow':True})
    ctx.close()
  finally:browser.close()
finally:
 server.shutdown();thread.join(timeout=5);server.server_close()
report={'profile':'INFORMATIONAL_CANDIDATE_NOT_RESEARCH_PRODUCT_LAUNCH','tested_data':'VISITOR_INPUT_FIXTURES_AND_LABELLED_SYNTHETIC_PASSPORT','public_deployment_verified':False,'full_research_launch_gate':'NOT_PASSED','results':rows}
(shots/'informational-browser-report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
