"""Generate the private entry point from the approved static build without private data."""
from pathlib import Path
import re,sys,shutil
src=Path(sys.argv[1])
root=Path('reviewer-v4')
root.mkdir(exist_ok=True)
s=(src/'index.html').read_text()
assert 'forensics.svg' in s and 'Research Before Risk' in s
s=re.sub('<head>.*?</head>', '''<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI Meme Radar · Research workspace</title><meta name="robots" content="noindex,nofollow">
<link rel="icon" href="/brand-icon-64.png"><link rel="stylesheet" href="/platform/styles.css">
<script defer src="/unified-search.js"></script><script defer src="/platform/entry.js"></script></head>''',s,flags=re.S)
prefix='/frontend-v4-review/pages/'
def route(m):
    key,frag=m.groups()
    dest={'wallet-dna':'wallet','holder-intel':'holders','liquidity-intel':'liquidity','risk-intel':'risk','token-passport':'passport','pvi':'pvi'}.get(frag,key)
    if dest in ('methods','research','concentration','token-risk'):
        return 'href="https://www.aimemeradar.com/pages/'+dest+'"'
    return 'href="'+prefix+dest+'.html'+('#'+frag if frag and dest==key else '')+'"'
s=re.sub(r'href="/pages/([a-z-]+)(?:#([a-z-]+))?"',route,s)
s=s.replace('href="/"','href="/platform/"').replace('src="/nav.js','src="/platform/nav.js').replace('src="/assets/','src="/platform/').replace('Free Scanner','Research Terminal')
s=re.sub('src="assets/','src="/frontend-v4-review/assets/',s)
s=re.sub('<div class="preview-notice">.*?</div>','<div class="preview-notice">Authenticated TEST · Read-only evidence · No trading or billing</div>',s)
s=s.replace('<div class="v4-inline-1">','''<form id="scan" autocomplete="off">
<label for="address">Token contract or Solana mint</label>
<input id="address" maxlength="128" required spellcheck="false" placeholder="Enter a single token address">
<button type="submit" class="btn btn-primary">Research token</button>
<p id="status" role="status">Automatic chain and pool discovery</p></form>
<div class="v4-inline-1">''',1)
s=s.replace('Launch Research Terminal','Open Radar and saved history')
assert 'cloudflareinsights' not in s and 'onrender.com' not in s
(root/'index.html').write_text(s)
(root/'styles.css').write_text((src/'styles.css').read_text().replace("url('/assets/","url('/platform/"))
for file in ['nav.js','assets/forensics.svg','assets/inter.woff2','assets/jetbrains-mono.woff2','assets/inter-LICENSE.txt','assets/jetbrains-mono-LICENSE.txt']:
    shutil.copyfile(src/file,root/Path(file).name)
