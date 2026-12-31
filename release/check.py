import re,json,xml.etree.ElementTree as ET
from pathlib import Path
from urllib.robotparser import RobotFileParser
from urllib.parse import urljoin,urlsplit
from urllib.request import build_opener,Request,HTTPRedirectHandler
from urllib.error import HTTPError
class Direct(HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def read(url,agent='RadarReleaseCheck/1.0',extra=None):
    try:
        r=build_opener(Direct).open(Request(url,headers={'Accept-Encoding':'identity','User-Agent':agent,**(extra or {})}),timeout=15)
    except HTTPError as e:r=e
    with r:return r.status,r.read(3000000),r.headers
def require(valid,label):
    if not valid:raise RuntimeError(label)
origin='https://www.aimemeradar.com'
def validate(live=False):
    root=Path('public-v4')
    def data(path,agent='RadarReleaseCheck/1.0'):
        if not live:
            f=root/(path[1:] or 'index.html')
            return (f if f.suffix else f.with_suffix('.html')).read_text()
        status,body,h=read(origin+path,agent)
        require(status==200 and 'noindex' not in h.get('X-Robots-Tag','').lower(),'public HTTP '+path+' '+str(status))
        return body.decode()
    sitemap=ET.fromstring(data('/sitemap.xml'))
    urls=[e.text for e in sitemap.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    require(len(urls)==len(set(urls))==12,'sitemap')
    robots=RobotFileParser()
    robots.parse(data('/robots.txt').splitlines())
    titles=set()
    descriptions=set()
    for url in urls:
        require(url.startswith(origin+'/'),'domain')
        path=urlsplit(url).path
        s=data(path)
        require(s.count('rel="canonical"')==1 and f'rel="canonical" href="{url}"' in s,'canonical')
        require(not re.search('noindex|onrender.com|scanner-review|RADAR_SCANNER_KEY|frontend-v4-review|supabase.co',s,re.I),'exposure')
        titles.add(re.search('<title>(.*?)</title>',s)[1])
        descriptions.add(re.search('<meta name="description" content="([^"]+)"',s)[1])
        require(all(k in s for k in ['og:title','og:image','twitter:card','twitter:description','cloudflareinsights.com']),'metadata')
        graph=json.loads(re.search('application/ld\\+json">(.*?)</script>',s)[1])
        require(graph['@context']=='https://schema.org' and graph['@graph'][1]['url']==url,'schema')
        for link in re.findall('href="(/[^"]*)"',s):
            p=urlsplit(link).path
            require(origin+p in urls or (root/p[1:]).is_file(),'broken link '+p)
        for bot in ['Googlebot','bingbot','OAI-SearchBot']:
            require(robots.can_fetch(bot,url) and not robots.can_fetch(bot,origin+'/api/secret'),'crawler rules')
    require(len(titles)==len(descriptions)==12,'unique metadata')
    if live:
        for bot in ['Googlebot','bingbot','OAI-SearchBot']:
            require('Research Before Risk' in data('/',bot),'bot access')
        for p in ['/api/research/public-market','/admin','/account','/api/billing','/private','/frontend-v4-review/pages/terminal.html','/config.js','/.env']:
            require(read(origin+p)[0]==404,'private route')
        require(read(origin+'/api/public/market')[0]==403,'missing scanner header')
    print('::notice::Verified twelve public pages, canonical and social tags, JSON-LD and crawler policy live='+str(live))
if __name__=='__main__':validate()
