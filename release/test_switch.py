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
    self.assertEqual(deleted,['/routes/'+'1'*32,'/routes/'+'0'*32])
