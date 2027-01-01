"""Exercise the V4 research workspaces with synthetic authenticated history."""
from secrets import token_urlsafe
import subprocess
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

MINT_ADDRESS = "22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh"
POOL = "DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC"
ROUTE = "/frontend-v4-review/pages/holders.html"
WALLET_ROUTE = "/frontend-v4-review/pages/wallet.html"
AUTOMATION_ROUTE = "/frontend-v4-review/pages/automation.html"
WALLET_MINT = "A" * 32
REVIEWER_PASSWORD = token_urlsafe(24)

server = subprocess.Popen(
    ["node", "-e", r"""
const {testServer}=require('./website-test-server.cjs');
const {randomBytes}=require('node:crypto');
const [address,pool,reviewerPassword]=process.argv.slice(1);
const chain='solana';
const times=['2026-11-12T18:10:46Z','2026-11-12T18:14:06Z','2026-11-12T18:37:48Z'];
const observations=times.map((time,i)=>({
  chain,contract_address:address,pool_address:pool,observed_at_utc:time,
  holder_count:i===2?80:75,holder_status:'VERIFIED',holder_source:'Helius getTokenAccounts',
  holder_observed_at_utc:i<2?times[0]:time,address_identity_version:2,
  source:'DexScreener token-pairs API',liquidity_usd:1000
}));
const data={chain,contract_address:address,pools:[{pool_address:pool,observations}]};
const server=testServer({
  password:reviewerPassword,radarKey:randomBytes(24).toString('hex'),
  request:(target, options)=>{
    const url = new URL(target);
    if (url.pathname === '/api/research/rules/evaluate') {
      if (options.method !== 'POST') throw Error('Expected the saved rules evaluator');
      const rule = JSON.parse(options.body);
      const evaluated = new Date();
      return Response.json({
        schema_version: 1, rule_id: rule.rule_id, scope: 'RESEARCH_ONLY', input_basis: 'SAVED_HISTORY',
        transaction_authorized: false, security_clearance: false, notification_enabled: false,
        identity: rule.target, evaluated_at_utc: evaluated.toISOString(),
        decision: 'INSUFFICIENT_EVIDENCE', reason: 'EVIDENCE_INCOMPLETE',
        conditions: rule.conditions.map(condition => condition.metric === 'liquidity_usd'
          ? {...condition, value: 15000, decision: 'MATCHED', reason: 'THRESHOLD_MET',
             source: 'DexScreener token-pairs API', observed_at_utc: new Date(+evaluated - 1000).toISOString()}
          : {...condition, value: null, decision: 'INSUFFICIENT_EVIDENCE', reason: 'METRIC_MISSING'})
      });
    }
    if(url.pathname==='/api/research/saved-targets') {
      return Response.json({status:'READY',scope:'SAVED_CANDIDATE_METADATA_ONLY',asset_address:address,
        targets:[{chain,asset_address:address,pool_address:pool,status:'SAVED',liquidity_usd:1000,
          liquidity_source:'HISTORICAL_DEXSCREENER_REPORTED',latest_observed_at_utc:times.at(-1)}],
        security_clearance:false,transaction_authorized:false});
    }
    if(['/api/research/holder-history','/api/research/onchain-history'].includes(url.pathname)) {
      if (url.searchParams.get('address') === address) {
        const sample = require('./test-fixtures/reserve-gateway-v1.json');
        const payload=JSON.parse(JSON.stringify(sample)
          .replaceAll(sample.token_address, address).replaceAll(sample.pool_address, pool));
        const holder=structuredClone(require('./test-fixtures/owner-balance-gateway-v1.json').holder_observations[0]);
        holder.token_address=address;
        holder.payload.mint_facts={source:'FINALIZED_SPL_MINT',slot:holder.payload.slot,mint:address,
          supply_raw:holder.payload.total_supply_raw,decimals:6,mintAuthority:null,freezeAuthority:pool};
        holder.payload.snapshot_comparison={baseline_slot:93,baseline_holders:26,net_growth:-1,blockhash:pool};
        payload.holder_observations=[holder];
        if(url.pathname==='/api/research/holder-history')return Response.json({chain,token_address:address,holder_observations:[holder]});
        return Response.json(payload);
      }
      return Response.json(require('./test-fixtures/wallet_relationships_gateway_v1.json'));
    }
    if(url.pathname!=='/api/research/risk-history') throw Error('Unexpected upstream route');
    return Response.json(data);
  }
});
server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
""", MINT_ADDRESS, POOL, REVIEWER_PASSWORD], stdout=subprocess.PIPE, text=True
)

