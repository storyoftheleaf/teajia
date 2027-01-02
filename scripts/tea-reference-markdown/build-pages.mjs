import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildWisdom,
  DRAFT_PARTS_DIRECTORY,
  PUBLIC_PARTS_DIRECTORY,
  renderGeneratedClaims,
  renderGeneratedDraftClaims,
  renderGeneratedRegistry,
} from './lib/page-builder.mjs';
import { approvalRefusals, approvedEntries, readEntries, renderGeneratedEntries, renderGeneratedEntryOpeners } from '../tea-wisdom-compose/lib/entries.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGES_DIRECTORY = path.join(REPO_ROOT, 'data', 'tea-reference', 'pages');
const TRANSLATIONS_PATH = path.join(REPO_ROOT, 'data', 'tea-reference', 'private', 'translations.json');
const CLAIMS_PATH = path.join(REPO_ROOT, 'data', 'tea-reference', 'claims.json');
const REFERENCE_DIRECTORY = path.join(REPO_ROOT, 'src', 'wisdom', 'reference');
const ENTRIES_DIRECTORY = path.join(REPO_ROOT, 'data', 'tea-reference', 'entries');

const args = new Set(process.argv.slice(2));
for (const arg of args) {
  if (arg !== '--check') throw new Error(`Unknown argument: ${arg}`);
}

const built = await buildWisdom({
  pagesDirectory: PAGES_DIRECTORY,
  translationsPath: TRANSLATIONS_PATH,
  claimsPath: CLAIMS_PATH,
});
// The article API serves public claim IDs to readers. Only an article's authorized
// editors can read the retained wording of a revision used in that article.
const publicPages = new Set(built.registry.pages.map(page => page.id));
const publicClaims = new Set(built.claims.map(claim => claim.claimId));
const articleClaims = built.draftClaims
  .filter(claim => publicPages.has(claim.pageId) && claim.previousRevisions?.length)
  .map(claim => ({
    id: claim.claimId,
    public: publicClaims.has(claim.claimId),
    withdrawn: claim.reviewState === 'withdrawn',
    revisions: claim.previousRevisions.map(({ rev, text }) => ({ rev, text })),
  }));

const entries = await approvedEntries(ENTRIES_DIRECTORY, built.claims);
// An approved entry whose claim was cut or revised would drop off the shop in silence
// (final review, 2026-12-16): refuse the build and name it, so the change that moved
// the claim also bumps or drops the entry's claimUses.
const dropped = (await readEntries(ENTRIES_DIRECTORY))
  .filter(({ file }) => file.status === 'approved')
  .map(({ name, file }) => ({ name, refusals: approvalRefusals(file, built.claims) }))
  .filter(({ refusals }) => refusals.length);
if (dropped.length) {
  for (const { name, refusals } of dropped) console.error(`${name}: ${refusals.join('; ')}`);
  throw new Error(`${dropped.length} approved tea entries would drop off the shop; update their claimUses or recompose them`);
}
// When each tea was written to the schema (every paragraph carries its label),
// keyed by product id: Stock's written mark and sort read it (Adrian, 2026-12-16:
// "a little ding ... that says they were written, and ... when").
const writtenOn = Object.fromEntries((await readEntries(ENTRIES_DIRECTORY))
  .filter(({ file }) => entries[file.entry?.productId] && file.entry.paragraphs?.length
    && file.entry.paragraphs.every(paragraph => typeof paragraph.label === 'string' && paragraph.label.trim()))
  .map(({ file }) => [file.entry.productId, (file.composedAt ?? file.approvedAt ?? '').slice(0, 10)])
  .filter(([, at]) => at)
  .sort(([left], [right]) => left.localeCompare(right)));
const wordingPackets = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'worker/src/wisdomWordingReview.json'), 'utf8'));
const reviewedWording = Object.fromEntries(wordingPackets.flatMap(({ id }) => {
  const entry = entries[id];
  if (!entry) return [];
  const text = entry.paragraphs.map(paragraph => paragraph.text.replace(/\[([^\]]+)\]\([a-z0-9-]+:[a-z0-9-]+\)/g, '$1')).join('\n\n');
  return [[id, text]];
}));

