"""Count only fixed public sources and paths. No visitor IDs, URLs or submitted addresses."""
import sys
sys.path.insert(0,'deploy-stage')
from deploy import call,check,analytics_scope
def report():
    zones=call('/zones?name=aimemeradar.com')
    check(len(zones)==1 and zones[0]['name']=='aimemeradar.com','zone')
    account=zones[0]['account']['id']
    window=analytics_scope(account)
    window['host']='www.aimemeradar.com'
    for label,field in [('all',''),('scanner',',requestPath:"/pages/terminal"')]+[(h,',refererHost:"'+h+'"') for h in ('www.google.com','www.bing.com','chatgpt.com','t.co')]:
        try:
            q="""query($account:String!,$host:String!,$start:Time!,$end:Time!){
              viewer { accounts(filter:{accountTag:$account}) {
              rumPageloadEventsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end,requestHost:$host FIELD}) { count }
              } } }""".replace('FIELD',field)
            rows=call('/graphql','POST',dict(query=q,variables=window))['viewer']['accounts'][0]['rumPageloadEventsAdaptiveGroups']
            print('::notice::Page loads',label,sum(int(r['count']) for r in rows))
        except Exception:print('::notice::Unavailable aggregate',label)
if __name__=='__main__':report()
