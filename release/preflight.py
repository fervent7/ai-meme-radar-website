from check import *
import subprocess
def baseline():
 for host in ['aimemeradar.com','www.aimemeradar.com']:
    for path in ['/','/app.js','/config.js','/styles.css']:
        status,body,h=read('https://'+host+path)
        print('::notice::Baseline',host,path,status,'proxied',bool(h.get('cf-ray')))
        require(h.get('cf-ray'),'Cloudflare proxy required on '+host)
        if status in [301,302,307,308]:
            location=h.get('location')
            require(location=='https://www.aimemeradar.com'+path,'unexpected redirect')
            status,body,h=read(location)
        require(status==200 and body==subprocess.check_output(['git','show','1bb90c25d72aa3268a5e0d72130a35a437357ad9:'+(path[1:] or 'index.html')]),'rollback baseline mismatch')
if __name__=='__main__':
 validate()
 baseline()
