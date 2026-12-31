from unittest.mock import patch
import unittest
import switch
class Routes(unittest.TestCase):
 def test_rollback_only_removes_exact_owned_routes_in_reverse_order(self):
    rows=[dict(pattern=h,script=switch.script,id=str(i)*32) for i,h in enumerate(switch.patterns)]
    rows.extend([dict(pattern='scanner-review.aimemeradar.com/*',script='radar-scanner-review',id='3'*32),
                 dict(pattern='other.aimemeradar.com/*',script=switch.script,id='4'*32),
                 dict(pattern=switch.patterns[0],script='other',id='5'*32)])
    deleted=[]
    def api(path,method='GET'):
        if method=='GET':return rows
        self.assertEqual(method,'DELETE')
        deleted.append(path)
    with patch.object(switch,'call',api),patch.object(switch.time,'sleep'),patch.object(switch,'baseline') as baseline:
        switch.remove('/routes',switch.patterns)
        baseline.assert_called_once()
    self.assertEqual(deleted,['/routes/'+'0'*32])
 def test_zone_is_distinct_from_canonical_host(self):
    zone=dict(name='aimemeradar.com',status='active',id='a'*32,account={'id':'b'*32})
    with patch.dict(switch.os.environ,GITHUB_REPOSITORY='fervent7/ai-meme-radar-website',GITHUB_REF='refs/heads/review/scanner-cloudflare-staging'),patch.object(switch.sys,'argv',['switch.py','rollback']),patch.object(switch,'call',return_value=[zone]),patch.object(switch,'remove') as remove:
        switch.run()
        remove.assert_called_once_with('/zones/'+'a'*32+'/workers/routes',['www.aimemeradar.com/*'])
