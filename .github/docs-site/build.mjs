#!/usr/bin/env node
// Builds the docs of both apps and the "What's new" page into this site, from the Markdown of
// each app's newest release, and SpelaionDB's unreleased docs, from its `dev` branch:
//
//   node .github/docs-site/build.mjs --db <spelaiondb clone> --ssh <spelaionssh clone> \
//     --builder <spelaiondb-doc clone, after npm ci> [--check]
//
// With ONLY=db, ONLY=next or ONLY=ssh it builds only those docs, to try things: the site is not
// complete.
//
// The Starlight site and the script that brings the content in are spelaion-dev/spelaiondb-doc's
// (ADR-114 of spelaiondb). `overlay/` is copied over that clone to give it this site's look and
// to let it build SpelaionSSH's docs too, so use a clone that is only for this.
//
// It writes db/docs/ (with the unreleased docs in db/docs/next/, ADR-115 of spelaiondb), ssh/docs/
// and changelog/, which are never edited by hand, and
// .github/docs-site/built.json, what they were built from. --check only says (exit 0 or 10)
// whether that is still current.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  dropSection, escapeHtml, indexAt, finishLinks, lead, linkForeignAdrs, loadClips, longDate, moveLinks, newestTag, notesFromTag, picturesToMarkdown, placeClips, readmeOrder, titleFromHeading, unlinkDocs,
} from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '../..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i < 0 || !args[i + 1]) throw new Error(`${name} <folder> is missing`);
  return path.resolve(args[i + 1]);
};
const builder = opt('--builder');
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const run = (cmd, a, env = {}) => execFileSync(cmd, a, { cwd: builder, stdio: 'inherit', env: { ...process.env, ...env } });

const apps = [
  { id: 'db', name: 'SpelaionDB', clone: opt('--db'), github: 'https://github.com/spelaion-dev/spelaiondb' },
  { id: 'ssh', name: 'SpelaionSSH', clone: opt('--ssh'), github: 'https://github.com/spelaion-dev/spelaionssh' },
];
for (const app of apps) {
  app.tag = newestTag(git(app.clone, 'tag', '--list', 'v*').split('\n'));
  if (!app.tag) throw new Error(`${app.clone} has no v* tag: clone it with its tags`);
  Object.assign(app, { ref: app.tag, source: app.tag, base: `/${app.id}/docs` });
}
// What the next release of SpelaionDB will say. Its links to GitHub go to the branch.
const next = { ...apps[0], next: true, ref: 'dev', source: 'origin/dev', base: '/db/docs/next' };

/** What `dev` has in the folders the site publishes: a commit that only changes code is not new. */
function nextContent() {
  const folders = ['guide', 'reference', 'releases'].map((d) => `${next.source}:docs/${d}`);
  return createHash('sha256').update(git(next.clone, 'rev-parse', ...folders)).digest('hex').slice(0, 16);
}