try:
    port = server.stdout.readline().strip()
    assert port.isdecimal()
    origin = f"http://127.0.0.1:{port}"
    output = Path("browser-evidence")
    output.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width in (360, 390, 1440, 1920):
            options = {"viewport": {"width": width, "height": 900}, "reduced_motion": "reduce"}
            if width <= 390:
                options.update(has_touch=True, is_mobile=True)
            context = browser.new_context(
                http_credentials={"username": "reviewer", "password": REVIEWER_PASSWORD}, **options
            )
            external = []

            def intercept(route):
                if route.request.url.startswith(origin + "/"):
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()

            context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
            context.route("**/*", intercept)
            page = context.new_page()
            requests = []
            page.on("request", lambda request: requests.append(urlparse(request.url).path))
            terminal = "/frontend-v4-review/pages/terminal.html"
            page.goto(origin + "/research.html")
            page.route("**/api/radar/history-targets?*", lambda r: r.fulfill(json={"status":"EMPTY","asset_address":MINT_ADDRESS,"targets":[]}))
            page.locator("#address").fill(MINT_ADDRESS)
            page.locator("#savedHistorySearch").click()
            for tab in ("overview","holders","wallet-dna","passport"):
                page.locator("#research-tab-"+tab).click()
                expect(page.locator("#mintLedger .holder-metrics")).to_be_visible()
                expect(page.locator("#mintLedger")).to_contain_text("-1 (-3.85%)")
            page.locator("#mintLedger summary").filter(has_text="Inspect ").click()
            expect(page.locator("#mintLedger tbody tr").first).to_be_visible()
            page.locator("#address").fill("")
            expect(page.locator("#mintLedger")).to_have_count(0)
            page.unroute("**/api/radar/history-targets?*")
            requests.clear()
            page.goto(origin + terminal)
            expect(page.get_by_role("heading", name="Research Terminal", exact=True)).to_be_visible()
            assert not any(path.startswith("/api/") for path in requests), requests
            page.get_by_label("Token contract address").fill(MINT_ADDRESS)
            page.get_by_label("Token contract address").press("Enter")
            expect(page.locator("#savedPoolSelect")).to_have_count(0)
            expect(page.locator(".selected-evidence-context")).to_have_attribute("data-pool", POOL)
            expect(page.locator("#savedHistoryResults")).to_contain_text("Saved observations loaded.")
            expect(page.locator("#savedHistoryResults")).to_contain_text("Original saved metadata time:")
            expect(page.locator(".selected-passport .finalized-holders")).to_contain_text("-1 (-3.85%)")
            assert urlparse(page.url).path == terminal
            assert set(path for path in requests if path.startswith("/api/")) == {
                "/api/radar/history-targets", "/api/radar/history", "/api/radar/onchain-history", "/api/radar/holder-history"
            }, requests
            assert not external, external
            requests.clear()
            page.goto(origin + ROUTE)
            page.get_by_label("Token address").fill(MINT_ADDRESS)
            page.get_by_role("button", name="Find saved pools").click()
            expect(page.locator('.selected-pool-indicator')).to_contain_text(POOL)
            expect(page.locator("#mintLedger .finalized-holders")).to_contain_text("-1 (-3.85%)")
            expect(page.locator("#mintLedger .finalized-holders summary")).to_contain_text("Mint authority revoked · Freeze authority present")
            expect(page.locator("#mintLedger .holder-distribution-workspace tbody tr")).to_have_count(20)
            expect(page.locator("#mintLedger .distribution-owner-detail")).to_contain_text("9007199254740993")
            chart = page.locator(".saved-holder-workspace")
            expect(chart.locator("svg circle")).to_have_count(2)
            expect(chart).to_contain_text("INCREASING")
            latest = chart.get_by_role("button", name="2026-11-12T18:37:48Z")
            if width <= 390:
                latest.tap()
            else:
                latest.focus()
                latest.press("Enter")
            expect(chart.locator(".holder-point-detail")).to_contain_text("80 owner addresses")
            expect(page.get_by_role("region", name="Unique buyer growth")).to_contain_text("Unavailable")
            assert urlparse(page.url).path == ROUTE
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            api_calls = [path for path in requests if path.startswith("/api/")]
            assert set(api_calls) == {"/api/radar/history-pools", "/api/radar/history", "/api/radar/onchain-history", "/api/radar/holder-history"}, api_calls
            assert not external, external
            page.evaluate("""() => {
              const banner = document.createElement('p');
              banner.className = 'preview-notice';
              banner.textContent = 'SYNTHETIC BROWSER FIXTURE · SAVED HOLDER WORKSPACE';
              document.body.prepend(banner);
            }""")
            page.screenshot(path=output / f"v4-saved-holders-{width}.png", full_page=True)
            for view in ("liquidity", "risk", "passport", "pvi"):
                requests.clear()
                route = f"/frontend-v4-review/pages/{view}.html"
                page.goto(origin + route)
                page.get_by_label("Token address").fill(MINT_ADDRESS)
                page.get_by_role("button", name="Find saved pools").click()
                expect(page.locator('.selected-pool-indicator')).to_contain_text(POOL)
                expect(page.get_by_text("Saved observations loaded.", exact=True)).to_be_visible()
                assert urlparse(page.url).path == route
                if view == "liquidity":
                    expect(page.get_by_role("heading", name="Saved liquidity movement")).to_be_visible()
                    expect(page.locator(".saved-market-rows meter")).to_have_count(3)
                    page.get_by_role("button", name="Load saved on-chain reserves").click()
                    expect(page.get_by_text("Saved on-chain evidence loaded.", exact=True)).to_be_visible()
                    reserves = page.get_by_role("region", name="Saved pool reserve workspace")
                    expect(reserves).to_be_visible()
                    expect(reserves.get_by_label("Reserve comparison", exact=True)).to_be_visible()
                elif view == "risk":
                    risk = page.get_by_role("region", name="Saved risk findings")
                    expect(risk).to_be_visible()
                    risk.get_by_role("button", name="Contract security and sellability · UNAVAILABLE").click()
                    expect(risk.get_by_role("region", name="Risk finding detail")).to_contain_text("UNAVAILABLE")
                else:
                    if view == "passport":
                        expect(page.locator(".selected-passport .finalized-holders")).to_contain_text("-1 (-3.85%)")
                        expect(page.locator("#mintLedger .finalized-holders")).to_have_count(1)
                        expect(page.locator(".passport-metrics button")).to_have_count(7)
                        for metric in ("holder_count","holder_growth_pct"):
                            page.locator(f'[data-metric="{metric}"]').first.click()
                            expect(page.locator(".passport-reading")).to_contain_text("Baseline 26")
                            expect(page.locator(".passport-reading")).to_contain_text("Historical · VERIFIED")
                    region = "Selected PVI evidence inputs" if view == "pvi" else "Selected token passport evidence"
                    expect(page.get_by_role("region", name=region)).to_be_visible()
                    page.get_by_label("Passport saved observation").select_option(index=0)
                    expect(page.locator(".selected-passport dd").first).to_have_text("2026-11-12T18:10:46Z")
                    expect(page.get_by_text("INCOMPLETE · PVI NOT ISSUED", exact=True)).to_be_visible()
                api_calls = [path for path in requests if path.startswith("/api/")]
                expected = {"/api/radar/history-pools", "/api/radar/history"}
                if view in ("passport","risk"):
                    expected.add("/api/radar/holder-history")
                if view in ("liquidity","passport","risk"):
                    expected.add("/api/radar/onchain-history")
                assert set(api_calls) == expected and len(api_calls) == len(expected), api_calls
                assert not external, external
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
                if width in (390, 1440):
                    page.screenshot(path=output / f"v4-saved-{view}-{width}.png", full_page=True)
            if width == 390:
                # The authentic selected-context workflow must render its on-chain
                # fixture even when the independent market endpoint has no saved rows.
                empty_market = lambda route: route.fulfill(status=200, json={'status':'EMPTY'})
                page.route('**/api/radar/history?*', empty_market)
                requests.clear()
                page.goto(origin + '/frontend-v4-review/pages/passport.html')
                page.get_by_label("Token address").fill(MINT_ADDRESS)
                page.get_by_role("button", name="Find saved pools").click()
                expect(page.get_by_text("No saved observations for this pool.",exact=False)).to_be_visible()
                dossier=page.get_by_role("region",name="Selected token passport evidence")
                expect(dossier).to_be_visible()
                expect(dossier).to_contain_text("No saved market observations are available for this exact pool")
                expect(dossier.locator(".finalized-holders")).to_contain_text("-1 (-3.85%)")
                expect(dossier).to_contain_text("INCOMPLETE · PVI NOT ISSUED")
                expect(page.get_by_label("Passport saved observation")).to_have_count(0)
                api_calls=[path for path in requests if path.startswith("/api/")]
                assert set(api_calls)=={"/api/radar/history-pools","/api/radar/history","/api/radar/onchain-history","/api/radar/holder-history"} and len(api_calls)==4, api_calls
                page.unroute('**/api/radar/history?*', empty_market)
            requests.clear()
            page.goto(origin + WALLET_ROUTE)
            page.get_by_label("Token address").fill(WALLET_MINT)
            page.get_by_label("Pool address (optional)").fill(POOL)
            page.get_by_role("button", name="Find saved evidence").click()
            expect(page.locator("#savedHistoryStatus")).to_contain_text("Exact addresses selected")
            assert not [path for path in requests if path.startswith("/api/")]
            page.get_by_role("button", name="Load finalized on-chain evidence").click()
            graph = page.locator(".wallet-network")
            expect(graph.locator("svg")).to_be_visible()
            link = graph.get_by_role("button", name="Inspect link 1")
            if width <= 390:
                link.tap()
            else:
                link.focus()
                link.press("Enter")
            expect(link).to_have_attribute("aria-pressed", "true")
            for label in ("Filter owner address in this saved window", "Owner address appears as"):
                control = page.get_by_label(label, exact=True)
                assert control.bounding_box()["height"] >= 48
                assert control.evaluate("(element) => getComputedStyle(element).backgroundColor") == "rgb(16, 36, 59)"
            edge = page.locator(".wallet-relationship-edge").first
            explorer = edge.get_by_role("link", name="View transaction on Solana Explorer")
            expect(explorer).to_be_visible()
            assert explorer.get_attribute("href").startswith("https://explorer.solana.com/tx/")
            expect(explorer).to_have_attribute("target", "_blank")
            expect(explorer).to_have_attribute("rel", "noopener noreferrer")
            assert edge.get_by_role("link", name="View address on Solana Explorer").count() == 2
            copy = edge.get_by_role("button", name="Copy transaction signature")
            copy.click()
            expect(edge).to_contain_text("Transaction signature copied.")
            assert page.evaluate("navigator.clipboard.readText()") == explorer.get_attribute("href").split("/")[-1]
            if width <= 390:
                assert page.locator(".site-header").evaluate("(header) => getComputedStyle(header).position") == "relative"
                assert copy.bounding_box()["height"] >= 44

            assert set(path for path in requests if path.startswith("/api/")) == {"/api/radar/onchain-history"}
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert not external, external
            page.evaluate("""() => {
              const banner = document.createElement('p');
              banner.className = 'preview-notice';
              banner.textContent = 'SYNTHETIC BROWSER FIXTURE · SAVED WALLET DNA';
              document.body.prepend(banner);
            }""")
            page.screenshot(path=output / f"v4-wallet-exact-{width}.png", full_page=True)
            requests.clear()
            monitor_route = "/frontend-v4-review/pages/monitor.html"
            page.goto(origin + monitor_route)
            page.get_by_label("Wallet address", exact=True).fill(WALLET_MINT)
            page.get_by_role("button", name="Add locally").click()
            expect(page.locator("#watchlist")).to_contain_text(WALLET_MINT)
            page.get_by_label("Token address").fill(WALLET_MINT)
            page.get_by_label("Pool address (optional)").fill(POOL)
            page.get_by_role("button", name="Find saved evidence").click()
            expect(page.locator("#savedHistoryStatus")).to_contain_text("Exact addresses selected")
            assert not [path for path in requests if path.startswith("/api/")]
            page.get_by_role("button", name="Load finalized on-chain evidence").click()
            expect(page.locator(".wallet-network svg")).to_be_visible()
            expect(page.get_by_text("Continuous monitoring and alerts are unavailable.", exact=False)).to_be_visible()
            assert [path for path in requests if path.startswith("/api/")] == ["/api/radar/onchain-history"]
            assert urlparse(page.url).path == monitor_route
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert not external, external
            if width in (390, 1440):
                page.screenshot(path=output / f"v4-monitor-{width}.png", full_page=True)
            requests.clear()
            page.goto(origin + AUTOMATION_ROUTE)
            page.get_by_label("Token address").fill(MINT_ADDRESS)
            page.get_by_label("Exact pool address").fill(POOL)
            conditions = page.locator("#ruleConditions")
            expect(conditions.locator("fieldset")).to_have_count(2)
            page.get_by_role("button", name="Add AND condition").click()
            expect(conditions.locator("fieldset")).to_have_count(3)
            conditions.get_by_role("button", name="Remove condition").last.click()
            expect(conditions.locator("fieldset")).to_have_count(2)
            assert not [path for path in requests if path.startswith("/api/")]
            page.get_by_role("button", name="Evaluate saved evidence").click()
            expect(page.locator("#ruleStatus")).to_contain_text("INSUFFICIENT_EVIDENCE")
            expect(page.locator("#ruleResult")).to_contain_text("Original observation:")
            expect(page.locator("#ruleResult")).to_contain_text("METRIC_MISSING")
            assert [path for path in requests if path.startswith("/api/")] == ["/api/radar/rules/evaluate"]
            assert urlparse(page.url).path == AUTOMATION_ROUTE
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert not external, external
            page.get_by_role("spinbutton", name="Threshold").first.fill("11000")
            expect(page.locator("#ruleResult")).to_be_empty()
            page.screenshot(path=output / f"v4-automation-{width}.png", full_page=True)
            context.close()
finally:
    server.terminate()
    server.wait(timeout=5)

