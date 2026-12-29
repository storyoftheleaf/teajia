/**
 * Every search page whose words live in the code: the Wisdom Base, the
 * published stories, the plain pages, and each tea's composed entry. Run by
 * the build only when SEARCH_OPEN is on (scripts/search-open-plugin.mjs);
 * nothing in the site imports it.
 */
import '../wisdom/reference/wisdomDataEager';
import { CULTIVARS } from '../wisdom/cultivars';
import { REGIONS } from '../wisdom/regions';
import { MARKS, PRODUCERS, STYLES } from '../wisdom/producers';
import { NAMED_TEAS } from '../wisdom/namedTeas';
import { GENERATED_CLAIMS } from '../wisdom/reference/generatedClaims';
import { GENERATED_ENTRIES } from '../wisdom/reference/generatedEntries';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../wisdom/reference/generatedPages';
import { entryLinkFor, entrySegments, type ComposedEntry } from '../wisdom/reference/composedEntry';
import { wisdomPageHref } from '../wisdom/reference/pageHref';
import type { PublicTeaReferencePage } from '../wisdom/reference/types';
import STORIES from '../wisdom/stories/cultivars.json';
import { ARTICLE_LIVE } from '../pages/read/articleLive';
import { porcelainAndTea } from '../pages/read/conversation/pieces/porcelainAndTea';
import { allBlocks, plain, type ConversationSpec } from '../pages/read/conversation/spec';
import { breadcrumb, escapeHtml, firstWords, paragraph, SEARCH_FILES, SEARCH_SITE, type SearchLink, type SearchPage } from './searchPage';

/** Stories told as a conversation, whose words are data. A new one is added here. */
const CONVERSATIONS: readonly ConversationSpec[] = [porcelainAndTea];

const SECTIONS = {
  cultivar: { name: 'The Tea Plants', path: '/wisdom/cultivars', node: 'cultivar', thing: 'Taxon', mark: 'taxon' },
  region: { name: 'Growing Regions', path: '/wisdom/regions', node: 'region', thing: 'Place', mark: 'place' },
  producer: { name: 'Producers', path: '/wisdom/producers', node: 'producer', thing: 'Organization', mark: 'org' },
  mark: { name: 'Marks', path: '/wisdom/marks', node: 'mark', thing: 'Thing', mark: 'mark' },
  style: { name: 'Styles', path: '/wisdom/styles', node: 'style', thing: 'Thing', mark: 'style' },
  named: { name: 'Named Teas', path: '/wisdom/named', node: 'named_tea', thing: 'Thing', mark: 'tea' },
  type: { name: 'Tea Types', path: '/wisdom/types', node: null, thing: 'Thing', mark: 'type' },
  family: { name: 'Tea Types', path: '/wisdom/types', node: null, thing: 'Thing', mark: 'family' },
  grade: { name: 'Grades and marks', path: '/wisdom/types', node: null, thing: 'Thing', mark: 'grade' },
} as const;
type Section = keyof typeof SECTIONS;

interface Entry {
  section: Section;
  id: string;
  name: string;
  chineseName?: string | null;
  altNames?: readonly string[];
  facts: [string, string | number | null | undefined][];
  texts: (string | null | undefined)[];
}

