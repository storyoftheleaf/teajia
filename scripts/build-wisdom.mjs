#!/usr/bin/env node
/**
 * Builds the tea wisdom base from the raw research CSVs in data/tea-wisdom-source.
 *
 * The raw exports are batch fragments from an earlier research pass: the same
 * cultivar appears in several files at different levels of completeness, and one
 * file (the cultivar x tea-type relationship matrix) is a full cross-product with
 * a default rating, so it is deliberately not read here.
 *
 * Output is split by weight, because the whole point is that the lean index can
 * be imported everywhere without dragging the prose along:
 *   src/wisdom/generated/cultivars.ts   lean index, safe to import anywhere
 *   src/wisdom/generated/regions.ts     lean index, safe to import anywhere
 *   src/wisdom/stories/cultivars.json   the prose, loaded on demand
 *
 * Run: node scripts/build-wisdom.mjs
 */
import { build as bundleModule } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = process.env.WISDOM_ROOT ? resolve(process.env.WISDOM_ROOT) : projectRoot;
const source = join(root, 'data/tea-wisdom-source');
const generated = join(root, 'src/wisdom/generated');
const stories = join(root, 'src/wisdom/stories');

/** Minimal RFC 4180 reader; the research exports contain quoted newlines and commas. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"') { quoted = true; continue; }
    if (char === ',') { row.push(field); field = ''; continue; }
    if (char === '\r') continue;
    if (char === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift().map(name => name.trim());
  return rows
    .filter(entry => entry.some(cell => cell.trim()))
    .map(entry => Object.fromEntries(header.map((name, index) => [name, (entry[index] ?? '').trim()])));
}

const slug = value => value.normalize('NFKD').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const list = value => value.split(/[;,]/).map(entry => entry.trim()).filter(Boolean);

/** Several fields were written as JSON blobs inside a CSV cell; keep them only if they parse. */
const maybeJson = value => {
  if (!value.trim().startsWith('{')) return null;
  try { return JSON.parse(value); } catch { return null; }
};

// ---------------------------------------------------------------- cultivars

const batchDir = join(source, 'cultivar-batches');
const batches = readdirSync(batchDir).filter(name => name.endsWith('.csv'));
const byName = new Map();

const consider = row => {
  const name = (row.name_english || '').trim();
  if (!name) return;
  const weight = Object.values(row).reduce((total, value) => total + String(value ?? '').length, 0);
  const existing = byName.get(name);
  if (!existing || weight > existing.weight) byName.set(name, { weight, row });
};

for (const file of batches) parseCsv(readFileSync(join(batchDir, file), 'utf8')).forEach(consider);
parseCsv(readFileSync(join(source, 'cultivars-flat.csv'), 'utf8')).forEach(consider);

// Checked facts over the research export (cultivar-corrections.json, one block per plant id): the
// export was machine drafted, so a value here wins, and null blanks a field nobody could prove.
const corrections = JSON.parse(readFileSync(join(source, 'cultivar-corrections.json'), 'utf8'));
const corrected = entry => {
  const { story: prose, why: _why, ...facts } = corrections[entry.id] ?? {};
  const over = (base, changes = {}) => ({ ...base, ...Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value ?? undefined])) });
  const result = over(entry, facts);
  return { ...result, altNames: result.altNames ?? [], story: Object.fromEntries(Object.entries(entry.story).map(([key, value]) => (
    [key, prose && key in prose ? prose[key] ?? (typeof value === 'string' ? '' : null) : value]
  ))) };
};

