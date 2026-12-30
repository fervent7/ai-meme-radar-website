import os,unittest
from unittest.mock import patch,Mock
import deploy as d

class Deployment(unittest.TestCase):
    def flow(self,access,conflict=False,key='a'*64):
        org='b'*32
        pattern=d.HOST+'/*'
        routes=[dict(pattern=pattern,script='other')] if conflict else []
        self.writes=[]
        def fake(path,method='GET',body=None):
            if path=='/graphql':return {}
            if method!='GET': self.writes.append((method,path))
            if path.endswith('/verify'):return dict(status='active')
            if path.startswith('/accounts?'):return [dict(id=org)]
            if path.startswith('/zones?'):return [dict(name='aimemeradar.com',status='active',account=dict(id=org),id='c'*32)]
            if path.endswith('/subdomain'):return dict(enabled=False)
            if path.endswith('/routes'):
                if method=='POST':
                    self.assertEqual(body,dict(pattern=pattern,script=d.SCRIPT))
                    routes.append(body)
                    return dict(id='d'*32)
                return routes
            return []
        with patch.dict(os.environ,dict(GITHUB_REPOSITORY='fervent7/ai-meme-radar-website',
              GITHUB_REF='refs/heads/review/scanner-cloudflare-staging',CLOUDFLARE_API_TOKEN='fixture',RADAR_SCANNER_KEY=key),clear=True),patch.object(d,'call',fake),patch.object(d,'protected',side_effect=access),patch.object(d.subprocess,'run',return_value=Mock(returncode=0)) as upload:
            d.run()
            self.assertNotIn('RADAR_SCANNER_KEY',upload.call_args.kwargs['env'])
    def test_scope(self):
        for args in [([False],),([True],True),([True],False,'')]:
            with self.assertRaises(d.Stop):self.flow(*args)
            self.assertFalse(self.writes)
    def test_route(self):
        self.flow([True]*3)
        self.assertEqual([x for x,_ in self.writes],['PUT','POST'])
    def test_rollback(self):
        with self.assertRaises(d.Stop):self.flow([True,True,False])
        self.assertEqual([x for x,_ in self.writes],['PUT','POST','DELETE'])