// A field the record leaves empty was exported as "" or a pair of quotes.
const said = (text: string | null | undefined) => (text && text.replace(/["\s]/g, '') ? text : undefined);
const unquoted = (text: string) => text.replace(/^"(.*)"$/, '$1');

/** The written page behind an address, where there is one. */
const writtenPages = new Map<string, PublicTeaReferencePage>(
  (GENERATED_TEA_REFERENCE_REGISTRY.pages as readonly PublicTeaReferencePage[]).flatMap(page => {
    const href = wisdomPageHref(page.id, page.kind);
    return href ? [[href, page] as const] : [];
  }),
);

function entryPage(entry: Entry): SearchPage {
  const section = SECTIONS[entry.section];
  const path = `/wisdom/${entry.section}/${entry.id}`;
  const url = `${SEARCH_SITE}${path}`;
  const written = writtenPages.get(path);
  const native = said(entry.chineseName) ?? said(written?.nativeName);
  const chinese = native === entry.name ? undefined : native;
  const names = [chinese, ...(entry.altNames ?? [])].filter((name): name is string => Boolean(said(name)));
  const facts = entry.facts.filter(([, value]) => value != null && said(String(value)));
  const texts = entry.texts.filter((text): text is string => Boolean(said(text)));
  const sections = written?.sections ?? [];
  const lead = sections[0]?.text ?? texts[0];
  const description = firstWords(lead ?? [entry.name, ...facts.map(([label, value]) => `${label}: ${value}`)].join('. '));
  const subject = `${url}#${section.mark}`;
  return {
    title: `${entry.name} · ${section.name} · Teajia`,
    description,
    heading: chinese ? `${entry.name} ${chinese}` : entry.name,
    html: [
      entry.altNames?.length ? paragraph(`Also written ${entry.altNames.join(', ')}`) : '',
      facts.length ? `<dl>${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd>`).join('')}</dl>` : '',
      ...sections.map(part => `<h2>${escapeHtml(part.label)}</h2>${paragraph(part.text)}`),
      ...texts.map(paragraph),
    ].join(''),
    links: [{ href: section.path, name: section.name }],
    ...(section.node && { node: { type: section.node, id: entry.id } }),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': section.thing, '@id': subject, name: entry.name, description,
          ...(names.length && { alternateName: names }),
          ...(entry.section === 'cultivar' && { taxonRank: 'cultivar' }),
        },
        {
          '@type': 'WebPage', '@id': url, url, name: entry.name, inLanguage: 'en', about: { '@id': subject },
          breadcrumb: { '@id': `${url}#breadcrumb` },
        },
        breadcrumb(path, [{ name: section.name, path: section.path }, { name: entry.name, path }]),
      ],
    },
  };
}

function wisdomEntries(): Entry[] {
  const stories = STORIES as Record<string, Partial<Record<'description' | 'plantType' | 'environment' | 'processing' | 'oxidation' | 'roasting', string>>>;
  const records: Entry[] = [
    ...CULTIVARS.map((c): Entry => ({
      section: 'cultivar', id: c.id, name: c.name, chineseName: c.chineseName, altNames: c.altNames,
      facts: [['Country', c.originCountry], ['Region', c.originRegion], ['Recorded', c.developedYear], ['Parentage', c.parentage]],
      texts: (['description', 'plantType', 'environment', 'processing', 'oxidation', 'roasting'] as const).map(key => stories[c.id]?.[key]),
    })),
    ...REGIONS.map((r): Entry => ({
      section: 'region', id: r.id, name: r.name,
      facts: [['Country', r.country], ['Province', r.province], ['Altitude', r.elevation?.value ?? r.altitude], ['Climate', r.climate]],
      texts: [r.description],
    })),
    ...PRODUCERS.map((p): Entry => ({
      section: 'producer', id: p.id, name: p.name, chineseName: p.chineseName, altNames: p.altNames,
      facts: [['Country', p.country], ['Region', p.region], ['Known marks', p.notableMarks?.join(', ')]],
      texts: [p.description],
    })),
    ...MARKS.map((m): Entry => ({
      section: 'mark', id: m.id, name: m.name, chineseName: m.chineseName, altNames: m.altNames,
      facts: [['Era', m.era], ['Tea', m.appliesToTypes?.join(', ')]],
      texts: [m.description],
    })),
    ...STYLES.map((s): Entry => ({
      section: 'style', id: s.id, name: s.name, chineseName: s.chineseName, altNames: s.altNames,
      facts: [['Region', s.region], ['Tea', s.appliesToTypes?.join(', ')]],
      texts: [s.description],
    })),
    ...NAMED_TEAS.map((n): Entry => ({
      section: 'named', id: n.id, name: n.name, chineseName: n.chineseName, altNames: n.altNames,
      facts: [['Type', n.type], ['Form', n.form], ['Country', n.country], ['Province', n.region], ['Collection', n.collection]],
      texts: [n.tradition, n.description],
    })),
  ];
  const held = new Set(records.map(entry => `/wisdom/${entry.section}/${entry.id}`));
  // Written pages with no record beside them: types, families, grades and the wider places.
  for (const [path, page] of writtenPages) {
    if (held.has(path)) continue;
    records.push({ section: path.split('/')[2] as Section, id: page.id, name: unquoted(page.label), facts: [], texts: [] });
  }
  return records;
}