const cultivars = [...byName.values()]
  .map(({ row }) => {
    const name = row.name_english.trim();
    const year = Number.parseInt(row.development_year, 10);
    return {
      id: slug(name),
      name,
      chineseName: row.name_native?.trim() || undefined,
      altNames: list(row.also_known_as || ''),
      originCountry: row.origin_country?.trim() || undefined,
      originRegion: row.origin_region?.trim() || undefined,
      developedYear: Number.isInteger(year) ? year : undefined,
      parentage: row.parentage?.trim() || undefined,
      // The name in English, when the description opens with it: 'Orchid Fragrance'.
      meaning: row.description?.trim().match(/^'([^']+)'\./)?.[1],
      story: {
        description: row.description?.trim() || '',
        plantType: row.plant_type?.trim() || '',
        environment: row.optimal_environment?.trim() || '',
        processing: row.processing_suitability_details?.trim() || '',
        oxidation: row.oxidation_details?.trim() || '',
        roasting: row.roasting_details?.trim() || '',
        versatility: row.style_versatility?.trim() || '',
        distribution: maybeJson(row.geographic_distribution || ''),
        expressions: maybeJson(row.tea_expressions || ''),
        sensory: maybeJson(row.sensory_footprint || ''),
      },
    };
  })
  .map(corrected)
  .sort((left, right) => left.name.localeCompare(right.name));

const unknownCorrections = Object.keys(corrections).filter(id => !cultivars.some(entry => entry.id === id));
if (unknownCorrections.length) throw new Error(`cultivar-corrections.json names unknown plants: ${unknownCorrections.join(', ')}`);

// ------------------------------------------------------------------ regions
// Only name / country / region / altitude / climate are kept. The export's
// `tea_types` and `cultivars` columns list ~70 entries per origin including
// cultivars from other continents, so those cross-links are not trustworthy.

