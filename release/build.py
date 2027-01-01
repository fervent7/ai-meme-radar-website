"""Public-only V4 build. Keep the protected preview tree unchanged."""
import json,re,shutil
from pathlib import Path
from html import escape
origin='https://www.aimemeradar.com'
root=Path('public-v4')
shutil.copytree('scanner-static',root)
pages={
'index':('Independent Multichain Blockchain Intelligence','Research Before Risk. Explore AI Meme Radar’s free token scanner and learn how to assess market reports, ownership and pool activity.'),
'terminal':('Free Multichain Token Scanner','Enter one token address to check reported price, liquidity and recent trades on Solana, Ethereum, Base or BNB Chain.'),
'developers':('Developer Guide to Blockchain Evidence','Read the proposed evidence model and learn how to preserve raw balances, timestamps and verification scope. Public API access is in development.'),
'intelligence':('Token Research and Wallet DNA','Explore the research roadmap for wallet relationships, holder concentration, liquidity and token risk. Advanced intelligence is in development.'),
'company':('Evidence Standards and Disclosures','Learn how AI Meme Radar distinguishes reported market data from verified observations and handles research limitations.'),
'automation':('Research Automation Roadmap','Explore planned monitoring and research alerts. The public scanner does not execute trades or deliver paid alerts.'),
'pricing':('Free Scanner and Proposed Research Plans','Compare the free market scanner with proposed future research and developer services. Paid subscriptions are unavailable.')}
guides={
'methods':('Wallet DNA and Related Wallets','How to interpret observed transfers without assuming common ownership.',[
('Trace a movement','Match the chain, token, transaction, instruction or log index, time and amount. On Solana, distinguish a token account from its authority. Two accounts can belong to one owner.'),
('Test a relationship','A shared funding source may be an exchange. Compare the funding history with direct transfers and independently classified sales. Close timing warrants investigation but cannot establish intent.'),
('Measure exposure','At one finalized checkpoint, sum each linked owner once and divide by the verified supply. Keep the addresses and the reason for every link. A relationship graph cannot establish who controls a wallet.')]),
'research':('Verified Holder Growth','Calculate growth from comparable positive owner counts and identify missing coverage.',[
('Establish a baseline','Use the same chain, mint, commitment and inclusion rules. Sum token accounts per owner and reconcile balances with supply before counting positive owners.'),
('Calculate growth','Subtract the earlier count from the later count. Divide the difference by the earlier count and multiply by 100. In a hypothetical change from 200 to 190 owners, growth is −5%. A zero baseline has no defined percentage.'),
('Check turnover','A flat count can hide arrivals and departures. Compare the two owner sets. Never interpret a missing page as a wallet exit.')]),
'liquidity':('Liquidity Intelligence and Pool Risk','Distinguish changes in reported dollar liquidity from verified changes to pool reserves.',[
('Identify the pool','Check the pool program or factory, both token addresses, vaults and quote asset. Compare the same pool over time.'),
('Explain the change','If token prices fall, dollar liquidity can fall without a withdrawal. Inspect transaction instructions, both vault deltas and liquidity shares minted or burned using the pool protocol’s rules.'),
('Investigate a withdrawal','Compare the verified amount removed with the preceding reserve. Examine subsequent deposits and changes to other pools before inferring a wider loss of market depth.')]),
'concentration':('Holder Concentration and Supply','Interpret raw top-ten concentration and understand how verified pool balances affect the denominator.',[
('Rank owners','Combine token accounts by authority at a single finalized slot or block. Sort positive balances and divide the ten largest combined balances by total supply.'),
('Classify with evidence','A label alone cannot justify excluding a balance. Verify the program, pool state and vault authority. Retain unidentified owners in the raw calculation.'),
('State the denominator','For non-pool exposure, subtract verified pool balances from supply and rank the remaining balances again. This percentage answers a different question from the raw share.')]),
'token-risk':('Token Security and Trading Activity','Check permissions, seller activity and coverage gaps before interpreting a token risk signal.',[
('Inspect permissions','Check mint and freeze authorities or the current contract implementation, upgrade permissions and transfer restrictions. A successful read does not prove a future sale will work.'),
('Count wallets','Separate swaps from transfers and liquidity movements. Compare two complete consecutive five-minute intervals. Deduplicate transaction references and count distinct verified buyers within each interval.'),
('Record uncertainty','A missing block, unresolved route or incomplete history limits the conclusion. Report which data was observed, its time and any remaining uncertainty.')])}
template=(root/'pages/company.html').read_text()
for name,(title,desc,parts) in guides.items():
 pages[name]=(title,desc)
 article='<main><section class="container"><div class="section-kicker">RESEARCH GUIDE</div><h1>'+title+'</h1><p class="lead">'+desc+'</p>'+''.join('<article class="card"><h2>'+h+'</h2><p>'+p+'</p></article>' for h,p in parts)+'</section></main>'
 (root/f'pages/{name}.html').write_text(re.sub('<main>.*?</main>',article,template,flags=re.S).replace('aria-current="page"','').replace('class="active"',''))
