from preflight import baseline
from check import read
import sys
sys.path.insert(0,'deploy-stage')
from deploy import call,check,protected
z=call('/zones?name=aimemeradar.com')[0]
routes=call('/zones/'+z['id']+'/workers/routes')
check(not any(r.get('script')=='radar-v4-public' for r in routes),'Rollback incomplete')
print('::notice::Public Worker detached from routes')
check(protected(),'Staging Access')
baseline()
for p in ['/robots.txt','/sitemap.xml','/pages/terminal','/api/public/market','/']:
 s,b,h=read('https://aimemeradar.com'+p)
 print('::notice::Apex',p,s,'WWW destination',h.get('location')=='https://www.aimemeradar.com'+p,'cached',h.get('cf-cache-status'),'render',bool(h.get('rndr-id')))
from urllib.request import urlopen
import json
for host in ('aimemeradar.com','www.aimemeradar.com','scanner-review.aimemeradar.com'):
    for kind in ('CNAME','A','AAAA'):
        try:
            rows=json.load(urlopen('https://dns.google/resolve?name='+host+'&type='+kind,timeout=10)).get('Answer',[])
            data=[r['data'] for r in rows if r['type'] in (1,5,28)]
            print('::notice::Public DNS '+host+' '+kind+' '+str(data)[:160])
        except Exception:print('::notice::DNS unavailable')
try:
    records=call('/zones/'+z['id']+'/dns_records?name=www.aimemeradar.com')
    print('::notice::WWW proxy flag '+str([r.get('proxied') for r in records]))
except Exception:print('::notice::DNS records not readable with scoped deployment token')