// Each style of tea (a tea_type page: Wuyi rock tea, Liu Bao, Dancong) and the names
// that place a tea in it: its own label, and the named teas its page gives a section of
// their own (Da Hong Pao and Rougui on the rock tea page). The shop list's square shows
// the style when a tea has no year (Adrian, 2026-12-19: "oolong is actually yancha").
// Small on purpose, so the shop list never loads the whole Wisdom Base for it.
const slugOf = text => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const teaStyles = built.registry.pages
  .filter(page => page.kind === 'tea_type')
  .map(page => {
    const inner = /\(([^)]+)\)/.exec(page.label)?.[1]?.trim();
    const outer = page.label.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    // A one-word style is called by that word ("Yancha", "Dancong", "GABA"); "Liu Bao" keeps its two.
    const oneWord = /^[a-z]+$/.test(page.slug) ? page.slug : undefined;
    const asWritten = oneWord && new RegExp(`\\b${oneWord}\\b`, 'i').exec(page.label)?.[0];
    const word = oneWord ? (asWritten && asWritten !== oneWord ? asWritten : oneWord.charAt(0).toUpperCase() + oneWord.slice(1)) : outer;
    // A section named for a tea (Rougui, Mi Lan Xiang) and not a plain word: "Grades" and
    // "Pressing" are written in lower case (grade, pressed) in the page's own prose, a tea's name never is.
    const prose = page.sections.map(section => section.text).join(' ');
    const named = page.sections
      .filter(section => section.key === slugOf(section.label) && section.label.split(' ').length <= 3
        && section.label.split(' ').every(part => /^[A-Z]/.test(part))
        // "Meizhan ... is also made as Wuyi rock tea": also is not only, so the name alone does not place it.
        && !/\balso made as\b/.test(section.text)
        && !new RegExp(`\\b${section.label.toLowerCase().replace(/(ing|es|s)$/, '')}`).test(prose))
      .map(section => section.label);
    const names = [...new Set([outer, ...(inner ? [inner] : []), ...(oneWord ? [oneWord] : []), ...named])];
    return { id: page.id, parent: page.parentId, word, names, ...(page.nativeName ? { nativeName: page.nativeName } : {}) };
  })
  .sort((left, right) => left.id.localeCompare(right.id));

// The tags with an address of their own in the shop (shared/shopTagPath.ts): every family and style.
const shopTagIds = built.registry.pages.filter(page => page.kind === 'tea_family' || page.kind === 'tea_type').map(page => page.id).sort();

const outputs = [
  ['generatedPages.ts', renderGeneratedRegistry(built.registry)],
  ...renderGeneratedClaims(built.claims),
  ...renderGeneratedDraftClaims(built),
  [path.join(REPO_ROOT, 'worker/src/articleWisdomClaimIndex.json'), JSON.stringify(articleClaims, null, 2) + '\n'],
  ['generatedEntries.ts', renderGeneratedEntries(entries)],
  ['generatedEntryOpeners.ts', renderGeneratedEntryOpeners(entries)],
  [path.join(REPO_ROOT, 'worker/src/wisdomWordingEntries.json'), JSON.stringify(reviewedWording, null, 2) + '\n'],
  [path.join(REPO_ROOT, 'shared/needsYou/wisdomEntryIds.json'), JSON.stringify(Object.keys(entries).sort(), null, 2) + '\n'],
  [path.join(REPO_ROOT, 'shared/needsYou/wisdomWrittenOn.json'), JSON.stringify(writtenOn, null, 2) + '\n'],
  [path.join(REPO_ROOT, 'shared/teaStyles.ts'), `// Written by npm run tea-reference:pages. Do not edit.\nimport type { TeaStyle } from './teaStyle';\n\nexport const TEA_STYLES: readonly TeaStyle[] = ${JSON.stringify(teaStyles, null, 2)};\n`],
  [path.join(REPO_ROOT, 'shared/shopTagIds.ts'), `// Written by npm run tea-reference:pages. Do not edit.\nexport const SHOP_TAG_IDS: readonly string[] = ${JSON.stringify(shopTagIds)};\n`],
];

for (const [fileName, output] of outputs) {
  const outputPath = path.resolve(REFERENCE_DIRECTORY, fileName);
  if (args.has('--check')) {
    let existing = '';
    try {
      existing = await fs.readFile(outputPath, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    if (existing !== output) {
      throw new Error(`Generated ${fileName} is stale; run npm run tea-reference:pages`);
    }
  } else {
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, output);
  }
}

// Each parts directory holds only what this run wrote; a leftover part is stale.
const written = new Set(outputs.map(([fileName]) => path.resolve(REFERENCE_DIRECTORY, fileName)));
for (const directory of [DRAFT_PARTS_DIRECTORY, PUBLIC_PARTS_DIRECTORY]) {
  const partsDirectory = path.join(REFERENCE_DIRECTORY, directory);
  let present = [];
  try {
    present = await fs.readdir(partsDirectory);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  for (const name of present) {
    const partPath = path.join(partsDirectory, name);
    if (written.has(partPath)) continue;
    if (args.has('--check')) {
      throw new Error(`Generated ${directory}/${name} is stale; run npm run tea-reference:pages`);
    }
    await fs.rm(partPath);
  }
}
