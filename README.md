# spelaion.dev

The website of [Spelaion](https://spelaion.dev): a page about
[SpelaionDB](https://github.com/spelaion-dev/spelaiondb), with download links for its latest
release, a page about [SpelaionSSH](https://github.com/spelaion-dev/spelaionssh) at `/ssh/`,
and the JSON schemas of SpelaionDB's configuration files.

- Plain HTML and CSS, no build step, served by GitHub Pages at `spelaion.dev` (`CNAME`). To see
  it on your computer: `python3 -m http.server` in this folder.
- The download links ask GitHub's API for the latest release (of SpelaionDB on the home page, of
  SpelaionSSH on `/ssh/`): the main button offers the
  installer for the visitor's system and the Install section links every installer. Without
  JavaScript they open the latest release's page.
- `schema/db/*.schema.json` are copies of SpelaionDB's `schema/` folder in its newest release,
  published at `https://spelaion.dev/schema/db/`, the URL its configuration files name.
  `schema/db/<version>/` keeps the schemas of every release. Each copy has `$id` set to its own
  URL. The workflow `Sync SpelaionDB` (`.github/workflows/sync-spelaiondb.yml`) copies them every
  day, and the screenshots below, when there is a new release; run it by hand from the Actions
  tab to copy at once, or to copy a version again. To run it on your computer:
  `python3 .github/scripts/sync_spelaiondb.py`.
- `robots.txt` lets every crawler in and points to `sitemap.xml`, which lists the one page. Update
  its `<lastmod>` when `index.html` changes, and add a `<url>` for any new page.

## Brand

The logos and colors come from [`spelaion-dev/brand`](https://github.com/spelaion-dev/brand).
Change a logo there first, then copy it here.

- `logos/*.svg` are copies of that repository's `logos/` files, and `icon.svg` is a copy of
  `logos/spelaion-light.svg`. The page shows the light tile on its light theme and the dark tile
  on its dark one.
- `favicon.png` (64px) and `icon-256.png` are `icon.svg` rendered with
  `rsvg-convert -w 64 -h 64 icon.svg -o favicon.png`. `apple-touch-icon.png` (180px) is the same
  mark on a limestone square with no margin, because iOS cuts the corners itself.
- `og.png` is the card shown when the site is shared: `rsvg-convert og.svg -o og.png`.
- The colors are the first lines of the `<style>` of `index.html`, `ssh/index.html` and
  `404.html`. `ssh/index.html` carries a copy of the home page's styles: change both.
- `screenshots/` are copies of SpelaionDB's `docs/screenshots/sdb-46/after-plan-tree-*-1400.png`,
  from its newest release (copied by the same workflow).

License: Apache-2.0, like SpelaionDB.
