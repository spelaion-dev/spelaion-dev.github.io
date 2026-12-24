# The docs and "What's new"

`build.mjs` writes `db/docs/`, `ssh/docs/` and `changelog/` from the Markdown that each app's
newest release carries. Never edit those three folders: change the text in the app's repository
(`docs/guide/`, `docs/reference/`, `docs/releases/`; for SpelaionSSH, `docs/guide/`,
`docs/configuration.md`, `docs/team-repository.md` and the message of each release's tag).

The generator is [`spelaiondb-doc`](https://github.com/spelaion-dev/spelaiondb-doc), SpelaionDB's
Starlight site, at the addresses its ADR-115 chose. `overlay/` is copied over a clone of it: this
site's header, colors and theme, and a configuration that builds either app. `index-db.mdx` and
`index-ssh.mdx` are the front page of each app's docs: add a new page of the guide there too.
`changelog.html` is the frame of "What's new", with the header and footer of the home page: change
them there too.

The workflow `Publish docs` runs it every day and commits what changed: a new release, a change of
`spelaiondb-doc` or one of this folder. To build even without any, run it by hand (Actions >
Publish docs > Run workflow) with `force`. On your computer:

```sh
git clone https://github.com/spelaion-dev/spelaiondb /tmp/db
git clone https://github.com/spelaion-dev/spelaionssh /tmp/ssh
git clone https://github.com/spelaion-dev/spelaiondb-doc /tmp/builder
(cd /tmp/builder && npm ci)
node .github/docs-site/build.mjs --db /tmp/db --ssh /tmp/ssh --builder /tmp/builder
node --test .github/docs-site/lib.test.mjs
```

`ONLY=db` or `ONLY=ssh` before the `build.mjs` line builds only that app's docs, to try a change
sooner. Then run it without: only a whole build is one to commit.

A link that leads nowhere fails the build, and the site stays as it was. The guides cite design
records that are only on GitHub: they keep their name and lose the link, so readers stay here.
