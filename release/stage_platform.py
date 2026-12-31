"""Prepare the tested build for Access-only delivery, excluding index discovery."""
from pathlib import Path
import shutil,json
root=Path('public-v4')
for page in root.rglob('*.html'):
    page.write_text(page.read_text().replace('</head>','<meta name="robots" content="noindex,nofollow"></head>'))
(root/'_headers').write_text(Path('scanner-static/_headers').read_text()+'  X-Frame-Options: DENY\n')
(root/'robots.txt').write_text('User-agent: *\nDisallow: /\n')
(root/'sitemap.xml').unlink()
cfg=Path('wrangler.stage.jsonc')
data=json.loads(cfg.read_text())
assert data['name']=='radar-scanner-review' and data['vars']['RADAR_SCANNER_ORIGIN']=='https://scanner-review.aimemeradar.com'
data['assets']['directory']='./public-v4'
cfg.write_text(json.dumps(data))
