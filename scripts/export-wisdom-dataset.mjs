#!/usr/bin/env node
/**
 * Writes the two things built from the Tea Wisdom records:
 *
 * - public/wisdom/sitemap.xml: the address of every Wisdom page, and nothing
 *   else about it.
 * - worker/src/wisdomRecords.json: the records the connector's Wisdom tools
 *   read (worker/src/mcpTools/wisdomRecords.ts). It ships inside the worker and
 *   is never served as a file.
 *
 * It writes no downloads. Adrian, 2026-12-30: "I don't want this whole thing to
 * be an open dataset, it's just inviting people to rip off everything I've
 * done." The JSON, CSV and license files that used to sit in public/wisdom are
 * cleared on every run, and scripts/__tests__/export-wisdom-provenance.test.ts
 * fails if one comes back.
 *
 * Run after any record changes: node scripts/export-wisdom-dataset.mjs
 * Optional fixed date for the site map (otherwise today, in UTC): pass it as an
 * argument or set WISDOM_EXPORT_DATE.
 * Tests may set WISDOM_EXPORT_ROOT to write both files into an isolated
 * directory instead.
 */
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const configuredOutDir = process.env.WISDOM_EXPORT_ROOT;
const outDir = configuredOutDir ? resolve(configuredOutDir) : join(root, 'public/wisdom');
const recordsPath = configuredOutDir ? join(outDir, 'wisdomRecords.json') : join(root, 'worker/src/wisdomRecords.json');
const SITE = 'https://teajia.com';
const tmpDir = join(tmpdir(), `teajia-wisdom-export-${process.pid}-${Date.now()}`);

const GENERATED_AT = process.argv[2] || process.env.WISDOM_EXPORT_DATE || new Date().toISOString().slice(0, 10);

const slug = value => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Bundles a TS module to plain ESM in a throwaway temp file, then imports it. */
async function loadModule(entryPath, tmpName) {
  const outfile = join(tmpDir, tmpName);
  await build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href);
}

mkdirSync(tmpDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

const { CULTIVARS } = await loadModule(join(root, 'src/wisdom/cultivars.ts'), 'cultivars.mjs');
const { REGIONS } = await loadModule(join(root, 'src/wisdom/regions.ts'), 'regions.mjs');
const { PRODUCERS, STYLES, MARKS } = await loadModule(join(root, 'src/wisdom/producers.ts'), 'producers.mjs');
const { NAMED_TEAS } = await loadModule(join(root, 'src/wisdom/namedTeas.ts'), 'namedTeas.mjs');
const { TEA_VARIETIES } = await loadModule(join(root, 'src/data/teaVarieties.ts'), 'teaVarieties.mjs');
const { getAuthorship } = await loadModule(join(root, 'src/wisdom/authorship.ts'), 'authorship.mjs');

rmSync(tmpDir, { recursive: true, force: true });

const stories = JSON.parse(readFileSync(join(root, 'src/wisdom/stories/cultivars.json'), 'utf8'));

// ----------------------------------------------------------------- cultivars

const cultivars = CULTIVARS.map(cultivar => {
  const story = stories[cultivar.id] ?? null;
  const authorship = getAuthorship(cultivar.id);
  return {
    id: cultivar.id,
    name: cultivar.name,
    chineseName: cultivar.chineseName ?? null,
    altNames: cultivar.altNames ?? [],
    originCountry: cultivar.originCountry ?? null,
    originRegion: cultivar.originRegion ?? null,
    developedYear: cultivar.developedYear ?? null,
    parentage: cultivar.parentage ?? null,
    description: story?.description || null,
    plantType: story?.plantType || null,
    environment: story?.environment || null,
    processing: story?.processing || null,
    oxidation: story?.oxidation || null,
    roasting: story?.roasting || null,
    versatility: story?.versatility || null,
    distribution: story?.distribution ?? null,
    expressions: story?.expressions ?? null,
    sensory: story?.sensory ?? null,
    authorshipRung: authorship.rung,
  };
});

// -------------------------------------------------------------------- regions

const regions = REGIONS.map(region => ({
  id: region.id,
  name: region.name,
  country: region.country,
  province: region.province ?? null,
  altitude: region.altitude ?? null,
  climate: region.climate ?? null,
  ...(region.description ? { description: region.description } : {}),
}));

// --------------------------------------------------------------- tea varieties

const seenVarietyIds = new Map();
const teaVarieties = Object.entries(TEA_VARIETIES).flatMap(([type, entries]) =>
  entries.map(entry => {
    const base = `${slug(type)}-${slug(entry.name)}`;
    const seen = seenVarietyIds.get(base) ?? 0;
    seenVarietyIds.set(base, seen + 1);
    const id = seen === 0 ? base : `${base}-${seen + 1}`;
    return {
      id,
      type,
      name: entry.name,
      chineseName: entry.chineseName ?? null,
      altNames: entry.altNames ?? [],
      region: entry.region ?? null,
    };
  })
);

// ---------------------------------------------------- the connector's records
// `folder` is the part of a page's address that names its kind. Tea varieties
// are names and romanisations only and have no page.

const HOLDINGS = [
  { name: 'cultivars', folder: 'cultivar', page: true, records: cultivars },
  { name: 'regions', folder: 'region', page: true, records: regions },
  { name: 'teaVarieties', folder: 'variety', page: false, records: teaVarieties },
  { name: 'producers', folder: 'producer', page: true, records: PRODUCERS },
  { name: 'marks', folder: 'mark', page: true, records: MARKS },
  { name: 'styles', folder: 'style', page: true, records: STYLES },
  { name: 'namedTeas', folder: 'named', page: true, records: NAMED_TEAS },
].map(holding => ({ ...holding, records: holding.records.filter(record => record.id) }));

// One record to a line, so two changes to different records merge cleanly.
const holdingJson = ({ records, ...holding }) =>
  `${JSON.stringify(holding).slice(0, -1)},"records":[\n${records.map(record => JSON.stringify(record)).join(',\n')}\n]}`;

// ------------------------------------------------------------------- site map

const INDEX_PATHS = { cultivar: 'cultivars', region: 'regions', producer: 'producers', mark: 'marks', style: 'styles', named: 'named' };
const pageUrls = [
  `${SITE}/wisdom`,
  ...HOLDINGS.filter(holding => holding.page).flatMap(holding => [
    `${SITE}/wisdom/${INDEX_PATHS[holding.folder]}`,
    ...holding.records.map(record => `${SITE}/wisdom/${holding.folder}/${record.id}`),
  ]),
];

// Clears the old downloads if a branch brings them back. Never in a directory someone else named.
if (!configuredOutDir) for (const name of readdirSync(outDir)) rmSync(join(outDir, name), { recursive: true, force: true });

writeFileSync(recordsPath, `[\n${HOLDINGS.map(holdingJson).join(',\n')}\n]\n`);
writeFileSync(
  join(outDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pageUrls
  .map(url => `  <url>\n    <loc>${url}</loc>\n    <lastmod>${GENERATED_AT}</lastmod>\n    <changefreq>monthly</changefreq>\n  </url>`)
  .join('\n')}
</urlset>\n`
);

console.log(HOLDINGS.map(holding => `${holding.name} ${holding.records.length}`).join(', '));
console.log(`site map written to ${outDir}, records to ${recordsPath}`);
