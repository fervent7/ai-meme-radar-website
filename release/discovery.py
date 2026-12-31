"""Generate URL list from verified public pages. No automatic registration or submission."""
from check import validate,read,origin,require
from xml.etree import ElementTree as ET
import json,re,os
from pathlib import Path
def prepare(key=None):
    validate(True)
    status,xml,_=read(origin+'/sitemap.xml')
    require(status==200,'sitemap')
    urls=[e.text for e in ET.fromstring(xml).findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    allowed={origin+'/'}|{origin+'/pages/'+p.stem for p in Path('public-v4/pages').glob('*.html')}
    require(set(urls)==allowed,'Unexpected publication target')
    require(len(urls)==len(set(urls))==12 and all(u.startswith(origin+'/') and '?' not in u for u in urls),'URL scope')
    if not key:return dict(host='www.aimemeradar.com',urlList=urls)
    require(re.fullmatch('[a-zA-Z0-9-]{8,128}',key),'key format')
    location=origin+'/'+key+'.txt'
    code,value,_=read(location)
    require(code==200 and value.strip()==key.encode(),'public ownership file missing')
    return dict(host='www.aimemeradar.com',key=key,keyLocation=location,urlList=urls)
if __name__=='__main__':
    payload=prepare(os.getenv('INDEXNOW_KEY'))
    with open('indexnow-prepared.json','x') as out:json.dump(payload,out,indent=2)
    print('::notice::Verified URL count',len(payload['urlList']),'ownership file verified','key' in payload)