// What this build is made of. The builder's commit counts, so its fixes reach the site.
const hash = createHash('sha256');
for (const f of fs.readdirSync(here, { recursive: true }).map(String).sort()) {
  const file = path.join(here, f);
  if (f === 'built.json' || f === 'README.md' || !fs.statSync(file).isFile()) continue;
  hash.update(f.replaceAll('\\', '/')).update('\0').update(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
}
const stamp = {
  db: apps[0].tag, ssh: apps[1].tag, next: nextContent(), builder: git(builder, 'rev-parse', 'HEAD'), overlay: hash.digest('hex').slice(0, 16),
};
const stampFile = path.join(here, 'built.json');
const now = fs.existsSync(stampFile) ? JSON.parse(fs.readFileSync(stampFile, 'utf8')) : {};
if (args.includes('--check')) {
  const current = Object.keys(stamp).every((k) => stamp[k] === now[k]);
  console.log(current ? 'The docs are current.' : `To build: ${JSON.stringify(stamp)}`);
  process.exit(current ? 0 : 10);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-site-'));
fs.cpSync(path.join(here, 'overlay'), builder, { recursive: true });

/** Unpacks an app's release into a folder of its own, laid out as spelaiondb's docs are. */
function stage(app) {
  const dir = path.join(tmp, app.next ? 'next' : app.id);
  fs.mkdirSync(dir);
  const tar = `${dir}.tar`;
  git(app.clone, 'archive', '--output', tar, app.source);
  execFileSync('tar', ['-xf', tar, '-C', dir]);
  if (app.id === 'ssh') stageSsh(app, path.join(dir, 'docs'));
  return dir;
}

function stageSsh(app, docs) {
  const edit = (file, change) => fs.writeFileSync(file, change(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')));
  const reference = ['configuration', 'team-repository'];
  const guide = path.join(docs, 'guide');
  const adrs = fs.readdirSync(path.join(docs, 'adr'));
  for (const f of fs.readdirSync(guide).filter((n) => n.endsWith('.md'))) {
    edit(path.join(guide, f), (md) => linkForeignAdrs(moveLinks(picturesToMarkdown(md), reference), adrs));
  }
  // For whoever changes the guide, and not true of a release's docs.
  edit(path.join(guide, 'README.md'), (md) =>
    dropSection(md, 'The screenshots').replace(/ It describes the app as it is on the\s+`dev` branch, which may be ahead of the latest release\./, ''));
  app.order = readmeOrder(fs.readFileSync(path.join(guide, 'README.md'), 'utf8'));

  fs.mkdirSync(path.join(docs, 'reference'));
  for (const name of reference) {
    fs.renameSync(path.join(docs, `${name}.md`), path.join(docs, 'reference', `${name}.md`));
    edit(path.join(docs, 'reference', `${name}.md`), (md) => linkForeignAdrs(md.replaceAll('](guide/', '](../guide/'), adrs));
  }
  fs.writeFileSync(path.join(docs, 'reference/README.md'), [
    '# Reference', '', '| Page | What it covers |', '| --- | --- |',
    '| [Configuration files](configuration.md) | Every file SpelaionSSH reads, field by field |',
    "| [A team's repository](team-repository.md) | Sharing connections through git, from an empty repository to a second person connecting |", '',
  ].join('\n'));

  // SpelaionSSH writes its notes in each release's annotated tag.
  fs.mkdirSync(path.join(docs, 'releases'));
  for (const tag of git(app.clone, 'tag', '--list', 'v*').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t))) {
    const message = git(app.clone, 'tag', '--list', '--format=%(contents)', tag);
    fs.writeFileSync(path.join(docs, 'releases', `${tag}.md`), notesFromTag(tag, message, app.github));
  }
}

const markdown = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.mdx?$/.test(f)).map((f) => path.join(dir, f));
const { micromark } = await import(pathToFileURL(path.join(builder, 'node_modules/micromark/index.js')));
const { resolveLink } = await import(pathToFileURL(path.join(builder, 'scripts/lib.mjs')));
const entries = [];

function build(app) {
  const { base } = app;
  const content = path.join(builder, 'src/content/docs');
  // spelaiondb-doc's script links code and ADRs to spelaiondb on GitHub: a ref of our own marks
  // the links it writes, to point them at this app's repository.
  const mark = `ref-of-${app.id}`;
  const source = stage(app);
  run('node', ['scripts/sync-content.mjs', source, '--ref', mark, '--base', base, ...(app.id === 'db' ? ['--pictures-from', app.tag] : [])]);
  fs.writeFileSync(path.join(content, 'index.mdx'), indexAt(fs.readFileSync(path.join(here, `index-${app.id}.mdx`), 'utf8'), app.id, base));
  for (const file of markdown(content)) {
    const page = path.relative(content, file).replaceAll('\\', '/').replace(/(^|\/)index\.md$/, '$1README.md');
    const exists = (p) => fs.statSync(path.join(source, p), { throwIfNoEntry: false })?.isDirectory() ? 'dir' : fs.existsSync(path.join(source, p)) ? 'file' : null;
    const md = finishLinks(fs.readFileSync(file, 'utf8'), (dest) => resolveLink(dest, `docs/${page}`, { base, ref: mark, exists }));
    fs.writeFileSync(file, unlinkDocs(md.replace(new RegExp(`https://github\\.com/spelaion-dev/spelaiondb/(blob|tree)/${mark}/`, 'g'), `${app.github}/$1/${app.ref}/`)));
  }

  // A text of sync-content.mjs that only knows SpelaionDB, and the titles it does not find: a
  // generated page opens with a comment, not with its heading.
  const index = path.join(content, 'releases/index.md');
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace('each release of SpelaionDB changed', `each release of ${app.name} changed`));
  for (const file of markdown(path.join(content, 'reference'))) {
    fs.writeFileSync(file, titleFromHeading(fs.readFileSync(file, 'utf8'), path.basename(file, '.md')));
  }

  // The clips that show where each option is. One whose place is gone is left out and told, so a
  // renamed heading does not stop the site.
  const clips = JSON.parse(fs.readFileSync(path.join(here, `clips-${app.id}.json`), 'utf8'));
  const ready = clips.filter(({ clip }) => fs.existsSync(path.join(site, 'clips', app.id, `${clip}.json`)));
  const lost = clips.filter((c) => !ready.includes(c)).map(({ clip }) => `${app.id}/${clip}: clips/${app.id}/${clip}.json is not there`);
  for (const [name, here] of Map.groupBy(ready, (c) => c.page)) {
    const file = path.join(content, `${name}.md`);
    if (!fs.existsSync(file)) {
      lost.push(...here.map(({ clip }) => `${app.id}/${clip}: no page ${name}`));
      continue;
    }
    const placed = placeClips(fs.readFileSync(file, 'utf8'), here.map((c) => ({ ...c, clip: `${app.id}/${c.clip}` })));
    fs.writeFileSync(file, loadClips(placed.page));
    lost.push(...placed.lost);
  }
  // The clips are of the newest release: in the unreleased docs, one without a place is no mistake.
  if (!app.next) for (const text of lost) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning title=A clip lost its place::' : 'A clip lost its place: '}${text} (.github/docs-site/clips-${app.id}.json)`);

  // What's new lists the releases, not what is still to come.
  for (const f of app.next ? [] : fs.readdirSync(path.join(content, 'releases')).filter((n) => /^v.*\.md$/.test(n))) {
    const tag = f.slice(0, -3);
    entries.push({
      app, tag, version: tag.slice(1), url: `${base}/releases/${tag}/`,
      date: git(app.clone, 'tag', '--list', '--format=%(creatordate:short)', tag),
      // The page links to the release's notes already: no need of the tag's link to GitHub here.
      html: micromark(lead(fs.readFileSync(path.join(content, 'releases', f), 'utf8')).split('The installers and every change are in ')[0]),
    });
  }

  for (const d of ['dist', '.astro']) fs.rmSync(path.join(builder, d), { recursive: true, force: true });
  run('node', ['node_modules/astro/bin/astro.mjs', 'build'], { DOCS_APP: app.id, DOCS_BASE: base, DOCS_ORDER: (app.order ?? []).join(','), ASTRO_TELEMETRY_DISABLED: '1' });
  const out = path.join(site, base);
  // The unreleased docs are inside the others' folder, and have a build of their own.
  for (const f of fs.existsSync(out) ? fs.readdirSync(out) : []) {
    if (app.next || f !== 'next') fs.rmSync(path.join(out, f), { recursive: true, force: true });
  }
  fs.cpSync(path.join(builder, 'dist'), out, { recursive: true });
}

