"""Cloudflare staging only. No raw API bodies or subprocess output in Actions."""
import json, os, re, subprocess, sys, socket, ssl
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
    if path=='/graphql':
        check(not data.get('errors'),'Analytics unavailable')
        return data['data']
    check(data.get('success') is True,'Cloudflare rejected operation')
    check(data.get('result_info',{}).get('total_pages',1)<=1,'Multiple pages require review')
    return data['result']

def protected(path="/"):
    try:
        socket.getaddrinfo(HOST,443,type=socket.SOCK_STREAM)
    except socket.gaierror as e:
        print('::warning::Staging hostname does not resolve' if e.errno==socket.EAI_NONAME
              else '::warning::Staging DNS lookup temporarily unavailable')
        return False
    try:
        with build_opener(NoRedirect).open(Request('https://'+HOST+path,headers={'Accept':'text/html','User-Agent':'Mozilla/5.0 (compatible; RadarStagingCheck/1.0)'}),timeout=12):
            print('::warning::Staging responds without Access challenge')
            return False
    except HTTPError as e:
        dest=urlsplit(e.headers.get('Location',''))
        print(f'::notice::Access HTTP {e.code} login domain={str(dest.hostname or "").endswith(".cloudflareaccess.com")} login path={dest.path.startswith("/cdn-cgi/access/login/")}')
        return (e.code in (302,303,307) and dest.scheme=='https' and
            (dest.hostname or '').endswith('.cloudflareaccess.com') and
            dest.path.startswith('/cdn-cgi/access/login/'+HOST))
    except OSError as e:
        print('::warning::Staging TLS not ready' if isinstance(getattr(e,'reason',e),ssl.SSLError)
              else '::warning::Staging HTTPS unavailable')
        return False

def analytics_scope(account):
    from datetime import datetime,timezone,timedelta
    end=datetime.now(timezone.utc).replace(microsecond=0)
    start=os.getenv('AUDIT_START_UTC') or (end-timedelta(hours=23)).strftime('%Y-%m-%dT%H:%M:%SZ')
    check(end-timedelta(hours=24)<=datetime.strptime(start,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)<end,'Invalid audit interval')
    return dict(account=account,host=HOST,start=start,
                end=end.strftime('%Y-%m-%dT%H:%M:%SZ'))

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
    try:
        from pathlib import Path
        html=Path('scanner-static/index.html').read_text()
        beacon=re.search(r'data-cf-beacon=\x27\{"token":"([a-f0-9]{32})"\}',html).group(1)
        sites=call('/accounts/'+account+'/rum/site_info/list')
        matches=[s for s in sites if s.get('site_token')==beacon]
        print('::notice::Analytics matching sites '+str(len(matches)))
        for site in matches:
            rs=site.get('ruleset') or {}
            print('::notice::Analytics auto_install='+str(site.get('auto_install') is True)
                  +' zone match='+str(rs.get('zone_tag')==zone))
            for k in ('enabled','exclude_eu','is_paused'):
                if type(rs.get(k)) is bool: print('::notice::Ruleset '+k+' '+str(rs[k]))
            rid=rs.get('id') or rs.get('tag') or rs.get('ruleset_tag')
            if isinstance(rid,str) and re.fullmatch('[a-f0-9]{32}',rid):
                rules=call('/accounts/'+account+'/rum/v2/'+rid+'/rules')
                if isinstance(rules,dict): rules=rules.get('rules',[])
                print('::notice::Analytics rules '+str(len(rules)))
                for rule in rules:
                    print('::notice::Rule staging='+str(HOST in json.dumps(rule))
                          +' domain='+str('aimemeradar.com' in json.dumps(rule))
                          +' enabled='+str(rule.get('enabled') is True)
                          +' EU exclusion='+str(rule.get('exclude_eu') is True))
    except Stop as exc:
        print('::warning::Analytics registration '+str(exc))
    except Exception:
        print('::warning::Analytics registration inconclusive')
    try:
        scope=analytics_scope(account)
        print('::notice::Analytics interval '+scope['start']+' to '+scope['end'])
        totals=call('/graphql','POST',dict(query="""query($account:String!,$start:Time!,$end:Time!){
          viewer { accounts(filter:{accountTag:$account}) {
            rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { count }
          } }
        }""",variables={k:v for k,v in scope.items() if k!='host'}))
        print('::notice::Account page loads '+str(sum(int(r['count']) for r in totals['viewer']['accounts'][0]['rumPageloadEventsAdaptiveGroups'])))
        for host in (HOST,'aimemeradar.com','www.aimemeradar.com'):
            result=call('/graphql','POST',dict(query='''query($account:String!,$host:String!,$start:Time!,$end:Time!){
              viewer { accounts(filter:{accountTag:$account}) {
                rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end,requestHost:$host}) { count }
              } }
            }''',variables=dict(scope,host=host)))
            rows=result['viewer']['accounts'][0]['rumPageloadEventsAdaptiveGroups']
            print('::notice::Page loads '+host+' '+str(sum(int(r['count']) for r in rows)))
    except Exception:
        print('::warning::Staging RUM query unavailable')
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
    if os.getenv('STAGING_AUDIT')=='1':
        check(existing and any(x.get('id')==SCRIPT for x in scripts),'Missing deployment')
        bindings=call(base+'/settings')['bindings']
        secrets=[b['name'] for b in bindings if b['type']=='secret_text']
        check(secrets==['RADAR_SCANNER_KEY'],'Unexpected Worker secrets')
        values={b['name']:b.get('text') for b in bindings if b['type']=='plain_text'}
        with open('wrangler.stage.jsonc') as config:
            check(values==json.load(config)['vars'],'Worker variables differ')
        try:
            scope=analytics_scope(account)
            variables=dict(account=account,script=SCRIPT,start=scope['start'],end=scope['end'])
            result=call('/graphql','POST',dict(query='''query($account:String!,$script:String!,$start:Time!,$end:Time!){
              viewer { accounts(filter:{accountTag:$account}) {
                workersInvocationsAdaptive(limit:10,filter:{datetime_geq:$start,datetime_lt:$end,scriptName:$script}) {
                  sum { requests errors subrequests }
                }
              } }
            }''',variables=variables))
            usage=result['viewer']['accounts'][0]['workersInvocationsAdaptive']
            print('::notice::Audit interval Worker totals '+str({k:sum(int(r['sum'][k]) for r in usage) for k in ('requests','errors','subrequests')}))
        except Exception:
            print('::warning::Worker metrics unavailable')
        check(protected() and protected('/pages/terminal') and protected('/pages/terminal.html') and protected('/api/public/market'),'Access challenge missing')
        print('::notice::Verified route, protected HTML and API, isolated secret and backend variables')
        return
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
