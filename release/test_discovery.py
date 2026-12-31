from unittest import TestCase
from unittest.mock import patch
import discovery
from check import origin

class IndexNow(TestCase):
    def setUp(self):
        self.urls=[origin+'/']+[origin+'/pages/'+p.stem for p in discovery.Path('public-v4/pages').glob('*.html')]
        validation=patch.object(discovery,'validate')
        self.addCleanup(validation.stop)
        self.validation=validation.start()
    def xml(self):
        return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(
            '<url><loc>'+u+'</loc></url>' for u in self.urls)+'</urlset>').encode()
    def test_refuses_foreign_private_or_repeated_inputs(self):
        for bad in [origin+'/admin',origin+'/account','https://scanner-review.aimemeradar.com/','https://www.aimemeradar.com.invalid/',self.urls[1],origin+'/pages/terminal?address=private']:
            self.urls[0]=bad
            with patch.object(discovery,'read',return_value=(200,self.xml(),{})),self.assertRaises(RuntimeError):
                discovery.prepare()
    def test_does_not_invent_or_publish_an_ownership_key(self):
        with patch.object(discovery,'read',return_value=(200,self.xml(),{})):
            self.assertEqual(discovery.prepare(),dict(host='www.aimemeradar.com',urlList=self.urls))
            with self.assertRaises(RuntimeError):discovery.prepare('fixture-key')
        self.validation.assert_called_with(True)
    def test_requires_matching_public_key_file(self):
        with patch.object(discovery,'read',side_effect=[(200,self.xml(),{}),(200,b'fixture-key',{})]):
            self.assertEqual(discovery.prepare('fixture-key')['keyLocation'],origin+'/fixture-key.txt')