const regions = parseCsv(readFileSync(join(source, 'origins.csv'), 'utf8'))
  .filter(row => row.name && row.country)
  .map(row => ({
    id: slug(row.name),
    name: row.name.trim(),
    country: row.country.trim(),
    province: row.region?.trim() || undefined,
    altitude: row.altitude_range?.trim() || undefined,
    climate: row.climate_notes?.trim() || undefined,
    description: row.description?.trim() || undefined,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

// ------------------------------------------------- producers, styles, marks
// These arrived later than the cultivar corpus and are extracted from Adrian's
// own write-ups rather than a research export, so each file is optional: the
// build must still work before one has been written.

const optional = name => {
  const path = join(source, name);
  return existsSync(path) ? parseCsv(readFileSync(path, 'utf8')) : [];
};

const number = value => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : undefined;
};

const PRODUCER_KINDS = new Set(['factory', 'house', 'brand', 'cooperative', 'unknown']);

const producers = optional('producers.csv')
  .filter(row => row.name)
  .map(row => ({
    id: row.id || slug(row.name),
    name: row.name,
    chineseName: row.chinese_name || undefined,
    altNames: list(row.alt_names || ''),
    kind: PRODUCER_KINDS.has(row.kind) ? row.kind : 'unknown',
    country: row.country || undefined,
    region: row.region || undefined,
    founded: number(row.founded),
    notableMarks: list(row.notable_marks || ''),
    description: row.description || undefined,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

const styles = optional('styles.csv')
  .filter(row => row.name)
  .map(row => ({
    id: row.id || slug(row.name),
    name: row.name,
    chineseName: row.chinese_name || undefined,
    altNames: list(row.alt_names || ''),
    appliesToTypes: list(row.applies_to_types || ''),
    region: row.region || undefined,
    description: row.description || undefined,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

const producerIds = new Set(producers.map(entry => entry.id));
const marks = optional('marks.csv')
  .filter(row => row.name)
  .map(row => {
    // A mark names its producer in prose. Only keep the link when that producer
    // is one we actually hold, so a page can never point at a missing entry.
    const producerId = row.producer ? slug(row.producer) : '';
    return {
      id: row.id || slug(row.name),
      name: row.name,
      chineseName: row.chinese_name || undefined,
      altNames: list(row.alt_names || ''),
      producerId: producerIds.has(producerId) ? producerId : undefined,
      era: row.era || undefined,
      appliesToTypes: list(row.applies_to_types || ''),
      description: row.description || undefined,
    };
  })
  .sort((left, right) => left.name.localeCompare(right.name));

const PROVENANCE = new Set(['undisclosed', 'partial', 'stated']);

const namedTeas = optional('named-teas.csv')
  .filter(row => row.name)
  .map(row => ({
    id: row.id || slug(row.name),
    name: row.name,
    chineseName: row.chinese_name || undefined,
    altNames: list(row.alt_names || ''),
    type: row.type || undefined,
    form: row.form || undefined,
    region: row.region || undefined,
    country: row.country || undefined,
    collection: row.collection || undefined,
    // No vendor: a tea's source is the curator's alone and never reaches a
    // public page (Adrian, 2026-12-15). Guard: worker/tests/source-lock.test.ts.
    // An unstated provenance is undisclosed, which is the honest default here.
    provenance: PROVENANCE.has(row.provenance) ? row.provenance : 'undisclosed',
    tradition: row.tradition || undefined,
    description: row.description || undefined,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

// -------------------------------------------------------- research provenance

const readJson = name => JSON.parse(readFileSync(join(source, name), 'utf8'));

const researchBundle = {
  sources: readJson('research-sources.json'),
  citations: readJson('citations.json'),
  potentialProfiles: readJson('potential-profiles.json'),
};

async function loadResearchValidator() {
  const temp = mkdtempSync(join(tmpdir(), 'teajia-wisdom-validator-'));
  const outfile = join(temp, 'research.mjs');
  try {
    await bundleModule({
      entryPoints: [join(projectRoot, 'src/wisdom/researchValidation.ts')],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile,
      logLevel: 'silent',
    });
    return await import(`${pathToFileURL(outfile).href}?build=${Date.now()}`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

const { validateResearchBundle } = await loadResearchValidator();
const researchErrors = validateResearchBundle(researchBundle, {
  cultivar: cultivars.map(({ story, ...entry }) => ({ ...entry, ...story })),
  region: regions,
  producer: producers,
  style: styles,
  mark: marks,
  namedTea: namedTeas,
});
if (researchErrors.length) {
  throw new Error(`Tea research validation failed:\n${researchErrors.join('\n')}`);
}

const publicCitations = researchBundle.citations
  .filter(citation => citation.usage === 'usable' || citation.usage === 'qualified')
  .map(citation => ({
    id: citation.id,
    entryKind: citation.entryKind,
    entryId: citation.entryId,
    fields: [...citation.fields].sort(),
    sourceIds: [...citation.sourceIds].sort(),
    usage: citation.usage,
    ...(citation.qualification ? { qualification: citation.qualification } : {}),
  }))
  .sort((left, right) => left.id.localeCompare(right.id));
const publicSourceIds = new Set(publicCitations.flatMap(citation => citation.sourceIds));
const publicResearchSources = researchBundle.sources
  .filter(entry => publicSourceIds.has(entry.id))
  .map(entry => ({
    id: entry.id,
    publisher: entry.publisher,
    title: entry.title,
    ...(entry.url ? { url: entry.url } : {}),
    kind: entry.kind,
    accessedAt: entry.accessedAt,
    ...(entry.publishedAt ? { publishedAt: entry.publishedAt } : {}),
  }))
  .sort((left, right) => left.id.localeCompare(right.id));
const POTENTIAL_PROFILE_CATEGORIES = ['body', 'finish', 'feeling', 'flavor', 'liquor-color', 'brewing'];
const publicPotentialProfiles = researchBundle.potentialProfiles
  .map(profile => ({
    entryKind: profile.entryKind,
    entryId: profile.entryId,
    tasting: Object.fromEntries(POTENTIAL_PROFILE_CATEGORIES
      .filter(categoryId => Array.isArray(profile.tasting[categoryId]))
      .map(categoryId => [categoryId, [...profile.tasting[categoryId]].sort()])),
    citationIds: [...profile.citationIds].sort(),
  }))
  .sort((left, right) => `${left.entryKind}:${left.entryId}`.localeCompare(`${right.entryKind}:${right.entryId}`));

// ------------------------------------------------------------------- output

mkdirSync(generated, { recursive: true });
mkdirSync(stories, { recursive: true });

const banner = (count, noun) => `// Generated by scripts/build-wisdom.mjs from data/tea-wisdom-source. Do not edit by hand.
// ${count} ${noun}. Re-run the script after changing the source CSVs.\n`;
const researchBanner = (count, noun) => `// Generated by scripts/build-wisdom.mjs from data/tea-wisdom-source. Do not edit by hand.
// ${count} ${noun}. Re-run the script after changing the source files.\n`;

const lean = cultivars.map(({ story, ...rest }) => rest);

writeFileSync(join(generated, 'cultivars.ts'),
  `${banner(lean.length, 'cultivars')}import type { Cultivar } from '../types';\n\nexport const CULTIVARS: Cultivar[] = ${JSON.stringify(lean, null, 2)};\n`);

writeFileSync(join(generated, 'regions.ts'),
  `${banner(regions.length, 'growing regions')}import type { Region } from '../types';\n\nexport const RESEARCH_REGIONS: Region[] = ${JSON.stringify(regions, null, 2)};\n`);

writeFileSync(join(generated, 'producers.ts'),
  `${banner(producers.length, 'producers')}import type { Producer } from '../types';\n\nexport const PRODUCERS: Producer[] = ${JSON.stringify(producers, null, 2)};\n`);

writeFileSync(join(generated, 'styles.ts'),
  `${banner(styles.length, 'styles')}import type { Style } from '../types';\n\nexport const STYLES: Style[] = ${JSON.stringify(styles, null, 2)};\n`);

writeFileSync(join(generated, 'marks.ts'),
  `${banner(marks.length, 'marks')}import type { Mark } from '../types';\n\nexport const MARKS: Mark[] = ${JSON.stringify(marks, null, 2)};\n`);

// The Worker validates named-tea relationships using only these stable identities.
writeFileSync(join(generated, 'namedTeaIds.json'), JSON.stringify(namedTeas.map(tea => tea.id), null, 2) + '\n');

writeFileSync(join(generated, 'namedTeas.ts'),
  `${banner(namedTeas.length, 'named teas')}import type { NamedTea } from '../types';\n\nexport const NAMED_TEAS: NamedTea[] = ${JSON.stringify(namedTeas, null, 2)};\n`);

writeFileSync(join(generated, 'researchSources.ts'),
  `${researchBanner(publicResearchSources.length, 'public research sources')}import type { PublicResearchSource } from '../types';\n\nexport const RESEARCH_SOURCES: PublicResearchSource[] = ${JSON.stringify(publicResearchSources, null, 2)};\n`);

writeFileSync(join(generated, 'citations.ts'),
  `${researchBanner(publicCitations.length, 'public citations')}import type { WisdomCitation } from '../types';\n\nexport const WISDOM_CITATIONS: WisdomCitation[] = ${JSON.stringify(publicCitations, null, 2)};\n`);

writeFileSync(join(generated, 'potentialProfiles.ts'),
  `${researchBanner(publicPotentialProfiles.length, 'potential profiles')}import type { WisdomPotentialProfile } from '../types';\n\nexport const WISDOM_POTENTIAL_PROFILES: WisdomPotentialProfile[] = ${JSON.stringify(publicPotentialProfiles, null, 2)};\n`);

writeFileSync(join(stories, 'cultivars.json'),
  `${JSON.stringify(Object.fromEntries(cultivars.map(entry => [entry.id, entry.story])), null, 2)}\n`);

const filled = field => cultivars.filter(entry => entry.story[field]).length;
console.log(`cultivars       ${cultivars.length}  (${filled('description')} described, ${filled('parentage') || cultivars.filter(c => c.parentage).length} with parentage)`);
console.log(`regions         ${regions.length}`);
console.log(`producers       ${producers.length}  (${producers.filter(entry => entry.founded).length} with a founding year)`);
console.log(`styles          ${styles.length}`);
console.log(`named teas      ${namedTeas.length}  (${namedTeas.filter(entry => entry.provenance === 'undisclosed').length} with undisclosed provenance)`);
console.log(`marks           ${marks.length}  (${marks.filter(entry => entry.producerId).length} linked to a producer we hold)`);
console.log(`research        ${publicResearchSources.length} sources, ${publicCitations.length} citations, ${publicPotentialProfiles.length} potential profiles`);
console.log(`story payload   ${(JSON.stringify(cultivars.map(c => c.story)).length / 1024).toFixed(0)} KB, loaded on demand`);
