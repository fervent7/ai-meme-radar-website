"""Offline regression for the existing main scanner, with intercepted provider fixtures."""
import json
import os
import threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
mint = "So11111111111111111111111111111111111111112"
pool1 = "A" * 44
pool2 = "B" * 44
other = "C" * 44
evm = "0x" + "aB" * 20
epool1 = "0x" + "12" * 20
epool2 = "0x" + "34" * 20

def pair(chain, token, pool, liquidity, quote=False):
    a = {"address": token, "name": "Target", "symbol": "T"}
    b = {"address": other if chain == "solana" else "0x" + "cd" * 20,
         "name": "Other", "symbol": "O"}
    return {"chainId": chain, "pairAddress": pool,
            "baseToken": b if quote else a, "quoteToken": a if quote else b,
            "liquidity": {"usd": liquidity}, "priceUsd": "2",
            "marketCap": 5000, "fdv": 6000, "priceChange": {"m5": 3},
            "volume": {"m5": 40}, "txns": {"m5": {"buys": 2, "sells": 1}}}

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
        for label, viewport in [("desktop", {"width": 1280, "height": 850}), ("Android", {"width": 412, "height": 915})]:
            page = browser.new_page(viewport=viewport)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            fixture = {"pairs": []}
            def intercept(route):
                if route.request.url.startswith(url):
                    route.continue_()
                elif "api.dexscreener.com/" in route.request.url:
                    route.fulfill(json=fixture, headers={"access-control-allow-origin": "*"})
                elif route.request.url.endswith("/api/status"):
                    route.fulfill(json={}, headers={"access-control-allow-origin": "*"})
                else:
                    route.abort()
            page.route("**/*", intercept)
            page.clock.install()
            page.goto(url)
            def search(address):
                page.locator("#address").fill(address)
                page.locator("#searchBtn").click()
                page.wait_for_function("!document.getElementById('searchBtn').disabled")
            fixture["pairs"] = [pair("solana", mint, pool1, 100),
                                pair("solana", mint, pool2, 200),
                                pair("solana", ("so" + mint[2:]), other, 100000),
                                pair("solana", mint, pool2, 200)]
            search(mint)
            cards = page.locator(".research-primary")
            assert cards.count() == 1
            assert cards.first.get_attribute("data-pool") == pool2
            assert page.locator(".research-other, .research-other-row").count() == 0
            assert "View other" not in page.locator("#researchResults").inner_text()
            assert "automatically detected" in page.locator("#searchHelp").inner_text()
            # Editing the input is not a new search; refresh uses selected identity.
            fixture["pairs"] = [pair("solana", mint, pool2, 300)]
            page.locator("#address").fill(other)
            page.clock.fast_forward(31_000)
            page.wait_for_function("document.querySelector('.research-primary').textContent.includes('$300')")
            assert cards.first.get_attribute("data-token") == mint
            # Quote-side price/market cap cannot be attributed to requested mint.
            fixture["pairs"] = [pair("solana", mint, pool1, 100, quote=True)]
            search(mint)
            assert "Price USDUnavailable" in cards.first.inner_text().replace("\n", "")
            # Same address appearing on multiple EVM networks must remain separate.
            fixture["pairs"] = [pair("bsc", evm.lower(), epool1, 300),
                                pair("bsc", evm.lower(), epool2, 100),
                                pair("base", evm.lower(), epool2, 400)]
            search(evm)
            assert cards.count() == 2
            assert page.locator('[data-chain="bsc"]').get_attribute("data-pool") == epool1
            assert page.locator('[data-chain="base"]').get_attribute("data-pool") == epool2
            assert page.locator(".research-other").count() == 0
            assert "separate token identities" in page.locator("#searchHelp").inner_text()
            fixture["pairs"] = [pair("solana", ("so" + mint[2:]), pool1, 500)]
            search(mint)
            assert cards.count() == 0
            assert "No exact-address" in page.locator("#searchHelp").inner_text()
            assert not errors, errors
            print(f"PASS {label}: strongest pool, no alternative list, case-sensitive Solana, selected-token refresh, quote-side attribution, distinct EVM chains, no exact match")
            page.close()
        browser.close()
finally:
    server.shutdown()