/** An entry with something written about it, as opposed to a name and a country. */
const isWritten = (entry: Entry) =>
  writtenPages.has(`/wisdom/${entry.section}/${entry.id}`) || entry.texts.some(text => Boolean(said(text)));

const INDEXES: readonly { path: string; title: string; description: string; heading: string; sections: readonly Section[] }[] = [
  { path: '/wisdom/cultivars', title: 'The Tea Plants · Teajia', heading: 'The Tea Plants', sections: ['cultivar'],
    description: 'A public reference of tea cultivars: breeding lineage, growing region, and the teas made from each plant.' },
  { path: '/wisdom/regions', title: 'Growing Regions · The Wisdom Base · Teajia', heading: 'Tea Growing Regions', sections: ['region'],
    description: 'Growing places held once: country, province, altitude and climate, and the plants recorded from each.' },
  { path: '/wisdom/producers', title: 'Tea Producers · The Wisdom Base · Teajia', heading: 'Tea Producers', sections: ['producer'],
    description: 'Factories, houses and brands read out of Teajia’s own write-ups: who made a tea, not who sold it.' },
  { path: '/wisdom/marks', title: 'Tea Marks · The Wisdom Base · Teajia', heading: 'Tea Marks', sections: ['mark'],
    description: 'Recipe numbers, seals and labels identifying a tea product line, most tied to a producer and an era.' },
  { path: '/wisdom/styles', title: 'Tea Styles · The Wisdom Base · Teajia', heading: 'Tea Styles', sections: ['style'],
    description: 'Recognised ways a tea is made or pressed that are neither a plant variety nor one of the basic forms.' },
  { path: '/wisdom/named', title: 'Named Teas · The Wisdom Base · Teajia', heading: 'Named Teas', sections: ['named'],
    description: 'Tea names and their histories, from private collections to the export trade.' },
  { path: '/wisdom/types', title: 'Tea Types · The Wisdom Base · Teajia', heading: 'Tea Types', sections: ['family', 'type', 'grade'],
    description: "Tea families and the sellable tea types they contain, connected to Teajia's public catalogue." },
];

/**
 * The plain pages: the title and line each already gives the browser
 * (searchPages.test.ts holds them to the page's own file), and its heading.
 */
export const PLAIN_PAGES: readonly (Pick<SearchPage, 'title' | 'description' | 'heading'> & { path: string; file: string })[] = [
  { path: '/about', file: 'src/pages/AboutPage.tsx', title: 'About · Teajia', heading: 'Connected over tea, wherever you are.',
    description: 'A space for people who love tea to learn deeper, share what they find, and stay connected wherever they are.' },
  { path: '/advise', file: 'src/pages/advise/AdviseIndex.tsx', title: 'Open a tea space · Teajia', heading: 'Open a tea space',
    description: 'Open a tea space, from a corner of a home to a room inside a resort. Every tea space starts with a conversation about who it is for.' },
  { path: '/for-your-space', file: 'src/pages/ForYourSpacePage.tsx', title: 'Tea for your business · Teajia', heading: 'Tea for your business',
    description: 'Good tea for your hotel, retreat, studio, restaurant or office, kept in stock, and a team that knows how to serve it.' },
  { path: '/tea-houses/ideas', file: 'src/pages/teaHouses/TeaSpaceIdeasPage.tsx', title: 'Ideas for your own space · Teajia', heading: 'Ideas for your own space',
    description: 'Making a tea corner at home: a table at the right height, a kettle, a few cups, light and quiet, and what to leave out.' },
  { path: '/wisdom/glossary', file: 'src/pages/wisdom/GlossaryPage.tsx', title: 'Glossary · The Tea Wisdom Base · Teajia', heading: 'Glossary',
    description: 'The language of tea, one word at a time: terms, characters and their meanings.' },
  { path: '/contact', file: 'src/pages/ContactPage.tsx', title: 'Contact · Teajia', heading: 'Write to Teajia',
    description: 'Write to Teajia on WhatsApp or by email, or follow along on Instagram.' },
];

