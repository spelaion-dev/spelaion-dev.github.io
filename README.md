# spelaion.dev

The website of [Spelaion](https://spelaion.dev): a home page that shows its apps,
[SpelaionDB](https://github.com/spelaion-dev/spelaiondb) at `/db/` and
[SpelaionSSH](https://github.com/spelaion-dev/spelaionssh) at `/ssh/`, each with download links
for its latest release, and the JSON schemas of SpelaionDB's configuration files.

- Plain HTML and CSS, with no build step except for the docs (below), served by GitHub Pages at `spelaion.dev` (`CNAME`). To see
  it on your computer: `python3 -m http.server` in this folder.
- Every page uses `assets/site.css`, the site's one stylesheet, `assets/theme.js` and
  `assets/download.js`. The
  look follows the apps' own UI guidelines (`docs/ui-guidelines.md` in each app's repository):
  the system font, two weights, small corners, neutral surfaces and the lamp's amber as the one
  accent. Each page opens in the "cave", an ink band that stays dark in both themes.
- The route drawn on the home page is there twice in `index.html`: across for wide screens
  (`route-wide`) and straight down for phones (`route-deep`), where the wide one would be too
  small to read. Change both together.
- `assets/download.js` asks GitHub's API for each app's latest release: a download button
  (`data-download="db"` or `"ssh"`) offers the installer for the visitor's system, an Install
  link (`data-app` and `data-asset`, a pattern of the file's name) points at its file, and a
  `data-release` line shows the version, and a `data-version` keeps the one in a sentence of
  `/ssh/` up to date. Without JavaScript they open the latest release's page.
  The patterns of each app's files are at the top of the script.
- `assets/theme.js`, loaded in each page's `<head>`, keeps the theme the visitor picks in the
  header (System, Light or Dark) in `localStorage`. The colors in `assets/site.css` are
  `light-dark()` pairs that follow `color-scheme`, which `data-theme` on `<html>` sets; the
  script also points each `<picture>`'s theme-dependent `<source>` at the chosen theme.
- `schema/db/*.schema.json` are copies of SpelaionDB's `schema/` folder in its newest release,
  published at `https://spelaion.dev/schema/db/`, the URL its configuration files name.
  `schema/db/<version>/` keeps the schemas of every release. Each copy has `$id` set to its own
  URL. The workflow `Sync SpelaionDB` (`.github/workflows/sync-spelaiondb.yml`) copies them every
  day, and the screenshots below, when there is a new release; run it by hand from the Actions
  tab to copy at once, or to copy a version again. To run it on your computer:
  `python3 .github/scripts/sync_spelaiondb.py`.
- `/db/docs/`, `/ssh/docs/` and `/changelog/` are the documentation of each app and the releases
  of both, generated from the Markdown in the apps' repositories by the workflow `Publish docs`
  (`.github/workflows/docs.yml`), every day when there is something new. They are never edited
  here: see [`.github/docs-site/README.md`](.github/docs-site/README.md).
- `robots.txt` lets every crawler in and points to `sitemap.xml`, which lists the pages, and to
  the docs' own sitemaps, which are generated. Update a page's `<lastmod>` when it changes, and
  add a `<url>` for any new page.

## Brand

The logos and colors come from [`spelaion-dev/brand`](https://github.com/spelaion-dev/brand).
Change a logo there first, then copy it here.

- `logos/*.svg` are copies of that repository's `logos/` files, and `icon.svg` is a copy of
  `logos/spelaion-light.svg`. The page shows the light tile on its light theme and the dark tile
  on its dark one.
- `favicon.png` (64px) and `icon-256.png` are `icon.svg` rendered with
  `rsvg-convert -w 64 -h 64 icon.svg -o favicon.png`. `apple-touch-icon.png` (180px) is the same
  mark on a limestone square with no margin, because iOS cuts the corners itself.
- `og.png` is the card shown when the home page is shared, and `og-db.png` and `og-ssh.png` those
  of `/db/` and `/ssh/`. Each is its `.svg` rendered at 1200×630: `rsvg-convert og.svg -o og.png`,
  or with a browser, as in `msedge --headless --window-size=1200,630 --screenshot=og.png og.svg`.
- The colors are the first lines of `assets/site.css`.
- `screenshots/` are copies of SpelaionDB's `docs/screenshots/sdb-46/after-plan-tree-*-1400.png`,
  from its newest release (copied by the same workflow), shown on the home page and `/db/`.
- `ssh/screenshot-{light,dark}.png` are copies of SpelaionSSH's
  `docs/website/ssh/screenshot-*.png`, from its newest release, copied every day by the workflow
  `Sync SpelaionSSH` (`.github/workflows/sync-spelaionssh.yml`) when they change; run it by hand
  from the Actions tab to copy at once. To run it on your computer:
  `python3 .github/scripts/sync_spelaionssh.py`. SpelaionSSH keeps only those pictures: the text
  of `/ssh/` lives here.

License: Apache-2.0, like SpelaionDB.
