// Replaces spelaiondb-doc's configuration in build.mjs's clone: the same Starlight site, for
// either app (DOCS_APP), with spelaion.dev's look.
import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { guideSidebar } from './scripts/sidebar.mjs';
import { codeThemes } from './code-themes.mjs';

const app = process.env.DOCS_APP;
const name = { db: 'SpelaionDB', ssh: 'SpelaionSSH' }[app];
if (!name) throw new Error('DOCS_APP must be db or ssh');
// The docs of `dev` are at /db/docs/next. Banner says so on every page.
const base = process.env.DOCS_BASE || `/${app}/docs`;
const unreleased = base.endsWith('/next');
const pages = readdirSync('src/content/docs/guide').filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));

// SpelaionDB's groups are in spelaiondb-doc. SpelaionSSH's guide is one short list, in its
// README's order; a page the README does not name goes last, so none disappears.
const order = (process.env.DOCS_ORDER || '').split(',').filter((p) => pages.includes(p));
const rest = pages.filter((p) => p !== 'index' && !order.includes(p)).sort();
const guide = app === 'db'
  ? guideSidebar(pages)
  : [{ slug: 'guide' }, ...[...order, ...rest].map((p) => ({ slug: `guide/${p}` }))];

// A page that no group names yet joins the group of its first word (editor-notebooks: Running SQL,
// whose first page is editor) instead of "More".
const more = guide.find((g) => g.label === 'More');
if (more) {
  more.items = more.items.filter((page) => {
    const group = guide.find((g) => g !== more && g.items && page.slug.startsWith(`${g.items[0].slug}-`));
    group?.items.push(page);
    return !group;
  });
  if (!more.items.length) guide.splice(guide.indexOf(more), 1);
}

const meta = (property, content) => ({ tag: 'meta', attrs: { property, content } });

export default defineConfig({
  site: 'https://spelaion.dev',
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: `${name} docs`,
      customCss: ['./src/styles/pictures.css', './src/styles/spelaion.css'],
      components: {
        Banner: './src/components/Banner.astro',
        SiteTitle: './src/components/SiteTitle.astro',
        SocialIcons: './src/components/SiteLinks.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
      },
      expressiveCode: {
        themes: codeThemes,
        styleOverrides: { borderRadius: '10px', borderColor: 'var(--sl-color-hairline)', frames: { shadowColor: 'transparent' } },
      },
      // The site has its own 404 page, at its root.
      disable404Route: true,
      head: [
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
        meta('og:image', `https://spelaion.dev/og-${app}.png`),
        meta('og:image:width', '1200'),
        meta('og:image:height', '630'),
        // Search engines send people to the released docs, not to both.
        ...(unreleased ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : []),
      ],
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: 'Guide', items: guide },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
        { label: 'Releases', collapsed: true, items: [{ autogenerate: { directory: 'releases' } }] },
      ],
    }),
  ],
});
