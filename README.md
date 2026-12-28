# spelaion.dev

The website of [Spelaion](https://spelaion.dev): a home page where its two apps play, a page for
each one, [SpelaionDB](https://github.com/spelaion-dev/spelaiondb) at `/db/` and
[SpelaionSSH](https://github.com/spelaion-dev/spelaionssh) at `/ssh/`, with download links for its
latest release, a page for some of the engines SpelaionDB opens (`/db/clickhouse/`…), their
documentation at `/db/docs/` and `/ssh/docs/`, and the JSON schemas of SpelaionDB's configuration
files.

- Plain HTML and CSS, with no build step except for the docs (below), served by GitHub Pages at
  `spelaion.dev` (`CNAME`). To see it on your computer: `python3 -m http.server` in this folder.
- The home page and What's new (`/changelog/`) use `assets/home.css`; `/db/`, its engine pages,
  `/ssh/` and the 404 page, `assets/site.css`. The look follows the apps' own UI guidelines (`docs/ui-guidelines.md`
  in each app's repository): the system font, two weights, small corners, neutral surfaces and
  the lamp's amber as the one accent, with the colors the apps give to code.
- All the content of the home page is in `index.html`, so it is there without JavaScript too. The
  engines' logos are in `assets/engines.svg`, by name, and each one's colors for either theme
  beside it in the page (`--l`, `--d`). The counts of engines are of SpelaionDB's
  `docs/reference/engines.md`: change them when it does.
- The demo of the home page is a recording of the real apps, with made-up data, played as page
  elements: `demo/` has the recordings (`db.js`, `ssh.js`), their still pictures and the player,
  [rrweb](https://github.com/rrweb-io/rrweb)'s (MIT, `demo/LICENSE-rrweb.txt`), and
  `assets/home.js` the controls. **When an app's interface changes, record it again**:
  [`.github/demo/README.md`](.github/demo/README.md) says how.
- The clips of the docs, which show where an option is, are recordings of the same kind: `clips/`
  has them, with their still pictures, and `assets/clips.js` and `assets/clips.css` play them.
  They are recorded again when that part of the app changes; the same README says how to do it and
  how to add one.
- `assets/download.js` asks GitHub's API for each app's latest release: a download button
  (`data-download="db"` or `"ssh"`) offers the installer for the visitor's system, an Install
  link (`data-app` and `data-asset`, a pattern of the file's name) points at its file, and a
  `data-release` line shows the version, and a `data-version` keeps the one in a sentence of
  `/ssh/` up to date. Without JavaScript they open the latest release's page.
  The patterns of each app's files are at the top of the script.
- The `application/ld+json` block in the `<head>` of the home page, `/db/` and `/ssh/` describes
  each to search engines with [schema.org](https://schema.org)'s terms: Spelaion, or the app.
  Visitors do not see it. It holds only facts that are true of every release;
  `assets/download.js` adds the version, so none is written there to go stale.
- The site is dark, or light when the visitor picks it with the button of the header.
  `assets/theme.js`, loaded in each page's `<head>`, keeps the choice in `localStorage`
  (`spelaion-theme`), and the docs read and write the same one. The stylesheets' colors are
  `light-dark()` pairs that follow `color-scheme`, which `data-theme` on `<html>` sets; the
  script also points each `<picture>`'s theme-dependent `<source>` at the theme in use.
- `schema/db/*.schema.json` are copies of SpelaionDB's `schema/` folder in its newest release,
  published at `https://spelaion.dev/schema/db/`, the URL its configuration files name.
  `schema/db/<version>/` keeps the schemas of every release. Each copy has `$id` set to its own
  URL. The workflow `Sync SpelaionDB` (`.github/workflows/sync-spelaiondb.yml`) copies them every
  day, and the screenshots below, when there is a new release; run it by hand from the Actions
  tab to copy at once, or to copy a version again. To run it on your computer:
  `python3 .github/scripts/sync_spelaiondb.py`.
- `/db/docs/`, `/ssh/docs/` and `/changelog/` are the documentation of each app and the releases
  of both, generated from the Markdown in the apps' repositories by the workflow `Publish docs`
  (`.github/workflows/docs.yml`), every day when there is something new; run it by hand from the
  Actions tab to publish at once. They are never edited here: see
  [`.github/docs-site/README.md`](.github/docs-site/README.md).
- `/db/clickhouse/`, `/db/oracle/`, `/db/duckdb/`, `/db/redis/`, `/db/mongodb/` and `/db/trino/`
  are for people who search for a client for that database: see "Engine pages" below.
- `robots.txt` lets every crawler in and points to `sitemap.xml`, which lists the pages, and to
  the docs' own sitemaps, which are generated. Update a page's `<lastmod>` when it changes, and
  add a `<url>` for any new page.

## Engine pages

Each one is written by hand in `db/<id>/index.html`, where `<id>` is the engine's in SpelaionDB's
[engine reference](https://spelaion.dev/db/docs/reference/engines/). It is about looking for a
client: what the app does on that engine, a picture, how to connect, what is not there yet and the
download. How to do each thing stays in the docs, which the page links to, so the two do not
answer the same search.

- A page says something of its own: if only the name would change, it is not worth having.
- What comes from the reference is marked in the page, and
  `python3 .github/scripts/check_engine_pages.py` fails when they differ, when a page is missing
  from `sitemap.xml` or from the list of engines of `/db/`, or when a file it shows does not
  exist. Its first lines say how to mark a page. Run it after a release of SpelaionDB, and with
  `--reference <spelaiondb>/docs/reference/engines.md` before one. Its tests:
  `python3 -m unittest discover .github/scripts`.
- The pictures are of the app on that engine, never on another one: `screenshot.webp`, beside the
  page. MongoDB's is a still of the docs' clips. Trino has none yet.
- Name the engines, without their logos, and compare the app with no other client.

## Brand

The logos and colors come from [`spelaion-dev/brand`](https://github.com/spelaion-dev/brand).
Change a logo there first, then copy it here.

- `logos/*.svg` are copies of that repository's `logos/` files, and `icon.svg` is a copy of
  `logos/spelaion-light.svg`. The headers, the home page and What's new show the dark tile in both
  themes; `/db/` and `/ssh/`, the one of each theme.
- `favicon.png` (64px) and `icon-256.png` are `icon.svg` rendered with
  `rsvg-convert -w 64 -h 64 icon.svg -o favicon.png`. `apple-touch-icon.png` (180px) is the same
  mark on a limestone square with no margin, because iOS cuts the corners itself.
- `og.png` is the card shown when the home page is shared, and `og-db.png` and `og-ssh.png` those
  of `/db/` and `/ssh/`. Each is its `.svg` rendered at 1200×630: `rsvg-convert og.svg -o og.png`,
  or with a browser, as in `msedge --headless --window-size=1200,630 --screenshot=og.png og.svg`.
- The colors are the first lines of `assets/home.css` and `assets/site.css`, and those of the docs
  are in `.github/docs-site/overlay/`.
- `screenshots/` are copies of SpelaionDB's `docs/screenshots/sdb-46/after-plan-tree-*-1400.png`,
  from its newest release (copied by the same workflow), shown on `/db/`.
- `ssh/screenshot-{light,dark}.png` are copies of SpelaionSSH's
  `docs/website/ssh/screenshot-*.png`, from its newest release, copied every day by the workflow
  `Sync SpelaionSSH` (`.github/workflows/sync-spelaionssh.yml`) when they change; run it by hand
  from the Actions tab to copy at once. To run it on your computer:
  `python3 .github/scripts/sync_spelaionssh.py`. SpelaionSSH keeps only those pictures: the text
  of `/ssh/` lives here.

License: Apache-2.0, like SpelaionDB.