/** The doors the edge already names (DOOR_META); listed here for the site map. */
const DOORS = ['/', '/shop', '/read', '/read/leaf-to-liquor', '/read/lessons', '/wisdom', '/wisdom/yixing-pots', '/tea-table', '/tea-houses', '/offerings', '/events', '/people'];

function storyPage(spec: ConversationSpec): SearchPage {
  const url = `${SEARCH_SITE}${spec.path}`;
  const words = (text: string) => paragraph(plain(text));
  const blocks = allBlocks(spec).map(block => {
    if (block.kind === 'line') return words(block.text) + (block.follow ? words(block.follow.text) : '');
    return 'text' in block && typeof block.text === 'string' ? words(block.text) : '';
  });
  return {
    title: spec.pageTitle,
    description: spec.dek,
    heading: plain(spec.title.join(' ')),
    html: [
      words(spec.dek), paragraph(`By ${spec.author.name}, with ${spec.subject.name}, ${spec.subject.role}`), words(spec.intro),
      ...blocks, words(spec.ending.saying.text), words(spec.closing ?? ''),
    ].join(''),
    links: [{ href: '/read', name: 'More stories' }],
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: plain(spec.title.join(' ')), description: spec.dek, url, inLanguage: 'en',
      author: { '@type': 'Person', name: spec.author.name },
      publisher: { '@type': 'Organization', name: 'Teajia', url: SEARCH_SITE },
      ...(spec.portrait && { image: `${SEARCH_SITE}${spec.images}${spec.portrait.file}` }),
    },
  };
}

/** A tea's composed entry as its page tells it, with its links into Wisdom. Ages stay marked: the file is built once, and `teaEntry` writes them for the year it is asked. */
export function teaEntryHtml(entry: ComposedEntry): string {
  return [...entry.paragraphs, ...(entry.notice ? [entry.notice] : [])].map(part => {
    const text = entrySegments(part.text, { ages: 'marked' }).map(segment => {
      const href = segment.claimId ? entryLinkFor(segment.claimId, GENERATED_CLAIMS) : null;
      return href ? `<a href="${escapeHtml(href)}">${escapeHtml(segment.text)}</a>` : escapeHtml(segment.text);
    }).join('');
    return `${part.label ? `<h2>${escapeHtml(part.label)}</h2>` : ''}<p>${text}</p>`;
  }).join('');
}

