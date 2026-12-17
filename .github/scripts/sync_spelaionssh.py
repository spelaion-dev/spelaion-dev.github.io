#!/usr/bin/env python3
"""Copy the screenshots of SpelaionSSH's newest release into this site.

The newest published release of spelaion-dev/spelaionssh (not a draft, not a pre-release)
gives its `docs/website/ssh/screenshot-{light,dark}.png`, the window in each theme, made by the
app's `apps/desktop/smoke/guide-shots.mjs`. They replace `ssh/screenshot-{light,dark}.png`,
which the home page and `/ssh/` show. A release without them leaves the site's as they are.

Run from the root of the site:  python3 .github/scripts/sync_spelaionssh.py
GITHUB_TOKEN, when set, is sent to GitHub's API (more requests per hour). When GITHUB_OUTPUT is
set (in a workflow), the release's version is written to it as `version`. Standard library only.
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

REPO = "spelaion-dev/spelaionssh"
SCREENSHOTS = {
    "docs/website/ssh/screenshot-light.png": Path("ssh/screenshot-light.png"),
    "docs/website/ssh/screenshot-dark.png": Path("ssh/screenshot-dark.png"),
}
VERSION = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)$")


def get(url, api=False):
    headers = {"User-Agent": "spelaion-site-sync"}
    if api:
        headers["Accept"] = "application/vnd.github+json"
        if os.environ.get("GITHUB_TOKEN"):
            headers["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        return r.read()


def newest_release():
    """The tag of the newest published, non pre-release release with a vX.Y.Z tag."""
    found, page = [], 1
    while True:
        batch = json.loads(get(f"https://api.github.com/repos/{REPO}/releases?per_page=100&page={page}", api=True))
        for r in batch:
            m = VERSION.match(r["tag_name"])
            if m and not r["draft"] and not r["prerelease"]:
                found.append((tuple(map(int, m.groups())), r["tag_name"]))
        if len(batch) < 100:
            break
        page += 1
    return max(found)[1] if found else None


def write(path, data):
    """Write if different; say so. True when the file changed."""
    if path.exists() and path.read_bytes() == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print(f"  wrote {path}")
    return True


def main():
    tag = newest_release()
    if tag is None:
        sys.exit(f"no published release of {REPO}")
    print(f"newest: {tag}")
    for src, dst in SCREENSHOTS.items():
        try:
            write(dst, get(f"https://raw.githubusercontent.com/{REPO}/{tag}/{src}"))
        except urllib.error.HTTPError as e:
            print(f"  {src} not in {tag} ({e.code}), {dst} kept", file=sys.stderr)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
            out.write(f"version={tag.lstrip('v')}\n")


if __name__ == "__main__":
    main()
