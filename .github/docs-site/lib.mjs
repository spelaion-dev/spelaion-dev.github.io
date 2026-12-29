// Pure helpers of build.mjs: text in, text out, so lib.test.mjs can check them.

/** The newest `vX.Y.Z` of a list of tags, or null. */
export function newestTag(tags) {
  const parts = (t) => t.slice(1).split('.').map(Number);
  return tags
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
    .sort((a, b) => {
      const [x, y] = [parts(a), parts(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
    })[0] ?? null;
}

/**
 * SpelaionSSH's guide shows a picture per theme with <picture>. Astro only optimizes Markdown
 * images, so each becomes two of them, light and dark; spelaion.css shows the theme's one.
 */
export function picturesToMarkdown(md) {
  return md.replace(/<picture>([\s\S]*?)<\/picture>/g, (all, inner) => {
    const dark = /srcset="([^"]+)"/.exec(inner)?.[1];
    const light = /<img[^>]*\ssrc="([^"]+)"/.exec(inner)?.[1];
    const alt = /\salt="([^"]*)"/.exec(inner)?.[1];
    if (!dark || !light || alt === undefined) throw new Error(`a <picture> this script cannot read:\n${all}`);
    const text = alt.replace(/[[\]]/g, '\\$&');
    return `![${text}](${light}) ![${text}](${dark})`;
  });
}

