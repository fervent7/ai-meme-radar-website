"""Common additions before canonical metadata generation."""
import re
def integrate(name,s):
    s=s.replace('</head>','<link rel="icon" href="/assets/brand-icon-64.png"><link rel="apple-touch-icon" href="/assets/brand-icon-192.png"></head>').replace('© 2026 AI Meme Radar (aimemeradar.com). Research Before Risk.','© 2026 AI Meme Radar · aimemeradar.com').replace('v4-30','v4-platform-1')
    s=s.replace('X / @aimemeradar</a>', 'X / @aimemeradar</a> · <a href="https://t.me/AIMemeRadarCommunity" rel="noreferrer">Telegram</a>')
    extra=''
    if name=='index':
        s=s.replace('<img alt="Conceptual multichain network globe" src="assets/network-globe.svg"/>','<figure><img alt="Illustration of connected wallets" src="/assets/forensics.svg"/><figcaption class="card-tag">Wallet DNA · Concept illustration</figcaption></figure>')
        s=s.replace('Explore wallet relationships, holder evidence, liquidity and token risk.','Scan live market reports across four networks. Wallet relationships, holder evidence and risk analysis are in development.')
    if name=='terminal':
        s=s.replace('Results stay on this page.', 'Market history stays in this tab.').replace('</form>','''</form><div class="tools"><button id="recent" class="btn btn-outline">Saved history</button><button id="retry" class="btn btn-primary" hidden>Retry research</button><a class="btn btn-outline" href="/pages/intelligence#token-passport">Passport evidence</a></div>
        <section id="archive" class="card" hidden><h2>Market history</h2><p>Last 12 observations in this tab. No private research history is requested.</p><div class="tools" id="filters" aria-label="Filter saved reports"></div><div id="records"></div><button class="btn btn-outline" id="clearHistory">Clear history</button></section>''')
        s=s.replace('</dl>','</dl><div class="tools" id="addresses"></div>')
    if name=='intelligence':
        s=s.replace('Holder &amp; Buyer Intelligence</h3>', 'Holder Intelligence</h3>').replace('Distinct positive-balance owners and unique buyers are separate measures.', 'Positive balances, owner concentration and growth require reconciled supply.')
        s=s.replace('<div class="grid-2">','''<div class="card" id="context" aria-live="polite">No market observation in this tab. <a href="/pages/terminal">Research a token</a></div><div class="grid-2">''',1)
        s=s.replace('<div class="grid-2">','<nav class="tools" aria-label="Research modules">'+''.join(f'<a href="#{key}">{text}</a>' for key,text in [('wallet-dna','Wallet DNA'),('holder-intel','Holders'),('buyers','Buyers and sellers'),('liquidity-intel','Liquidity'),('risk-intel','Risk'),('token-passport','Passport'),('pvi','PVI'),('monitor','Alerts')])+'</nav><div class="grid-2">',1)
        extra='''<div class="grid-2"><article class="card" id="buyers"><h3>Buyer and seller intelligence</h3><p>Unique wallets and buyer growth require two complete swap windows. Verification unavailable here.</p></article><article class="card" id="monitor"><h3>Monitoring and alerts</h3><p>Private testing only. No alert is created by a market lookup.</p></article></div>'''
        s=s.replace('<h3>Living Token Passport</h3>','<h3>Living Token Passport</h3><div id="dossier"></div>')
    if name=='developers':
        extra='''<article class="card"><h2>Scanner request contract</h2><p>Browser use only. The site sends a same-origin GET with the header X-Radar-Public-Market set to 1. No user key or wallet signature is required. This is not a subscription API.</p>
        <pre class="code-block">GET /api/public/market?chain=auto&amp;address={mint_or_contract}</pre>
        <details><summary>Response fields and limits</summary><p>On HTTP 200, status is OBSERVED. identity contains chain, token and pool. observed_at_utc is an ISO timestamp. response_mode is UPSTREAM or CACHED. market contains liquidity_usd, volume_5m_usd, price_usd, buys_5m and sells_5m. Missing values are unavailable. DexScreener reports trades, not unique traders.</p><p>HTTP 409 requires network selection. For HTTP 429 wait for Retry-After in seconds. Shared admission and cache state affect availability. Never retry in a tight loop.</p></details></article>'''
    if name=='pricing':
        extra='''<article class="card"><h2>Proposed subscriptions</h2><p>For owner review. Billing is disabled. Individual researchers can use the free scanner. Professional trading teams can evaluate the research plan. Institutions and developers can enquire about API access.</p><table><thead><tr><th>Plan</th><th>Monthly</th><th>Annual</th></tr></thead><tbody>'''+''.join(f'<tr><td>{label}</td><td>{month}</td><td>{year}</td></tr>' for label,month,year in [('Free Scanner','Free','Free'),('Professional Research','$39','$390'),('Developer Starter','$49','$490'),('Developer Pro','$99','$990'),('Developer Advanced','$299','$2,990'),('Enterprise','From $1,000','Custom')])+'''</tbody></table><a href="mailto:aimemeradar@gmail.com?subject=Enterprise">Enterprise enquiry</a></article>'''
    if name=='company':
        extra='''<div class="tools"><a class="btn btn-primary" href="https://calendly.com/aimemeradar/investor-meeting" rel="noreferrer">Investor meeting</a><a class="btn btn-outline" href="mailto:aimemeradar@gmail.com?subject=Partnership">Partnership enquiries</a></div>'''
    if extra:s=s.replace('</main>','<section class="container">'+extra+'</section></main>')
    if name in ('terminal','intelligence'):
        s=s.replace('</head>','<script defer src="/context.js"></script></head>')
    return s
