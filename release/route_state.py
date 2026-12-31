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
