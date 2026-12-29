import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clipFigure, dropSection, finishLinks, indexAt, lead, linkForeignAdrs, loadClips, moveLinks, newestTag, notesFromTag, picturesToMarkdown, placeClips, readmeOrder, titleFromHeading, unlinkDocs,
} from './lib.mjs';

test('the newest tag is by number, and other tags do not count', () => {
  assert.equal(newestTag(['v0.9.1', 'v0.11.0', 'v0.10.0', 'v1.0.0-rc.1', 'plugin-sdk-v0.6.0']), 'v0.11.0');
  assert.equal(newestTag(['latest']), null);
});

test('the front page of the unreleased docs links to its own pages', () => {
  const page = '- [A](/db/docs/guide/a/)\n- [B](/ssh/docs/)';
  assert.equal(indexAt(page, 'db', '/db/docs/next'), '- [A](/db/docs/next/guide/a/)\n- [B](/ssh/docs/)');
  assert.equal(indexAt(page, 'db', '/db/docs'), page);
});

test('a <picture> becomes an image per theme', () => {
  const md = 'a\n<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="images/x-dark.png">\n  <img src="images/x-light.png" alt="An [X]" width="1280">\n</picture>\nb';
  assert.equal(picturesToMarkdown(md), 'a\n![An \\[X\\]](images/x-light.png) ![An \\[X\\]](images/x-dark.png)\nb');
  assert.throws(() => picturesToMarkdown('<picture><img src="x.png"></picture>'));
});

test('only the moved pages change their links', () => {
  assert.equal(
    moveLinks('[a](../configuration.md#hosts) [b](files.md) [c](../product-spec.md)', ['configuration']),
    '[a](../reference/configuration.md#hosts) [b](files.md) [c](../product-spec.md)',
  );
});

test('a section is dropped up to the next one', () => {
  assert.equal(dropSection('# T\n## A\nx\n## B\ny', 'A'), '# T\n## B\ny');
  assert.equal(dropSection('# T\n## A\nx', 'Z'), '# T\n## A\nx');
});

test('notes from a tag: its message, or what its title says', () => {
  const notes = (m) => notesFromTag('v0.2.0', m, 'https://g').split('\n\nThe installers')[0];
  assert.equal(notes('SpelaionSSH 0.2.0\n\nWhat changed.'), 'What changed.');
  assert.equal(notes('SpelaionSSH v0.2.0: routes and teams'), 'Routes and teams.');
  assert.equal(notes('A first candidate: files.'), 'A first candidate: files.');
  assert.match(notesFromTag('v0.1.0', 'Release v0.1.0', 'https://g'), /^The installers/);
  assert.match(notesFromTag('v0.1.0', 'Release v0.1.0\n\nRelease v0.1.0', 'https://g'), /^The installers/);
});

test('the lead ends at the first section', () => {
  assert.equal(lead('---\ntitle: "x"\n---\nHello\nthere.\n\n## More\ntext'), 'Hello\nthere.');
});

test('the order of the guide is its README table', () => {
  assert.deepEqual(readmeOrder('| Page | What |\n| --- | --- |\n| [B](b.md) | see [A](a.md) |\n| [A](a.md) | x |'), ['b', 'a']);
});

test("a decision that is not here is SpelaionDB's", () => {
  const files = ['0014-team-folders.md'];
  assert.equal(linkForeignAdrs('(ADR-014)', files), '(ADR-014)');
  assert.equal(linkForeignAdrs('its ADR-090.', files), 'its [ADR-090](https://github.com/spelaion-dev/spelaiondb/tree/main/docs/adr).');
});

test('links left in Markdown are resolved, but not in code blocks', () => {
  const md = '[`a.md`](a.md#x) [b](https://x.dev/b.md) [c](/db/c.md)\n```\n[a](a.md)\n```\n[the `d`](../d.md)';
  assert.equal(finishLinks(md, (d) => `<${d}>`), '[`a.md`](<a.md#x>) [b](https://x.dev/b.md) [c](/db/c.md)\n```\n[a](a.md)\n```\n[the `d`](<../d.md>)');
});

