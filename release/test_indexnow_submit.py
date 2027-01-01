from unittest import TestCase
from unittest.mock import patch, MagicMock
from tempfile import TemporaryDirectory
from pathlib import Path
from urllib.error import HTTPError, URLError
import json
import os

import indexnow_submit as helper
from check import origin

KEY = "fixture-indexnow"
URLS = [origin + "/", origin + "/pages/terminal"]


class IndexNowSubmit(TestCase):
    def setUp(self):
        self.payload = dict(host="www.aimemeradar.com", key=KEY,
                            keyLocation=origin + "/" + KEY + ".txt",
                            urlList=URLS.copy())
        for name, value in [("prepare", patch.object(helper.discovery, "prepare",
                                                     return_value=self.payload)),
                            ("opener", patch.object(helper, "build_opener"))]:
            self.addCleanup(value.stop)
            setattr(self, name, value.start())
        self.response = MagicMock()
        self.response.status = 200
        self.opener.return_value.open.return_value.__enter__.return_value = self.response

    def test_submit_only_selected_and_not_repeat(self):
        r = helper.submit(KEY, [URLS[1]])
        self.assertEqual(r["state"], "accepted")
        self.prepare.assert_called_once_with(KEY)
        call = self.opener.return_value.open.call_args
        req = call.args[0]
        self.assertEqual(req.full_url, helper.ENDPOINT)
        self.assertEqual(req.get_method(), "POST")
        self.assertEqual(json.loads(req.data)["urlList"], [URLS[1]])
        self.opener.return_value.open.assert_called_once()
        self.assertNotIn(KEY, json.dumps(r))

    def test_reject_foreign_private_or_repeated_urls_before_post(self):
        for bad in [["https://scanner-review.aimemeradar.com/"],
                    [origin + "/api/public/market"], [URLS[0], URLS[0]],
                    [URLS[1] + "?address=private"]]:
            with self.assertRaises(RuntimeError):
                helper.submit(KEY, bad)
        self.opener.assert_not_called()

    def test_never_posts_without_live_proof(self):
        self.prepare.side_effect = RuntimeError("public ownership file missing")
        with self.assertRaises(RuntimeError):
            helper.submit(KEY, initial_release=True)
        self.opener.assert_not_called()

    def test_initial_release_requires_explicit_choice(self):
        for args in [(None, False), (URLS, True)]:
            with self.assertRaises(RuntimeError):
                helper.submit(KEY, *args)
        self.opener.assert_not_called()

    def test_pending_validation_is_not_accepted(self):
        self.response.status = 202
        self.assertEqual(helper.submit(KEY, initial_release=True)["state"],
                         "pending_key_validation")

    def test_rejections_do_not_retry(self):
        self.opener.return_value.open.side_effect = HTTPError(
            helper.ENDPOINT, 429, "rate limited", {}, None)
        r = helper.submit(KEY, initial_release=True)
        self.assertEqual((r["http_status"], r["state"]), (429, "rejected"))
        self.opener.return_value.open.assert_called_once()

    def test_transport_failure_does_not_retry(self):
        self.opener.return_value.open.side_effect = URLError("unavailable")
        with self.assertRaises(RuntimeError):
            helper.submit(KEY, initial_release=True)
        self.opener.return_value.open.assert_called_once()

    def test_invalid_key_stops_before_validation(self):
        for key in [None, "", "../../secret", "a" * 129]:
            with self.assertRaises(RuntimeError):
                helper.submit(key, initial_release=True)
        self.prepare.assert_not_called()


class InstallKey(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        cwd = os.getcwd()
        self.addCleanup(os.chdir, cwd)
        os.chdir(directory.name)
        self.root = Path("public-v4")
        self.root.mkdir()
        self.preview = Path("scanner-static")
        self.preview.mkdir()
        validator = patch.object(helper, "validate")
        self.addCleanup(validator.stop)
        self.validate = validator.start()

    def test_writes_only_public_output_and_reuses_same_proof(self):
        self.assertEqual(helper.install_key(KEY), origin + "/" + KEY + ".txt")
        self.assertEqual((self.root / (KEY + ".txt")).read_bytes(), KEY.encode())
        self.assertEqual(list(self.preview.iterdir()), [])
        self.assertEqual(helper.install_key(KEY), origin + "/" + KEY + ".txt")
        self.validate.assert_called_with(False)

    def test_conflicting_file_is_not_overwritten(self):
        target = self.root / (KEY + ".txt")
        target.write_text("not the key")
        with self.assertRaises(RuntimeError):
            helper.install_key(KEY)
        self.assertEqual(target.read_text(), "not the key")

    def test_existing_key_is_not_rotated(self):
        helper.install_key(KEY)
        with self.assertRaises(RuntimeError):
            helper.install_key("another-fixture-key")

    def test_rejects_symlink(self):
        target = self.root / (KEY + ".txt")
        target.symlink_to(self.preview / "private.txt")
        with self.assertRaises(RuntimeError):
            helper.install_key(KEY)
        self.assertFalse((self.preview / "private.txt").exists())

    def test_refuses_unvalidated_package(self):
        self.validate.side_effect = RuntimeError("wrong release")
        with self.assertRaises(RuntimeError):
            helper.install_key(KEY)
        self.assertEqual(list(self.root.iterdir()), [])
