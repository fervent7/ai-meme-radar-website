from urllib.request import urlopen,Request
from urllib.parse import urlsplit
import hashlib,subprocess,re,json
def inspect():
 for host in ['aimemeradar.com','www.aimemeradar.com']:
  for path in (['/','/styles.css','/config.js','/app.js','/robots.txt','/sitemap.xml'] if host[0]!='w' else ['/']):
   try:
    with urlopen(Request('https://'+host+path,headers={'Accept-Encoding':'identity'}),timeout=15) as res:
     body=res.read(3000000)
     print('::notice::Origin',host,path,res.status,'apex',urlsplit(res.url).hostname=='aimemeradar.com','proxied',bool(res.headers.get('cf-ray')),'matched',path not in ['/robots.txt','/sitemap.xml'] and body==subprocess.check_output(['git','show','1bb90c25d72aa3268a5e0d72130a35a437357ad9:'+(path[1:] or 'index.html')]),'verification tags',bool(re.search(b'google-site-verification|msvalidate.01',body,re.I)))
   except Exception as e: print('::notice::Origin',host,path,getattr(e,'code','held'))
 for name in ['aimemeradar.com','_dnsauth.aimemeradar.com']:
  try:
   rows=json.load(urlopen('https://dns.google/resolve?name='+name+'&type=TXT',timeout=10)).get('Answer',[])
   print('::notice::Public DNS verification hints',name,'Google',any('google-site-verification=' in r['data'] for r in rows),'Bing',any('msvalidate' in r['data'] for r in rows))
  except Exception: print('::notice::DNS verification lookup unavailable')
if __name__=='__main__': inspect()
