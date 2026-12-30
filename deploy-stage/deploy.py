"""Cloudflare staging only. No raw API bodies or subprocess output in Actions."""
import json, os, re, subprocess, sys
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from urllib.parse import urlsplit

HOST='scanner-review.aimemeradar.com'
SCRIPT='radar-scanner-review'
API='https://api.cloudflare.com/client/v4'
class Stop(Exception): pass
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args): return None
def check(ok,reason):
    if not ok: raise Stop(reason)

def call(path,method='GET',body=None):
    req=Request(API+path,method=method,headers={'Authorization':'Bearer '+os.environ['CLOUDFLARE_API_TOKEN'],
        'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode())
    try:
        with build_opener(NoRedirect).open(req,timeout=20) as res: data=json.load(res)
    except HTTPError as e:
        raise Stop('Cloudflare '+path.split('/')[1]+' HTTP '+str(e.code)) from None
    check(data.get('success') is True,'Cloudflare rejected operation')
    check(data.get('result_info',{}).get('total_pages',1)<=1,'Multiple pages require review')
    return data['result']

def protected():
    try:
        with build_opener(NoRedirect).open('https://'+HOST+'/',timeout=12): return False
    except HTTPError as e:
        dest=urlsplit(e.headers.get('Location',''))
        return (e.code in (302,303,307) and dest.scheme=='https' and
            (dest.hostname or '').endswith('.cloudflareaccess.com') and
            dest.path.startswith('/cdn-cgi/access/login/'+HOST))
    except OSError: return False

def run():
    check(os.environ.get('GITHUB_REPOSITORY')=='fervent7/ai-meme-radar-website' and
          os.environ.get('GITHUB_REF')=='refs/heads/review/scanner-cloudflare-staging','Wrong repository or branch')
    check(os.environ.get('CLOUDFLARE_API_TOKEN'),'Cloudflare secret missing')
    check(call('/user/tokens/verify')['status']=='active','Inactive token')
    print('::notice::Cloudflare user token verified active')
    accounts=call('/accounts?per_page=50')
    check(accounts,'No visible Cloudflare account')
    print('::notice::Cloudflare account lookup passed')
    zones=call('/zones?name=aimemeradar.com')
    check(len(zones)==1 and zones[0]['name']=='aimemeradar.com' and zones[0]['status']=='active','Active zone required')
    zone=zones[0]['id']; account=zones[0]['account']['id']
    check(all(re.fullmatch('[a-f0-9]{32}',x) for x in (zone,account)) and
          sum(a['id']==account for a in accounts)==1,'Zone owner mismatch')
    print('::notice::Verified active aimemeradar.com zone and owning account')
    base='/accounts/'+account+'/workers/scripts/'+SCRIPT
    route='/zones/'+zone+'/workers/routes'
    pattern=HOST+'/*'
    existing=False
    for row in call(route):
        if row.get('script')==SCRIPT:
            check(row['pattern']==pattern,'Worker already used outside preview')
            existing=True
        elif row['pattern'].split('://')[-1].startswith(HOST+'/'):
            raise Stop('Preview route conflict')
    domains=call('/accounts/'+account+'/workers/domains')
    check(not any(d.get('service')==SCRIPT or d.get('hostname')==HOST for d in domains),'Existing custom domain conflict')
    scripts=call('/accounts/'+account+'/workers/scripts')
    if any(x.get('id')==SCRIPT for x in scripts):
        check(existing and not call(base+'/subdomain')['enabled'],'Existing Worker requires manual review')
    key=os.environ.pop('RADAR_SCANNER_KEY','')
    print('::notice::Scanner binding present' if key else '::warning::RADAR_SCANNER_KEY is missing')
    ready=protected()
    print('::notice::Cloudflare Access redirect verified' if ready else '::warning::Protected staging DNS or Access not verified')
    check(re.fullmatch('[a-f0-9]{64}',key) and key!=os.environ['CLOUDFLARE_API_TOKEN'],'Set RADAR_SCANNER_KEY repository secret')
    check(ready,'Protected proxied staging hostname required before deployment')
    cmd=['deploy-stage/node_modules/.bin/wrangler','deploy','--config','wrangler.stage.jsonc','--keep-vars']
    result=subprocess.run(cmd,env={**os.environ,'CLOUDFLARE_ACCOUNT_ID':account,'WRANGLER_SEND_METRICS':'false'},
                          stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=120)
    check(result.returncode==0,'Worker upload failed')
    call(base+'/secrets','PUT',dict(name='RADAR_SCANNER_KEY',type='secret_text',text=key))
    check(not call(base+'/subdomain')['enabled'],'Unexpected workers.dev exposure')
    check(protected(),'Staging Access check failed')
    added=None
    if not existing:
        added=call(route,'POST',dict(pattern=pattern,script=SCRIPT))['id']
    try:
        check(any(x.get('pattern')==pattern and x.get('script')==SCRIPT for x in call(route)) and protected(),
              'Route verification failed')
    except Exception:
        if added and re.fullmatch('[a-f0-9]{32}',added):call(route+'/'+added,'DELETE')
        raise
    print('Protected preview route verified. Authenticated browser and analytics checks pending.')

if __name__=='__main__':
    try: run()
    except Stop as exc: sys.exit('::error::'+str(exc))
    except Exception: sys.exit('::error::Staging held. API details suppressed.')