const siteMap = (paths: readonly string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    paths.map(path => `  <url><loc>${SEARCH_SITE}${path === '/' ? '/' : escapeHtml(encodeURI(path))}</loc></url>`).join('\n')}\n</urlset>\n`;

/** The search pages by address. */
export function searchPages(): Map<string, SearchPage> {
  const entries = wisdomEntries();
  const pages = new Map<string, SearchPage>();
  for (const entry of entries) pages.set(`/wisdom/${entry.section}/${entry.id}`, entryPage(entry));
  for (const { path, title, description, heading, sections } of INDEXES) {
    const links: SearchLink[] = entries.filter(entry => sections.includes(entry.section)).map(entry => {
      const node = SECTIONS[entry.section].node;
      return { href: `/wisdom/${entry.section}/${entry.id}`, name: entry.name, ...(node && { node: { type: node, id: entry.id } }) };
    });
    pages.set(path, { title, description, heading, html: paragraph(description), links });
  }
  for (const { path, title, description, heading } of PLAIN_PAGES) pages.set(path, { title, description, heading, html: paragraph(description) });
  // A door keeps the title the edge gives it; this adds the words and links under it.
  pages.set('/wisdom', {
    title: 'The Tea Wisdom Base · Teajia', description: 'What a tea is, held once, true regardless of who stocks it.', heading: 'The Tea Wisdom Base',
    html: paragraph('A public reference of what a tea is: tea plants, growing regions, producers, marks, styles, and teas known only by the name they were given.'),
    links: [...INDEXES.map(index => ({ href: index.path, name: index.heading })), { href: '/wisdom/glossary', name: 'Glossary' }],
  });
  for (const spec of CONVERSATIONS) if (ARTICLE_LIVE[spec.path]) pages.set(spec.path, storyPage(spec));
  return pages;
}

/** Every file the open build adds or replaces, by its place in dist. */
export function searchFiles(today: { llms: string; routes: { version: number; include: string[]; exclude: string[] } }): Map<string, string> {
  const pages = searchPages();
  const files = new Map<string, string>();
  for (const [path, page] of pages) files.set(`${SEARCH_FILES}${path}.json`, JSON.stringify(page));
  for (const entry of Object.values(GENERATED_ENTRIES)) {
    files.set(`${SEARCH_FILES}/tea/${entry.productId}.json`, JSON.stringify({ html: teaEntryHtml(entry) }));
  }
  const written = wisdomEntries().filter(isWritten).map(entry => `/wisdom/${entry.section}/${entry.id}`);
  const stories = Object.keys(ARTICLE_LIVE).filter(path => ARTICLE_LIVE[path]);
  files.set('/sitemap.xml', siteMap([...DOORS, ...PLAIN_PAGES.map(page => page.path), ...stories]));
  files.set('/wisdom/sitemap.xml', siteMap([...INDEXES.map(index => index.path), ...written]));
  files.set('/robots.txt', ROBOTS);
  files.set('/llms.txt', openLlms(today.llms));
  files.set('/_routes.json', `${JSON.stringify({ ...today.routes, include: [...new Set([...today.routes.include, ...SEARCH_ROUTES])] }, null, 2)}\n`);
  return files;
}

/** Addresses the edge answers only when the switch is on. */
export const SEARCH_ROUTES = ['/wisdom/*', '/tea-houses/*', '/about', '/advise', '/for-your-space', '/contact', '/sitemap.xml', `${SEARCH_FILES}/*`];

/**
 * Google draws a page by running it, so the reads a public page makes have to
 * be open to it: with all of /api closed, a tea draws as "Product unavailable".
 */
export const PUBLIC_READS = [
  '/api/media/', '/api/products/', '/api/public/', '/api/rates', '/api/tea-spaces', '/api/tea-houses/', '/api/tea-table',
  '/api/story-content/', '/api/read/', '/api/articles', '/api/events/', '/api/people', '/api/s/', '/api/network/stores',
];

const ROBOTS = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /account
Disallow: /api
${PUBLIC_READS.map(path => `Allow: ${path}`).join('\n')}

Sitemap: ${SEARCH_SITE}/sitemap.xml
Sitemap: ${SEARCH_SITE}/sitemap-products.xml
Sitemap: ${SEARCH_SITE}/wisdom/sitemap.xml
`;

/** Today's llms.txt with its addresses corrected: the site answers at www, and two sections have moved. */
export function openLlms(today: string): string {
  return today
    .replace(/https:\/\/teajia\.com\/learn\b/g, `${SEARCH_SITE}/read/lessons`)
    .replace(/https:\/\/teajia\.com\/start-here\b/g, `${SEARCH_SITE}/offerings`)
    .replace(/https:\/\/teajia\.com/g, SEARCH_SITE)
    .replace('Courses & education', 'Lessons');
}
