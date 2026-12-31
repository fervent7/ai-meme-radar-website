from check import *
import subprocess
import hashlib
def rollback_matches(path,body,original):
    if body==original:return True
    # Public proxy capture 52943104704. Only the exact observed analytics insertion.
    if path!='/' or hashlib.sha256(body).hexdigest()!='a3b9230262d8e6c034d1d97f352e342c7d07fdc254aa59ff9efbfa5561d9c662':
        return False
    return (len(body)==len(original)+367 and
            body[7276:].startswith(b'<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/') and
            body[:7276]+body[7643:]==original)

def baseline():
 for host in ['aimemeradar.com','www.aimemeradar.com']:
    for path in ['/','/app.js','/config.js','/styles.css']:
        status,body,h=read('https://'+host+path)
        print('Baseline',host,path,status,'proxied',bool(h.get('cf-ray')))
        require(h.get('cf-ray'),'Cloudflare proxy required on '+host)
        if status in [301,302,307,308]:
            location=h.get('location')
            require(location=='https://www.aimemeradar.com'+path,'unexpected redirect')
            status,body,h=read(location)
        require(status==200 and rollback_matches(path,body,subprocess.check_output(['git','show','1bb90c25d72aa3268a5e0d72130a35a437357ad9:'+(path[1:] or 'index.html')])),'rollback baseline mismatch')
if __name__=='__main__':
 validate()
 baseline()

def verify_proxy(records, networks):
    """Render also emits cf-ray. Require the zone proxy, not the origin CDN."""
    from ipaddress import ip_address,ip_network
    require(not any(r['type']==5 for r in records),'Public www still exposes an origin CNAME')
    addresses=[ip_address(r['data']) for r in records if r['type'] in (1,28)]
    nets=[ip_network(n) for n in networks]
    require(addresses and all(any(a in net for net in nets) for a in addresses),
            'Canonical www does not resolve exclusively to Cloudflare proxy addresses')

def verify_public_dns():
    from urllib.request import urlopen
    network=json.load(urlopen('https://api.cloudflare.com/client/v4/ips',timeout=12))['result']
    rows=[]
    for kind in ('A','AAAA'):
        response=json.load(urlopen('https://dns.google/resolve?name=www.aimemeradar.com&type='+kind,timeout=12))
        require(response['Status']==0,'DNS lookup failed')
        rows.extend(response.get('Answer',[]))
    verify_proxy(rows,network['ipv4_cidrs']+network['ipv6_cidrs'])
    print('::notice::Verified proxied www DNS before public route changes')
