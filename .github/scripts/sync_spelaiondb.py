#!/usr/bin/env python3
"""Copy the configuration schemas and the screenshot of SpelaionDB's releases into this site.

For every published release of spelaion-dev/spelaiondb (not drafts, not pre-releases) whose
version folder is missing here, it copies the release's `schema/*.schema.json` to
`schema/db/<version>/`, with `$id` set to the file's URL there. The newest release's schemas
are also copied to `schema/db/`, with `$id` set to the URL without a version: the one that
SpelaionDB writes in new configuration files. The newest release's plan screenshot replaces
`screenshots/plan-{light,dark}.png`.

Run from the root of the site:  python3 .github/scripts/sync_spelaiondb.py [--force VERSION]
GITHUB_TOKEN, when set, is sent to GitHub's API (more requests per hour). Standard library only.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

REPO = "spelaion-dev/spelaiondb"
SITE = "https://spelaion.dev"
SCHEMA_SRC = "schema"
SCHEMA_DST = Path("schema/db")
SCREENSHOTS = {
    "docs/screenshots/sdb-46/after-plan-tree-light-1400.png": Path("screenshots/plan-light.png"),
    "docs/screenshots/sdb-46/after-plan-tree-dark-1400.png": Path("screenshots/plan-dark.png"),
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


def releases():
    """Published, non pre-release releases with a vX.Y.Z tag, newest first."""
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
    return sorted(found, reverse=True)


def schema_names(tag):
    """Names of the `*.schema.json` files of `schema/` at a tag; none when the folder is missing."""
    try:
        items = json.loads(get(f"https://api.github.com/repos/{REPO}/contents/{SCHEMA_SRC}?ref={tag}", api=True))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise
    return sorted(i["name"] for i in items if i["type"] == "file" and i["name"].endswith(".schema.json"))


def raw(tag, path):
    return get(f"https://raw.githubusercontent.com/{REPO}/{tag}/{path}")


def with_id(text, url):
    """The schema with `$id` set to `url`, right after `$schema` (first if there is none), in
    SpelaionDB's order and format, so a diff shows only what the release changed."""
    schema = json.loads(text)
    schema.pop("$id", None)
    out = {} if "$schema" in schema else {"$id": url}
    for key, value in schema.items():
        out[key] = value
        if key == "$schema":
            out["$id"] = url
    return json.dumps(out, indent=2, ensure_ascii=False) + "\n"


def write(path, data):
    """Write if different; say so. True when the file changed."""
    data = data.encode() if isinstance(data, str) else data
    if path.exists() and path.read_bytes() == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print(f"  wrote {path}")
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", metavar="VERSION", help="copy this version again, e.g. 0.20.0")
    args = parser.parse_args()

    all_releases = releases()
    if not all_releases:
        sys.exit(f"no published release of {REPO}")
    newest = None
    for version, tag in all_releases:
        v = "%d.%d.%d" % version
        folder = SCHEMA_DST / v
        names = schema_names(tag) if (not folder.exists() or args.force == v or newest is None) else None
        if names is None:
            continue  # copied before
        if not names:
            print(f"{tag}: no schemas, skipped")
            continue
        newest = newest or (tag, v, names)
        if folder.exists() and args.force != v:
            continue  # the newest, copied before: still published at the plain URL below
        print(f"{tag}: {len(names)} schemas")
        for name in names:
            write(folder / name, with_id(raw(tag, f"{SCHEMA_SRC}/{name}"), f"{SITE}/{SCHEMA_DST}/{v}/{name}"))

    if newest is None:
        sys.exit("no release has schemas")
    tag, v, names = newest
    print(f"newest: {tag}, published at {SITE}/{SCHEMA_DST}/")
    for name in names:
        write(SCHEMA_DST / name, with_id((SCHEMA_DST / v / name).read_text(), f"{SITE}/{SCHEMA_DST}/{name}"))
    for src, dst in SCREENSHOTS.items():
        try:
            write(dst, raw(tag, src))
        except urllib.error.HTTPError as e:
            print(f"  {src} not in {tag} ({e.code}), {dst} kept", file=sys.stderr)


if __name__ == "__main__":
    main()
