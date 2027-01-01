"""Read-only sandbox entitlement UI; injected local fixture, zero external requests."""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

server = subprocess.Popen(['node', '-e', r'''
const {testServer}=require('./website-test-server.cjs');
const {createSandboxBilling}=require('./stripe-sandbox.cjs');
const {FixtureStore}=require('./stripe-fixture-store.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-stripe-fixture-'));
const store=new FixtureStore(path.join(dir,'state.sqlite'));
const billing=createSandboxBilling({env:{RADAR_STRIPE_SANDBOX_ENABLED:'true',STRIPE_SECRET_KEY:['sk','test','fixtureOnly'].join('_'),STRIPE_WEBHOOK_SECRET:['whsec','fixtureOnly'].join('_'),STRIPE_TEST_PRICE_PRO:'price_fixturePro',STRIPE_TEST_PRICE_STUDIO:'price_fixtureStudio',STRIPE_TEST_RETURN_ORIGIN:'https://sandbox.example.test'},store,resolveUser:async()=>({id:'local-free-fixture'}),httpClient:require('stripe').createFetchHttpClient(async()=>{throw Error('UNEXPECTED_PROVIDER_CALL');})});
const server=testServer({password:'account-fixture',radarKey:'backend-fixture',billing,request:async()=>{throw Error('UNEXPECTED_RADAR_CALL');}});
server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
process.on('SIGTERM',()=>{store.close();fs.rmSync(dir,{recursive:true});process.exit(0);});
'''], stdout=subprocess.PIPE, text=True)
origin = 'http://127.0.0.1:' + server.stdout.readline().strip()
results = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (360, 390, 768, 1024, 1280, 1440, 1920):
            context = browser.new_context(viewport={'width': width, 'height': 1000}, http_credentials={'username':'reviewer','password':'account-fixture'})
            external = []
            def route(r):
                if r.request.url.startswith(origin + '/'): r.continue_()
                else: external.append(r.request.url); r.abort()
            context.route('**/*', route)
            page = context.new_page()
            page.goto(origin + '/products.html#account-review')
            section = page.locator('#account-review')
            button = section.get_by_role('button', name='Check sandbox account')
            expect(button).to_be_enabled()
            button.focus(); page.keyboard.press('Enter')
            expect(section.get_by_role('status')).to_contain_text('TEST entitlement: Free Research')
            expect(section.get_by_role('status')).to_contain_text('No Stripe customer required')
            expect(section.locator('ul li')).to_have_count(5)
            expect(section.locator('ul')).to_contain_text('Critical risk warnings')
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth') and not external
            if width in (390, 1440):
                Path('browser-evidence').mkdir(exist_ok=True)
                section.screenshot(path=f'browser-evidence/sandbox-account-{width}.png')
            page.route('**/api/billing/account', lambda r: r.fulfill(status=503, json={'status':'SANDBOX_UNAVAILABLE'}))
            button.click(); expect(section.get_by_role('status')).to_contain_text('No paid access has been established')
            expect(section.locator('ul li')).to_have_count(0)
            context.close(); results.append({'width':width,'free_no_customer':'PASS','failure_clears_features':'PASS','external_requests':0})
        browser.close()
    print(json.dumps({'scope':'SYNTHETIC_ISOLATED_ACCOUNT_ONLY','results':results,'hosted_acceptance':'NOT_RUN'}))
finally:
    server.terminate(); server.wait(timeout=5)
