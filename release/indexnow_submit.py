"""Explicit, public-only IndexNow release helper.

Run from repository root after release/build.py. Use a dedicated IndexNow key
in INDEXNOW_KEY (a public ownership proof, never a scanner or account secret).
Install the key into the approved public package, publish that package via
the existing gated release procedure, then submit only verified changed URLs.
No automatic deployment, account login, submission on import, or retries.
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import build_opener, Request

import discovery
from check import Direct, origin, validate

ENDPOINT = "https://api.indexnow.org/indexnow"


def valid_key(key):
    if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{8,128}", key):
        raise RuntimeError("Set INDEXNOW_KEY to a dedicated valid IndexNow key")
    return key


def install_key(key):
    key = valid_key(key)
    root = Path("public-v4")
    if root.is_symlink() or not root.is_dir():
        raise RuntimeError("Build the approved public-v4 package first")
    validate(False)
    location = root / (key + ".txt")
    if location.is_symlink():
        raise RuntimeError("Ownership file must not be a symlink")
    for path in root.glob("*.txt"):
        if (path != location and
                re.fullmatch(r"[a-zA-Z0-9-]{8,128}\.txt", path.name) and
                not path.is_symlink() and path.is_file() and
                path.read_bytes() == path.stem.encode()):
            raise RuntimeError("Existing IndexNow key; reuse it instead of rotating")
    if location.exists():
        if not location.is_file() or location.read_bytes() != key.encode():
            raise RuntimeError("Ownership file already exists with different content")
    else:
        with location.open("xb") as out:
            out.write(key.encode())
    return origin + "/" + location.name


def submit(key, urls=None, initial_release=False):
    key = valid_key(key)
    if initial_release == bool(urls):
        raise RuntimeError("Specify changed --url values or --initial-release, not both")
    # Existing validator confirms all 12 live canonical pages are public,
    # excludes private/staging routes, and requires a matching live key file.
    payload = discovery.prepare(key)
    if not initial_release:
        if len(urls) != len(set(urls)) or any(u not in payload["urlList"] for u in urls):
            raise RuntimeError("Only distinct verified public sitemap URLs may be submitted")
        payload["urlList"] = urls
    req = Request(
        ENDPOINT,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json; charset=utf-8",
                 "User-Agent": "RadarIndexNowRelease/1.0"},
        method="POST",
    )
    try:
        # No redirect following or automatic retry.
        with build_opener(Direct).open(req, timeout=30) as response:
            status = response.status
    except HTTPError as exc:
        status = exc.code
        exc.close()
    except (URLError, TimeoutError) as exc:
        raise RuntimeError("IndexNow transport failed; do not retry blindly") from exc
    state = {200: "accepted", 202: "pending_key_validation"}.get(status, "rejected")
    return {"http_status": status, "state": state,
            "submitted_url_count": len(payload["urlList"]),
            "host": payload["host"], "urls": payload["urlList"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("install-key", help="Add proof to the local public package only")
    sender = commands.add_parser("submit", help="Explicitly notify IndexNow after live verification")
    group = sender.add_mutually_exclusive_group(required=True)
    group.add_argument("--url", action="append", help="Changed canonical URL; repeat as needed")
    group.add_argument("--initial-release", action="store_true",
                       help="All sitemap pages genuinely newly added or changed")
    args = parser.parse_args()
    key = os.getenv("INDEXNOW_KEY")
    try:
        if args.action == "install-key":
            install_key(key)
            print("Public package ownership file prepared; not deployed or submitted.")
            return 0
        result = submit(key, args.url, args.initial_release)
        print(json.dumps(result, indent=2))
        return 0 if result["http_status"] == 200 else 2
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
