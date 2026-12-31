"""Public aggregate counts only. Edge traffic includes bots and acceptance tests."""
from metrics import call,check,analytics_scope
from check import read,origin
from html.parser import HTMLParser
class Beacons(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags=[]
    def handle_starttag(self,tag,attrs):
        attr=dict(attrs)
        if tag=='script' and attr.get('src','').startswith('https://static.cloudflareinsights.com/beacon.min.js'):
            self.tags.append(attr.get('type','classic'))
def report():
    for path in ['/','/pages/terminal']:
        code,body,h=read(origin+path)
        check(code==200,'public HTML unavailable')
        parser=Beacons()
        parser.feed(body.decode())
        print('::notice::Beacon markup',path,len(parser.tags),parser.tags.count('module'),'module')
    zone,=call('/zones?name=aimemeradar.com')
    scope=analytics_scope(zone['account']['id'])
    vals=dict(zone=zone['id'],start=scope['start'],end=scope['end'])
    query="""query($zone:String!,$start:Time!,$end:Time!,$path:String!){
      viewer { zones(filter:{zoneTag:$zone}){
        httpRequestsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end,
         clientRequestHTTPHost:"www.aimemeradar.com",clientRequestPath:$path,edgeResponseStatus_in:[200,204]}) {count}
      }}}"""
    for path in ['/','/pages/terminal','/api/public/market','/cdn-cgi/rum']:
        try:
            rows=call('/graphql','POST',dict(query=query,variables=dict(vals,path=path)))['viewer']['zones'][0]['httpRequestsAdaptiveGroups']
            print('::notice::23h edge HTTP 200 or 204 requests including tests',path,sum(int(row['count']) for row in rows))
        except Exception:
            print('::notice::Zone aggregate unavailable')
            break
if __name__=='__main__':report()