test("a link to an app's docs on GitHub is only its text", () => {
  const g = 'https://github.com/spelaion-dev/spelaiondb';
  assert.equal(unlinkDocs(`(see [ADR-090](${g}/tree/main/docs/adr), [\`../spec.md\`](${g}/blob/v1.0.0/docs/spec.md#a))`), '(see ADR-090, `../spec.md`)');
  const code = `[a](${g}/blob/v1.0.0/crates/a/README.md) [b](${g}/releases/tag/v1.0.0) ![c](${g}/blob/v1.0.0/docs/c.png)`;
  assert.equal(unlinkDocs(code), code);
});

test('a page without a title takes its heading', () => {
  assert.equal(titleFromHeading('---\ntitle: "cli"\n---\n<!-- made -->\n\n# The `x` command\n\ntext', 'cli'), '---\ntitle: "The x command"\n---\n<!-- made -->\n\ntext');
  const good = '---\ntitle: "Settings"\n---\ntext\n# not a title\n';
  assert.equal(titleFromHeading(good, 'settings'), good);
});

test('a clip goes after the first block of its section, or after the text it names', () => {
  const figure = (name) => clipFigure(`db/${name}`, 'Way');
  const page = '---\ntitle: "T"\n---\nIntro\nof two lines.\n\n```sh\n## A\n```\n\n## A\n\nFirst.\n\nSecond.\n\n- **One** is\n  long.\n- **Two**\n\n## B\n';
  const place = (clip) => placeClips(page, [{ clip: 'db/x', alt: 'Way', ...clip }]);
  assert.match(place({}).page, new RegExp(`of two lines\\.\n\n${RegExp.escape(figure('x'))}\n\n\n\`\`\``));
  assert.ok(place({ heading: 'A' }).page.includes(`First.\n\n${figure('x')}\n\n\nSecond.`));
  assert.ok(place({ heading: 'A', after: 'Second' }).page.includes(`Second.\n\n${figure('x')}\n`));
  assert.ok(place({ heading: 'A', after: '**One**' }).page.includes(`  long.\n\n  ${figure('x')}\n\n- **Two**`));
  assert.ok(place({ heading: 'B' }).page.includes(`## B\n\n${figure('x')}`));
  assert.deepEqual(place({ heading: 'A', after: '**One**' }).lost, []);
});

test('two clips after the same block keep their order', () => {
  const { page } = placeClips('## A\n\ntext\n', [{ clip: 'db/x', alt: '', heading: 'A' }, { clip: 'db/y', alt: '', heading: 'A' }]);
  assert.ok(page.indexOf('db/x') < page.indexOf('db/y'));
});

test('a clip takes the place of the picture of the same thing', () => {
  // As the guide writes it, and as the page has it.
  for (const file of ['images/settings', '../../../assets/docs/guide__images__settings']) {
    for (const between of [' ', '\n']) {
      const md = `Intro.\n\n![S](${file}-light.png)${between}![S](${file}-dark.png)\n\n## A\n`;
      const { page, lost } = placeClips(md, [{ clip: 'ssh/x', alt: 'Way', instead: 'settings' }]);
      assert.equal(page, `Intro.\n\n${clipFigure('ssh/x', 'Way')}\n\n## A\n`);
      assert.deepEqual(lost, []);
    }
  }
});

test('a clip whose place is gone is told, and the page goes on without it', () => {
  const gone = placeClips('## A\n\ntext\n', [{ clip: 'db/x', alt: '', heading: 'Z' }]);
  assert.equal(gone.page, '## A\n\ntext\n');
  assert.deepEqual(gone.lost, ['db/x: no heading "Z"']);
  const moved = placeClips('## A\n\ntext\n', [{ clip: 'db/x', alt: '', heading: 'A', after: 'nothing' }]);
  assert.ok(moved.page.includes('data-clip="db/x"'));
  assert.equal(moved.lost.length, 1);
});

test('a page with clips loads their player', () => {
  const page = loadClips('---\ntitle: "T"\n---\ntext\n');
  assert.match(page, /^---\ntitle: "T"\nhead:\n[\s\S]*clips\.js[\s\S]*\n---\ntext\n$/);
});