/** Points the guide's links at the pages that move to docs/reference/. */
export function moveLinks(md, names) {
  return md.replace(/\]\((?:\.\.\/)?([a-z-]+)\.md(#[^)]*)?\)/g, (all, name, frag = '') =>
    names.includes(name) ? `](../reference/${name}.md${frag})` : all);
}

/**
 * SpelaionSSH's pages also cite SpelaionDB's decisions ("its ADR-090"). A number with no file here
 * is one of those, and links to SpelaionDB's list; the others are linked by sync-content.mjs.
 */
export function linkForeignAdrs(md, adrFiles) {
  return md.replace(/(?<![\w/[-])ADR-(\d{1,4})(?![\w-])/g, (all, n) =>
    adrFiles.some((f) => f.startsWith(`${n.padStart(4, '0')}-`))
      ? all
      : `[${all}](https://github.com/spelaion-dev/spelaiondb/tree/main/docs/adr)`);
}

/**
 * sync-content.mjs leaves a link as it was when its text has code in it ([`a.md`](a.md)):
 * `resolve` gives the address of each one still pointing at a Markdown file, outside fences.
 */
export function finishLinks(md, resolve) {
  let fence = null;
  return md.split('\n').map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark && mark.startsWith(fence)) fence = null;
    if (mark || fence) return line;
    return line.replace(/\]\(((?![a-z]+:|\/|#)[^)\s]+\.md(?:#[^)\s]*)?)\)/g, (all, dest) => `](${resolve(dest)})`);
  }).join('\n');
}

/**
 * What a link to a Markdown file or folder of an app's docs on GitHub says, without the link: the
 * design records and the specification are for whoever works on the app, and the site keeps its
 * readers here. Links to the code and to the releases stay.
 */
export function unlinkDocs(md) {
  return md.replace(/(?<!!)\[((?:[^[\]]|\[[^\]]*\])*)\]\(https:\/\/github\.com\/spelaion-dev\/[a-z-]+\/(?:blob|tree)\/[^/)\s]+\/docs\/(?:[^)\s]*\.md(?:#[^)\s]*)?|[^).\s]*)\)/g, '$1');
}

/** Drops a `## heading` section (up to the next one). Text without it is returned as it is. */
export function dropSection(md, heading) {
  const lines = md.split('\n');
  const from = lines.indexOf(`## ${heading}`);
  if (from < 0) return md;
  let to = lines.findIndex((l, i) => i > from && /^## /.test(l));
  if (to < 0) to = lines.length;
  lines.splice(from, to - from);
  return lines.join('\n');
}

/** A release page from an annotated tag's message: its first line is only the version's name. */
export function notesFromTag(tag, message, github) {
  const [, ...rest] = message.trim().split('\n');
  const said = rest.join('\n').trim();
  const body = said && said !== message.trim().split('\n')[0] ? said : firstLineNotes(message);
  const link = `The installers and every change are in [the release on GitHub](${github}/releases/tag/${tag}).`;
  return `${body ? `${body}\n\n` : ''}${link}\n`;
}

// "SpelaionSSH v0.2.0: routes and teams" says something; "Release v0.1.0" does not.
function firstLineNotes(message) {
  const line = message.trim().split('\n')[0];
  const said = line.replace(/^(Release|SpelaionSSH)?\s*v?\d+\.\d+\.\d+:?\s*/i, '').trim();
  return said ? said[0].toUpperCase() + said.slice(1).replace(/\.?$/, '.') : '';
}

/** What opens a release's notes, before its first `## ` section, without the frontmatter. */
export function lead(page) {
  return page.replace(/^---\n[\s\S]*?\n---\n/, '').split(/^## /m)[0].trim();
}

/** A page titled with its file's name takes the title of its first heading, wherever it is. */
export function titleFromHeading(page, name) {
  const heading = /^# +(.+)\n+/m.exec(page);
  const fallback = `title: ${JSON.stringify(name)}`;
  if (!heading || !page.includes(`\n${fallback}\n`)) return page;
  const title = heading[1].replaceAll('`', '').trim();
  return page.replace(heading[0], '').replace(fallback, () => `title: ${JSON.stringify(title)}`);
}

/** The guide's pages in the order its README lists them. */
export function readmeOrder(readme) {
  return [...new Set([...readme.matchAll(/^\| \[[^\]]+\]\(([a-z-]+)\.md\)/gm)].map((m) => m[1]))];
}

/** An app's front page, with its links under `base`: they are written for the released docs. */
export const indexAt = (page, id, base) => page.replaceAll(`](/${id}/docs/`, `](${base}/`);

export const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "2026-12-23" -> "23 December 2026" */
export const longDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * A clip of the docs (.github/demo/clips.mjs): its still pictures, one per theme and for phones, and
 * the button assets/clips.js plays it with. `alt` says the way to the option in words.
 */
export function clipFigure(clip, alt) {
  const picture = (theme) => {
    const file = `/clips/${clip}-${theme}`;
    return `<picture class="clip-${theme}"><source media="(max-width: 36rem)" srcset="${file}-phone.webp" width="1080" height="900">`
      + `<img src="${file}.webp" alt="${escapeHtml(alt)}" width="1440" height="882" loading="lazy" decoding="async"></picture>`;
  };
  return `<figure class="clip not-content" data-clip="${clip}" data-pagefind-ignore><div class="clip-view">${picture('dark')}${picture('light')}</div>`
    + '<button type="button" class="clip-play">Play</button></figure>';
}

const isHeading = (line) => /^#{1,6} /.test(line);

/** The lines that are not code: a `# comment` in a fence is no heading. */
function outsideFences(lines) {
  let fence = null;
  return lines.map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark && mark.startsWith(fence)) fence = null;
    return !mark && !fence;
  });
}

/**
 * Puts a page's clips in their sections: `[{ clip, alt, heading?, after?, instead? }]`. `heading` is
 * the section's title as its Markdown writes it; without it, what comes before the first one. The
 * clip goes after the section's first block, or after the paragraph or list item that has the text
 * `after`, or in place of the picture `instead` (its file without the theme). Whatever is not there
 * any more is told in `lost`, and the page goes on without that clip.
 */
export function placeClips(page, clips) {
  const [front] = /^---\n[\s\S]*?\n---\n/.exec(page) ?? [''];
  const lines = page.slice(front.length).split('\n');
  const lost = [];
  // From the last one: two clips after the same block keep their order.
  for (const { clip, alt, heading, after, instead } of [...clips].reverse()) {
    const text = outsideFences(lines);
    const title = (i) => text[i] && isHeading(lines[i]);
    const from = heading ? lines.findIndex((l, i) => title(i) && l.replace(/^#+ /, '').trim() === heading) + 1 : 0;
    if (heading && !from) {
      lost.push(`${clip}: no heading "${heading}"`);
      continue;
    }
    let to = lines.findIndex((l, i) => i >= from && title(i));
    if (to < 0) to = lines.length;
    const find = (test) => lines.findIndex((l, i) => i >= from && i < to && test(l));

    // The copy of docs/guide/images/x-dark.png that the page shows is guide__images__x-dark.png. Its
    // two themes may be on a line each.
    const shows = (l) => /^\s*!\[/.test(l) && ['/', '__'].some((before) => ['dark', 'light'].some((theme) => l.includes(`${before}${instead}-${theme}.`)));
    const picture = instead ? find(shows) : -1;
    if (picture >= 0) {
      let end = picture + 1;
      while (end < to && shows(lines[end])) end++;
      lines.splice(picture, end - picture, clipFigure(clip, alt));
      continue;
    }
    if (instead) lost.push(`${clip}: no picture "${instead}", so it goes after the section's first paragraph`);
    let at = after ? find((l) => l.includes(after)) : -1;
    if (after && at < 0) lost.push(`${clip}: no text "${after}", so it goes after the section's first paragraph`);
    const item = at >= 0 ? /^(\s*)([-*]|\d+\.) +/.exec(lines[at]) : null;
    if (at < 0) at = find((l) => l.trim() !== '');
    if (at < 0) at = from; // A section with no text of its own.
    else {
      const own = item ? new RegExp(`^\\s{0,${item[1].length}}([-*]|\\d+\\.) `) : /^$/;
      do at++; while (at < to && lines[at].trim() !== '' && !own.test(lines[at]));
    }
    lines.splice(at, 0, '', ' '.repeat(item?.[0].length ?? 0) + clipFigure(clip, alt), '');
  }
  return { page: front + lines.join('\n'), lost: lost.reverse() };
}

/** The player and its styles, only in the pages that have clips. */
export function loadClips(page) {
  const head = [
    'head:',
    '  - tag: link',
    '    attrs: { rel: stylesheet, href: /assets/clips.css }',
    '  - tag: script',
    `    attrs: { src: /assets/clips.js, defer: true, onerror: "document.documentElement.classList.add('no-clips')" }`,
  ].join('\n');
  return page.replace(/^(---\n[\s\S]*?\n)---\n/, (all, front) => `${front}${head}\n---\n`);
}
