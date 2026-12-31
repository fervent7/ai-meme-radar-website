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

class DNSAdmission(unittest.TestCase):
 def test_upstream_cloudflare_headers_are_insufficient(self):
    from preflight import verify_proxy
    networks=['104.16.0.0/13','2606:4700::/32']
    records=[dict(type=1,data='104.21.9.136'),dict(type=28,data='2606:4700:3036::ac43:82e0')]
    verify_proxy(records,networks)
    for blocked in ([],[dict(type=1,data='216.24.57.18')],records+[dict(type=5,data='ai-meme-radar-website.onrender.com.')],records+[dict(type=1,data='216.24.57.18')]):
        with self.assertRaises(RuntimeError):verify_proxy(blocked,networks)

class Baseline(unittest.TestCase):
 def test_unknown_injection_is_rejected(self):
    from preflight import rollback_matches
    self.assertTrue(rollback_matches('/',b'original',b'original'))
    self.assertFalse(rollback_matches('/',b'original<script></script>',b'original'))
    self.assertFalse(rollback_matches('/app.js',b'changed',b'original'))