for (const app of apps.filter((a) => !process.env.ONLY || a.id === process.env.ONLY)) build(app);

// `dev` may be broken for a while, with a link to a page that is not there yet. That must not stop
// a release's docs: the site keeps the unreleased docs it has, and the next run tries again.
if (!process.env.ONLY || process.env.ONLY === 'next') {
  try {
    build(next);
  } catch (e) {
    if (process.env.ONLY) throw e;
    stamp.next = now.next;
    console.warn(`${process.env.GITHUB_ACTIONS ? '::warning title=The unreleased docs were not built::' : 'The unreleased docs were not built: '}${e.message}`);
  }
}

if (process.env.ONLY) process.exit(0);
// What's new: every release of both apps, newest first, in the look of the home page.
const byVersion = (a, b) => (newestTag([a.tag, b.tag]) === a.tag ? -1 : 1);
entries.sort((a, b) => b.date.localeCompare(a.date) || a.app.id.localeCompare(b.app.id) || byVersion(a, b));
const items = entries.map((e) => `        <article class="entry" id="${e.app.id}-${e.version}" data-app="${e.app.id}">
          <div class="entry-when">
            <img src="/logos/spelaion${e.app.id}-dark.svg" alt="" width="40" height="40">
            <time datetime="${e.date}">${longDate(e.date)}</time>
          </div>
          <div class="entry-what">
            <h2><a href="${e.url}">${escapeHtml(`${e.app.name} ${e.version}`)}</a></h2>
            ${e.html}
            <p class="entry-more"><a href="${e.url}" aria-label="Release notes of ${escapeHtml(`${e.app.name} ${e.version}`)}">Release notes</a></p>
          </div>
        </article>`).join('\n');
fs.mkdirSync(path.join(site, 'changelog'), { recursive: true });
fs.writeFileSync(path.join(site, 'changelog/index.html'),
  fs.readFileSync(path.join(here, 'changelog.html'), 'utf8').replace('<!-- entries -->', () => items.trimStart()));

fs.writeFileSync(stampFile, `${JSON.stringify(stamp, null, 2)}\n`);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Built the docs of SpelaionDB ${apps[0].tag} and SpelaionSSH ${apps[1].tag}, and ${entries.length} releases in changelog/.`);
