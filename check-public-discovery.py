"""Offline by default. With --live, verify only the approved origin. Never submit to engines."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.request import build_opener, HTTPRedirectHandler
from xml.etree import ElementTree

ORIGIN = 'https://aimemeradar.com/'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verify(root, live):
    manifest = json.loads((root / 'release-manifest.json').read_bytes())
    require(manifest['discovery'] == 'PUBLIC_CANDIDATE', 'Public build required')
    require(re.fullmatch('[a-f0-9]{40}', manifest['source_revision'] or ''), 'Missing revision')
    files = manifest['files']
    require(set(p.name for p in root.iterdir()) == set(files) | {'release-manifest.json'}, 'Unexpected files')
    pages = {f for f in files if f.endswith('.html')}
    require(len(pages) == 12, 'Review public page count')
    opener = build_opener(NoRedirect)
    urls = {name: ORIGIN + ('' if name == 'index.html' else name) for name in pages}
    for name in [*files, 'release-manifest.json']:
        require(re.fullmatch('[A-Za-z0-9._-]+', name), 'Invalid release path')
        path = root / name
        require(not path.is_symlink() and path.is_file(), 'Invalid file')
        data = path.read_bytes()
        if name in files:
            require(hashlib.sha256(data).hexdigest() == files[name], 'Checksum mismatch '+name)
        if live:
            with opener.open(urls.get(name, ORIGIN+name), timeout=12) as res:
                require(res.status == 200 and res.read(len(data)+1) == data, 'Hosted mismatch '+name)
                if name in pages:
                    require(res.headers.get_content_type() == 'text/html', 'Invalid HTML type')
                    directives = ','.join(res.headers.get_all('X-Robots-Tag', []))
                    require(not re.search(r'noindex|none',directives,re.I),'Indexing blocked '+name)
                if name == 'sitemap.xml':
                    require(res.headers.get_content_type() in ('text/xml','application/xml'),'Sitemap type')
                if name.endswith('.txt'):
                    require(res.headers.get_content_type()=='text/plain','Text file type')
        if name in pages:
            html = data.decode()
            require(re.findall('<link rel="canonical" href="([^"]+)"',html)==[urls[name]],name)
            require('noindex' not in html.lower(), 'Blocked '+name)
            for href in re.findall('href="([^"]+)"', html):
                if href.startswith('https://'):
                    require(href.startswith(ORIGIN) or href in ('https://t.me/AIMemeRadarCommunity',
                        'https://x.com/aimemeradar') or (name=='investors.html' and
                        href=='https://calendly.com/aimemeradar/investor-meeting'),href)
                    continue
                target, _, fragment = href.partition('#')
                require((target or name) in files or target=='release-manifest.json',href)
                if fragment:
                    require('id="'+fragment+'"' in (root/(target or name)).read_text(),href)
    entries = ElementTree.parse(root/'sitemap.xml').findall('{*}url/{*}loc')
    require(sorted(n.text for n in entries)==sorted(urls.values()),'Sitemap mismatch')
    robots = (root/'robots.txt').read_text()
    for agent in ('*','Googlebot','bingbot','OAI-SearchBot'):
        rules = robots.split('User-agent: '+agent+'\n')[1].split('\n\n')[0]
        require('Allow: /\n' in rules and 'Disallow: /api/' in rules and
                'Disallow: /frontend-v4-review/' in rules and 'Disallow: /\n' not in rules,agent)
    require('Sitemap: '+ORIGIN+'sitemap.xml' in robots,'Sitemap directive')
    keys = [n for n in files if n.endswith('.txt') and n!='robots.txt']
    require(len(keys)<=1,'Unexpected verification files')
    for key in keys:
        require(re.fullmatch('[a-zA-Z0-9-]{8,128}',key[:-4]) and
                (root/key).read_text()==key[:-4],'IndexNow proof mismatch')
    print(json.dumps(dict(mode='live' if live else 'offline', revision=manifest['source_revision'],
                          pages=len(pages),files=len(files)+1,indexnow='key checked' if keys else 'not configured')))


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('directory',type=Path)
    args.add_argument('--live',action='store_true')
    options=args.parse_args()
    verify(options.directory,options.live)
