"""One exact public ownership route. No changes to the scanner or its bindings."""
import sys,os,time,re,json
from urllib.request import build_opener,Request
from urllib.error import HTTPError
from check import origin,read,validate
from indexnow_submit import submit
sys.path.insert(0,'deploy-stage')
from deploy import call,check,protected,NoRedirect,API,Stop

KEY='radar-'+ '692b9676886be9b8c56f79560cd49a7f'
URL=origin+'/'+KEY+'.txt'
NAME='radar-indexnow-ownership'
PATTERN=URL.removeprefix('https://')

def verify():
    code,body,_=read(URL)
    return code==200 and body.strip()==KEY.encode()

def run():
    check(os.getenv('GITHUB_REPOSITORY')=='fervent7/ai-meme-radar-website' and
          os.getenv('GITHUB_REF')=='refs/heads/feat/indexnow-verified','Release branch')
    validate(True)
    check(protected() and protected('/api/public/market'),'Access challenge')
    zones=call('/zones?name=aimemeradar.com')
    check(len(zones)==1 and zones[0]['name']=='aimemeradar.com' and zones[0]['status']=='active','Zone')
    zid,aid=zones[0]['id'],zones[0]['account']['id']
    check(all(re.fullmatch('[a-f0-9]{32}',x) for x in (zid,aid)),'Account')
    routes='/zones/'+zid+'/workers/routes'
    base='/accounts/'+aid+'/workers/scripts'
    worker=base+'/'+NAME
    existing=call(routes)
    check(any(r['pattern']=='www.aimemeradar.com/*' and r.get('script')=='radar-v4-public' for r in existing),'Scanner route')
    check(all(r['pattern'] not in (PATTERN,URL) and r.get('script')!=NAME for r in existing),'Proof route exists')
    check(not any(w['id']==NAME for w in call(base)),'Proof Worker exists')
    check(read(URL)[0]==404,'Proof URL already used')
    js="""addEventListener('fetch',e=>{
    const r=e.request;
    e.respondWith(r.url===%s&&['GET','HEAD'].includes(r.method)?
       new Response(r.method==='HEAD'?null:%s,{headers:{'Content-Type':'text/plain','X-Robots-Tag':'noindex'}}):
       new Response(null,{status:404}));
    });"""%(json.dumps(URL),json.dumps(KEY))
    req=Request(API+worker,data=js.encode(),method='PUT',headers={'Content-Type':'application/javascript',
        'Authorization':'Bearer '+os.environ['CLOUDFLARE_API_TOKEN']})
    with build_opener(NoRedirect).open(req,timeout=25) as res:
        check(json.load(res).get('success') is True,'Proof upload')
    created=None
    try:
        check(not call(worker+'/subdomain')['enabled'],'Unexpected workers.dev')
        check(not call(worker+'/settings')['bindings'],'Unexpected binding')
        created=call(routes,'POST',dict(pattern=PATTERN,script=NAME))['id']
        for delay in (3,7,15,30):
            time.sleep(delay)
            if verify(): break
        else: raise Stop('Public proof unavailable')
        check(protected(),'Access regression')
        validate(True)
    except Exception:
        current=[r for r in call(routes) if r.get('script')==NAME]
        if created and len(current)==1 and current[0]['id']==created and current[0]['pattern']==PATTERN:
            call(routes+'/'+created,'DELETE')
        if not any(r.get('script')==NAME for r in call(routes)):
            call(worker,'DELETE')
        raise
    print('Ownership verified',URL,flush=True)
    result=submit(KEY,initial_release=True)
    print(json.dumps(result),flush=True)
    check(result['http_status'] in (200,202),'IndexNow declined')

if __name__=='__main__':
    try: run()
    except HTTPError as exc: sys.exit('HTTP '+str(exc.code))
    except (Stop,RuntimeError) as exc: sys.exit(str(exc))
    except Exception as exc: sys.exit(type(exc).__name__)
