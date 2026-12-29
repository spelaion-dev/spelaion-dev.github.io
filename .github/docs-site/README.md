# The docs and "What's new"

`build.mjs` writes `db/docs/`, `ssh/docs/` and `changelog/` from the Markdown that each app's
newest release carries, and `db/docs/next/` from SpelaionDB's `dev` branch: what its next release
will say, with a note on every page and out of search engines. Never edit those three folders: change the text in the app's repository
(`docs/guide/`, `docs/reference/`, `docs/releases/`; for SpelaionSSH, `docs/guide/`,
`docs/configuration.md`, `docs/team-repository.md` and the message of each release's tag).

The generator is [`spelaiondb-doc`](https://github.com/spelaion-dev/spelaiondb-doc), SpelaionDB's
Starlight site, at the addresses its ADR-115 chose. `overlay/` is copied over a clone of it: this
site's header, colors and theme, and a configuration that builds either app. `index-db.mdx` and
`index-ssh.mdx` are the front page of each app's docs: add a new page of the guide there too.
`changelog.html` is the frame of "What's new", with the header and footer of the home page: change
them there too.

The workflow `Publish docs` runs it every day and commits what changed: a new release, a change of
SpelaionDB's docs in `dev`, of `spelaiondb-doc` or of this folder. If `dev` does not build, the site
keeps the unreleased docs it has and the run says so, with a warning. To build even without any, run it by hand (Actions >
Publish docs > Run workflow) with `force`. On your computer:

```sh
git clone https://github.com/spelaion-dev/spelaiondb /tmp/db
git clone https://github.com/spelaion-dev/spelaionssh /tmp/ssh
git clone https://github.com/spelaion-dev/spelaiondb-doc /tmp/builder
(cd /tmp/builder && npm ci)
node .github/docs-site/build.mjs --db /tmp/db --ssh /tmp/ssh --builder /tmp/builder
node --test .github/docs-site/lib.test.mjs
```

`ONLY=db`, `ONLY=next` or `ONLY=ssh` before the `build.mjs` line builds only those docs, to try a
change sooner. Then run it without: only a whole build is one to commit.

## The clips

`clips-db.json` and `clips-ssh.json` say where each app's clips go, in the order of the guide. The
guides themselves are not changed for them. Of each clip:

- `page`: the page, as in `guide/explorer`.
- `heading`: the title of its section, as the Markdown writes it. Without it, the clip goes before
  the first one. It goes after the section's first paragraph, unless one of these is there:
  - `after`: some text of the paragraph or the list item it goes after.
  - `instead`: the picture it takes the place of, without its theme: `settings` is
    `images/settings-dark.png` and `images/settings-light.png`.
- `clip`: its name in `clips/<app>/`.
- `alt`: the way to the option in words, for who does not see it. Say where it is, not what the
  picture looks like.

If a page, a heading or a recording is no longer there, the docs are published without that clip and
the build says so, with a warning in the run of `Publish docs`. How to record one is in
[`.github/demo/README.md`](../demo/README.md#the-clips-of-the-docs).

## Links

A link that leads nowhere fails the build, and the site stays as it was. The guides cite design
records that are only on GitHub: they keep their name and lose the link, so readers stay here.