urls=[]
for name,(title,desc) in pages.items():
 path='/' if name=='index' else '/pages/'+name
 url=origin+path
 urls.append(url)
 file=root/('index.html' if name=='index' else 'pages/'+name+'.html')
 s=file.read_text().replace('available in this preview','available on the public site')
 s=s.replace('For API provisioning, custom risk schemas, or institutional onboarding, reach our engineering desk at','For research questions or feedback on planned developer services, contact').replace('desk@aimemeradar.com','aimemeradar@gmail.com')
 s=s.replace('Full Wallet DNA funding trees','Proposed Wallet DNA funding trees').replace('High-throughput REST/WebSocket feeds','Planned REST/WebSocket feeds')
 s=s.replace('All metrics, cluster classifications, and PVI scores are informational research outputs only.','Scanner values are provider reports. The public scanner issues no PVI credentials.')
 if name=='developers':
  guide="""<main><section class="container"><div class="section-kicker">DEVELOPER GUIDE</div>
  <h1>Working with blockchain evidence</h1>
  <p class="lead">The free scanner is available in the browser. Developer subscriptions and programmatic access are in development.</p>
  <article class="card"><h2>Read a market observation</h2><p>The chain, token and pool identify the observation. Compare reports for the same pool. Keep the original observation time in UTC when a cached result is returned. A buy count describes transactions. It cannot identify unique buyers.</p></article>
  <article class="card"><h2>Represent holder balances</h2><p>Proposed data model for research tools. Store raw balances and supply as decimal strings to avoid floating-point rounding. Use verified mint decimals for display. Sum each owner’s accounts at one finalized checkpoint before calculating ownership.</p>
  <p>Illustrative arithmetic only. An owner with 125 raw units out of 10,000 holds 1.25% of supply. For an unknown denominator, leave the percentage unavailable.</p></article>
  <article class="card"><h2>Compare observations</h2><p>Record the source, chain, contract, block or slot, finality and pagination state. Keep incomplete coverage separate from totals. Reject conflicting records with the same transaction and event index. Recheck the block hash before extending an EVM history.</p></article>
  </section></main>"""
  s=re.sub('<main>.*?</main>',guide,s,flags=re.S)
 s=re.sub(r'href="(?:/pages/)?([a-z-]+)\.html','href="/pages/\\1',s)
 title+=' | AI Meme Radar'
 image=origin+'/brand-wordmark.webp'
 graph=[{'@type':'Organization','@id':origin+'/#org','name':'AI Meme Radar','url':origin+'/','logo':image},{'@type':'Article' if name in guides else 'WebPage','headline':title,'name':title,'description':desc,'url':url,'publisher':{'@id':origin+'/#org'}}]
 if name=='terminal':graph.append({'@type':'SoftwareApplication','name':'AI Meme Radar Free Scanner','applicationCategory':'FinanceApplication','operatingSystem':'Web','url':url,'offers':{'@type':'Offer','price':'0','priceCurrency':'USD'}})
 head=f'<title>{escape(title)}</title><link rel="canonical" href="{url}"><meta name="description" content="{escape(desc)}">'
 for prefix,key in [('og','property'),('twitter','name')]:
  props={'title':title,'description':desc,'image':image,'url':url}
  props.update({'type':'article' if name in guides else 'website'} if prefix=='og' else {'card':'summary','site':'@aimemeradar'})
  head+=''.join(f'<meta {key}="{prefix}:{k}" content="{escape(v)}">' for k,v in props.items())
 head+='<script type="application/ld+json">'+json.dumps({'@context':'https://schema.org','@graph':graph})+'</script>'
 s=re.sub('<title>.*?</title>',lambda m:head,s)
 links=' · '.join(f'<a href="/pages/{k}">{v[0]}</a>' for k,v in guides.items())
 s=s.replace('</main>','<section class="container"><h2>Research guides</h2><p>'+links+'</p></section></main>')
 assert 'onrender.com' not in s and s.count('rel="canonical"')==1 and links in s
 file.write_text(s)
(root/'robots.txt').write_text(Path('release/robots.txt').read_text())
(root/'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+u+'</loc></url>' for u in urls)+'</urlset>')
h=root/'_headers'
h.write_text(h.read_text().replace('  X-Robots-Tag: noindex, nofollow\n','')+'  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n')

# Public package only. Scanner staging retains its original Access configuration.
shutil.copyfile('release/analytics-loader.js',root/'analytics-loader.js')
for file in [root/'index.html',*sorted((root/'pages').glob('*.html'))]:
    page=file.read_text()
    page,count=re.subn(r"""<script defer src="(https://static\.cloudflareinsights\.com/beacon\.min\.js)" data-cf-beacon='\{"token":"([a-f0-9]{32})"\}'></script>""",
        r'<script defer src="/analytics-loader.js" data-source="\1" data-site="\2"></script>',page)
    if count!=1:
        raise RuntimeError('Expected exactly one legacy beacon on '+file.name)
    file.write_text(page)
