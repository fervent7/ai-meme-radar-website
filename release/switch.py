"""One-way gated public route addition. Rollback removes only this script's exact routes."""
from preflight import baseline,verify_public_dns
from check import read,validate,origin
import sys,os,re,subprocess,json,time
sys.path.insert(0,'deploy-stage')
from deploy import call,check,Stop,protected
from urllib.parse import urlsplit
script='radar-v4-public'
hosts=['www.aimemeradar.com']
patterns=[h+'/*' for h in hosts]
def remove(routes,selected):
    for p in reversed(selected):
        for r in call(routes):
            if r.get('pattern')==p and r.get('script')==script:
                check(re.fullmatch('[a-f0-9]{32}',r['id']),'Unknown route identity')
                call(routes+'/'+r['id'],'DELETE')
                print('::notice::Removed release route '+p)
    time.sleep(8)
    baseline()
def run():
    check(os.getenv('GITHUB_REPOSITORY')=='fervent7/ai-meme-radar-website' and os.getenv('GITHUB_REF')=='refs/heads/review/scanner-cloudflare-staging','Repository mismatch')
    z=call('/zones?name=aimemeradar.com')
    check(len(z)==1 and z[0]['name']=='aimemeradar.com' and z[0]['status']=='active','Wrong zone')
    zone=z[0]['id'];account=z[0]['account']['id']
    check(all(re.fullmatch('[a-f0-9]{32}',x) for x in (zone,account)),'Unexpected id')
    routes='/zones/'+zone+'/workers/routes'
    base='/accounts/'+account+'/workers/scripts'
    if sys.argv[1:]==['rollback']:
        return remove(routes,patterns)
    check(sys.argv[1:]==['publish'],'No authorized operation')
    validate()
    verify_public_dns()
    baseline()
    check(protected() and protected('/api/public/market'),'Access challenge missing')
    for r in call(routes):
        host=r['pattern'].split('://')[-1].split('/')[0]
        check(host not in hosts and '*' not in host and r.get('script')!=script,'Existing route overlap')
    check(not any(d['hostname'] in hosts or d['service']==script for d in call('/accounts/'+account+'/workers/domains')),'Custom domain conflict')
    check(sum(w['id']==script for w in call(base))==1,'Expected detached release Worker')
    old=call(base+'/'+script+'/settings')['bindings']
    check({b['name'] for b in old}=={'ASSETS','RADAR_SCANNER_KEY','RADAR_SCANNER_ENABLED','RADAR_SCANNER_ORIGIN','RADAR_SCANNER_ENDPOINT'}
          and any(b.get('text')==origin and b['name']=='RADAR_SCANNER_ORIGIN' for b in old),
          'Detached Worker identity mismatch')
    key=os.environ.pop('RADAR_SCANNER_KEY')
    check(re.fullmatch('[0-9a-f]{64}',key) and key!=os.environ['CLOUDFLARE_API_TOKEN'],'Invalid scanner binding')
    result=subprocess.run(['deploy-stage/node_modules/.bin/wrangler','deploy','--config','wrangler.public.jsonc'],
       env={**os.environ,'CLOUDFLARE_ACCOUNT_ID':account,'WRANGLER_SEND_METRICS':'false'},
       stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=120)
    check(result.returncode==0,'Unrouted upload failed')
    worker=base+'/'+script
    check(not call(worker+'/subdomain')['enabled'],'Unexpected workers.dev')
    call(worker+'/secrets','PUT',dict(name='RADAR_SCANNER_KEY',type='secret_text',text=key))
    bindings=call(worker+'/settings')['bindings']
    check({b['name'] for b in bindings}=={'ASSETS','RADAR_SCANNER_KEY','RADAR_SCANNER_ENABLED','RADAR_SCANNER_ORIGIN','RADAR_SCANNER_ENDPOINT'}
        and [b['name'] for b in bindings if b['type']=='secret_text']==['RADAR_SCANNER_KEY']
        and {b['name']:b['text'] for b in bindings if b['type']=='plain_text'}==json.load(open('wrangler.public.jsonc'))['vars'],'Worker isolation check failed')
    print('::notice::Verified public bindings and no workers.dev exposure')
    pending=[]
    try:
        for i,p in enumerate(patterns):
            pending.append(p)
            call(routes,'POST',dict(pattern=p,script=script))
            for delay in (3,6,12,20):
                time.sleep(delay)
                status,body,h=read('https://'+hosts[i]+'/')
                if i==0 and status==200 and b'Independent Multichain Blockchain Intelligence' in body:break

            else:raise Stop('Route acceptance failed '+p+' HTTP '+str(status))
            print('::notice::Verified route '+p)
            validate(True)
            for path in ['/','/pages/terminal','/robots.txt','/sitemap.xml']:
                status,_,headers=read('https://aimemeradar.com'+path)
                check(status in (301,302,307,308) and headers.get('location')==origin+path,'Apex redirect '+path)
        check(protected() and protected('/api/public/market'),'Staging protection failed')
        code,_,headers=read(origin+'/pages/terminal.html')
        check(code==308 and headers.get('Location')==origin+'/pages/terminal','Terminal canonical redirect')
        addr='JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
        status,body,h=read(origin+'/api/public/market?chain=auto&address='+addr,extra={'X-Radar-Public-Market':'1'})
        check(status==200 and key.encode() not in body and b'onrender.com' not in body and json.loads(body)['identity']['token']==addr,'Public market failed HTTP '+str(status))
        print('::notice::Public scanner returned token-bound market result')
    except BaseException:
        print('::warning::Restoring original route configuration')
        remove(routes,pending)
        raise
if __name__=='__main__':
    try:run()
    except (Stop,RuntimeError) as e:sys.exit('::error::'+str(e))
    except Exception as e:sys.exit('::error::Release held '+type(e).__name__)
