#!/usr/bin/env node
// Tea Wisdom composer (phase 2 of https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-wisdom-composed-entry.md).
//
// Writes one draft entry per tea from the public record and the Wisdom claims
// that match it, with Claude on this Mac (Opus writes the story, Opus checks it). Drafts
// land in data/tea-reference/entries/<productId>.json for Adrian to approve.
// Nothing is written to the shop.
//
//   node scripts/tea-wisdom-compose/compose.mjs --products <public-products.json> [--type Shou] [--ids a,b] [--limit 3] [--exchange <dir>]
//
// The product list is read from a file (fetch it once with curl from
// https://www.teajia.com/api/products/public). Each tea costs two model calls;
// the style line is kit text (or the tea's own page), assembled here without a model.
// Entries carry no brewing (Adrian, 2026-11-30).
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { buildWisdom } from '../tea-reference-markdown/lib/page-builder.mjs';
import { withAges } from '../../shared/teaAge.ts';
import { exchange } from './lib/exchange.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENTRIES = path.join(ROOT, 'data', 'tea-reference', 'entries');
const RULES = JSON.parse(await fs.readFile(path.join(ROOT, 'scripts', 'tea-wisdom-compose', 'rules.json'), 'utf8'));
const STYLE = await fs.readFile(path.join(ROOT, 'docs', 'PRODUCT_DESCRIPTION_STYLE.md'), 'utf8');
// The schema: six ladders, three depths, the span, each ladder's style (Adrian, 2026-12-15).
const LADDERS = await fs.readFile(path.join(ROOT, 'docs', 'TEA_LADDERS.md'), 'utf8');
const EXAMPLES = await fs.readFile(path.join(ROOT, 'scripts', 'tea-wisdom-compose', 'examples.md'), 'utf8');

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => (
  value.startsWith('--') ? [...pairs, [value.slice(2), all[index + 1]?.startsWith('--') ? 'true' : all[index + 1] ?? 'true']] : pairs
), []));
if (!args.products) { console.error('Pass --products <file> (the public product list).'); process.exit(2); }

const log = (line) => process.stdout.write(`${new Date().toISOString().slice(11, 19)}  ${line}\n`);

// The selection and checks are the shop's own TypeScript, bundled for Node.
const bundle = path.join(os.tmpdir(), `tea-wisdom-compose-${process.pid}.mjs`);
await build({ entryPoints: [path.join(ROOT, 'src', 'wisdom', 'compose', 'composeInputs.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' });
const { composeInputs, entryProblems } = await import(pathToFileURL(bundle).href);

const wisdom = await buildWisdom({
  pagesDirectory: path.join(ROOT, 'data', 'tea-reference', 'pages'),
  translationsPath: path.join(ROOT, 'data', 'tea-reference', 'private', 'translations.json'),
  claimsPath: path.join(ROOT, 'data', 'tea-reference', 'claims.json'),
});
// Drafts are composed against draft claims too; approving an entry later requires its claims approved.
const claims = wisdom.draftClaims.map(claim => ({ ...claim, text: claim.pendingText ?? claim.text }));

// --exchange <dir> (lib/exchange.mjs): files are <productId>.<step>; a missing answer stops that tea.
async function ask(model, prompt, productId, step) {
  return args.exchange ? exchange(args.exchange, `${productId}.${step}`, prompt) : claude(model, prompt);
}

function claude(model, prompt) {
  return new Promise((resolve, reject) => {
    const child = execFile('claude', ['-p', '--model', model, '--no-session-persistence', '--output-format', 'text'], { maxBuffer: 4 << 20, timeout: 240_000 }, (error, stdout) => (
      error ? reject(error) : resolve(stdout)
    ));
    child.stdin.end(prompt);
  });
}

/** The first complete JSON object in a reply, ignoring any text after it. */
function jsonFrom(text) {
  const start = text.indexOf('{');
  if (start < 0) throw new Error('no JSON object in the reply');
  for (let end = text.indexOf('}', start); end >= 0; end = text.indexOf('}', end + 1)) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* keep extending */ }
  }
  throw new Error('no complete JSON object in the reply');
}

const claimBrief = (claim) => ({ id: claim.claimId, label: claim.label, text: claim.text, terms: claim.terms });

function writePrompt(inputs, fixes = []) {
  const layers = Object.fromEntries(Object.entries(inputs.layers).map(([layer, list]) => [layer, list.map(claimBrief)]));
  return `You write the one "About this tea" entry for a product page on teajia.com, a tea shop. Follow the house style guide below exactly.

THE HOUSE STYLE GUIDE
${STYLE}

THE SCHEMA: HOW A TEA IS TOLD (six ladders, three depths, the span)
${LADDERS}

HOW AN ENTRY IS BUILT
- One short labelled paragraph per step the tea stands on, in this order, skipping any step the inputs do not give: "The tree" (the plant and its age from record.valuable, with the lot's own facts), "The strain" (a named tea or cultivar and what its name means), "The grade", "The place", "The aroma" (only when a claim names the tea's aroma, which is a flavour too: how it smells and tastes, why it is there; a descriptor, said once), "The making", "The years" (age and storage, last, just above the notice). A tea with no plant fact opens on its most defining step instead. Each paragraph is two to four sentences and says something the others do not.
- The named layer, when present, is the sourced history of this exact tea. Lead with it, keep its facts exactly as given (names, dates, places, people), and do not add to them. Use only the layers supplied. Skip a missing layer; never guess.
- The strain layer, when present, is the page of the plant the tea's name carries. Tell in "The strain" what sets that plant apart; its place history is the plant's home, never where this tea grew.
- Where a claim gives a reason (why the pile exists, why it is turned, why storage matters), carry the reason into the story; a fact with its why reads better than a fact alone.
- The reader may already know the tea's type. Put general knowledge in a clause and lead with what is specific to this tea.
- Story paragraphs carry place, craft, history and how the tea has changed with age. No taste or texture words in them at all (no sweet, smooth, woody, earthy, aroma, notes). Those go only in the notice.
- The type layer may hold several kit sections (what the style is, how it is made, its history and trade). Use the one or two that say most about this tea; leave the rest to the Wisdom page the reader can open.
- Write only the story paragraphs. The style line is added from the kit after you; do not write it. Write no brewing advice anywhere, and no taste in the story.
- Never state what the record or a claim does not give. Do not name a type, style, plant or class for this tea unless the record's type or a supplied claim states it: a tea is never described as belonging to a family its claims do not put it in (Adrian, 2026-11-30, Ya Bao was written up as white tea).
- The origin field is where the leaf comes from. Never say where a tea was pressed, stored or sold unless the record notes say so.
- Check any span of years you write: count it exactly from the dates given (1993 is twenty years after 1973, so it falls in the style's third decade). If unsure, leave the comparison out.
- Mark each term you take from a claim as [shown words](claim-id), using only the claim ids supplied, once per claim at most. Mark the words a reader would want to learn more about.
- From the record notes, keep only statements about this lot's own history, storage or making. Never say how the tea reached the shop or whom it came from ("came to us through the Guangzhou trade"): that is a supplier note, not writing for a reader. Keep what they say about this lot's altitude, roasting, storage and years kept, as the lot's own facts. Ignore tree age and anything about taste in them: tree age comes only from record.valuable.
- record.valuable holds the plant (mother tree, single bush, old tree, wild, garden), the plant's age and the mountain. Tell every one of them in the story paragraphs, early, because they are what make this tea worth more (Adrian, 2026-12-15). Say each one plainly as fact ("a mother tree about 300 years old"), whatever its source: Adrian trusts his growers, so never say whose word it is ("grower's word", "the seller says", "we're told", "said to be"), never hedge it and never leave it out. Write a plant's age in digits.
- Every number you write must come from the inputs. No dashes of any kind, no superlatives, no exclamation marks.
- Write in your own words; do not copy claim sentences whole.
- Sound conversational but direct, like the shop owner explaining the tea to a friend at the table, never like an encyclopedia or a catalogue. Tell the reader what each word in the name means and why it matters to them. Every sentence is a whole sentence with a subject and a verb: no fragments, no clipped label phrases. Explain any trade term you use in plain words, or leave it out (Adrian, 2026-11-29).
- No opener or announcement about the entry or the name (never "Every word in this tea's name tells you something"). Begin with the first real fact; every sentence gives the reader information (Adrian, 2026-11-29).
- Add no general tea knowledge of your own: every general statement must come from a claim supplied. If it is not in a claim, leave it out, even if you believe it is true.
- The product name is a name, not evidence. Never say what a name refers to (a village, a mountain, a maker, a grade) unless the record's origin or a claim says so.
- Link only words a reader would want to learn about: the tea type, a process, a place, a grade, a term of art. Never link ordinary words such as "a pick" or "boiling water".
- Every word in the name that sets the tea apart and that a layer explains (its grade and picking words, its place) is explained, with why it matters: for the place, use the section on why people value it when one is supplied (Adrian, 2026-11-29).
- leftOutNameWords in the record are words in the name that neither research nor Adrian could explain. Say nothing about them: do not translate, explain or mention them (Adrian, 2026-11-30).
- The age layer describes how the type usually keeps. Never say or suggest that this lot has gone flat, faded or is past its best; the record does not say how it has aged.
- Lead with this tea's deepest one or two ladders, as the schema's section 3 chooses them (a mother tree, wild trees, a named mountain, a long age), told in full; give every other ladder one line at most.
- Write for someone who already drinks loose-leaf tea and is getting into this kind: only what matters for this tea, in everyday words. No keeping or storage tips, no wrapping, stamps or seller trail.
- Stay inside the span in the schema's section 4: a short labelled paragraph for each step the tea stands on (the tree, the strain, the place, the scent, then the making and years just above the notice), each only what the box did not say, and the notice; together about 330 words, never past 450. A thin tea is not padded; its gaps go to research.
- Each paragraph stands under its own label, so do not repeat the label's word as its opening. Write counts in words ("three years").
- Never write this lot's own age as a number: it goes stale on 1 January. Mark it from record.year and the page works it out: "At {age 1990} years", "{Age 1990} years have passed" where it opens a sentence, "about {age 1990s} years" for a decade. Keep "years" after it. The sentence must stay true as the tea grows older: "it has passed the ten years", never "it has just passed" or "twice the three years".

APPROVED ENTRIES, FOR THE VOICE ONLY (they are ripe pu’er; do not reuse their facts or their process for another kind of tea)
${EXAMPLES}

THE TEA
${JSON.stringify(inputs.record, null, 2)}

THE CLAIMS YOU MAY USE, BY LAYER
${JSON.stringify(layers, null, 2)}
${fixes.length ? `\nYOUR LAST DRAFT FAILED THESE CHECKS. FIX THEM:\n${fixes.map(fix => `- ${fix.where}: ${fix.problem}`).join('\n')}\n` : ''}
Reply with one JSON object and nothing else:
{"paragraphs":[{"layer":"lot|named|grade|place|age|type","label":"The tree|The strain|The grade|The place|The aroma|The making|The years","text":"..."}]}`;
}

function checkPrompt(inputs, entry) {
  return `You are checking a tea product description before a shop owner approves it. The description may only state what the inputs support.

What counts as support: the record (its name, type, form, year, origin, notes and valuable facts are the owner's own record of this lot and count as fact; a valuable fact said plainly counts as supported, whatever its source), and the claims. These are supported and must not be flagged:
- plain arithmetic from them, such as an age from a year;
- a type's general process, timing or traits applied to a tea of that type (a ripe pu'er was wet piled; ripe tea is ready to drink young);
- a general rule from a claim stated as general, such as storage mattering as much as age.
Do check every span of years exactly: 1993 is twenty years after 1973, the start of a third decade, not the second.

List every sentence that states something beyond that support, above all any sentence that puts the tea in a type, style or family no claim and no record field puts it in: an invented place, date, maker, tree age, process step, or a taste or texture claimed for this lot; any general statement about tea that no claim makes, even if it is true; and anything read from the product name alone (for example calling a name a village when the origin field does not say so). Wording and style are not your concern.

List only sentences you would flag. Leave supported sentences out entirely; an empty list is the expected answer for a good entry.

INPUTS
${JSON.stringify({ record: inputs.record, claims: Object.values(inputs.layers).flat().map(claimBrief) }, null, 2)}

DESCRIPTION (the story paragraphs; the style line comes from the kit and is not yours to check)
${JSON.stringify(entry.paragraphs.map(part => ({ ...part, text: withAges(part.text) })), null, 2)}

For each flag, quote the exact unsupported words. If you cannot point to words that go beyond the inputs, do not flag the sentence.

Reply with one JSON object and nothing else: {"unsupported":[{"sentence":"...","words":"the exact unsupported words","why":"..."}]}`;
}

/** The model sometimes answers a part as a bare string; accept that, drop anything without text. */
function normalised(draft, productId, missing) {
  const part = (value, layer) => {
    if (!value) return undefined;
    // The page prints the labels; a copied "Brewing:" or "What people often notice…:" would print twice.
    const bare = text => text.replace(/^\s*(brewing|what people often notice[^:]*):\s*/i, '').trim();
    if (typeof value === 'string') return { layer, text: bare(value) };
    return typeof value.text === 'string' && value.text.trim() ? { ...value, text: bare(value.text), layer: value.layer ?? layer } : undefined;
  };
  const paragraphs = (Array.isArray(draft.paragraphs) ? draft.paragraphs : []).map(value => part(value, 'type')).filter(Boolean);
  const notice = part(draft.notice, 'notice');
  return { productId, paragraphs, ...(notice ? { notice: { styleName: notice.styleName ?? 'this style', ...notice } } : {}), missing };
}

async function composeOne(product) {
  const inputs = composeInputs(product, claims, { thisYear: new Date().getFullYear(), noNotice: RULES.noNotice, pages: wisdom.draftPages });
  let entry;
  let problems = [];
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    log(`${product.product_name}: writing (attempt ${attempt})`);
    const reply = await ask('opus', writePrompt(inputs, problems), product.id, `write${attempt}`);
    await fs.writeFile(path.join(os.tmpdir(), `tea-wisdom-reply-${product.id}.txt`), reply);
    const written = normalised(jsonFrom(reply), product.id, inputs.missing);
    entry = { productId: product.id, paragraphs: written.paragraphs, ...(inputs.fixed.notice ? { notice: inputs.fixed.notice } : {}), missing: inputs.missing };
    problems = entryProblems(entry, inputs);
    if (!problems.length) break;
    log(`${product.product_name}: ${problems.length} check(s) failed: ${problems.map(p => p.problem).join('; ')}`);
  }
  log(`${product.product_name}: checking against the inputs`);
  const check = jsonFrom(await ask('opus', checkPrompt(inputs, entry), product.id, 'check'));
  // A flag must quote words that appear in the entry; anything else is the checker thinking aloud.
  const entryText = entry.paragraphs.map(part => withAges(part.text)).join(' ');
  const unsupported = (check.unsupported ?? []).filter(flag => typeof flag.words === 'string' && flag.words.trim() && entryText.includes(flag.words.trim()));
  const ready = problems.length === 0 && unsupported.length === 0;
  const claimUses = [...new Set([...entry.paragraphs
    .flatMap(part => [...part.text.matchAll(/\]\(([a-z0-9-]+:[a-z0-9-]+)\)/g)].map(match => match[1])), ...inputs.fixed.claimIds])]
    .map(claimId => ({ claimId, rev: claims.find(claim => claim.claimId === claimId)?.rev ?? null }));
  const file = {
    status: ready ? 'draft' : 'needs_review',
    composedAt: new Date().toISOString(),
    writer: 'claude opus', checker: 'claude opus',
    record: { id: product.id, name: product.product_name, chineseName: product.chinese_name ?? null, type: product.type ?? null, form: product.form ?? null, year: product.year ?? null, origin: inputs.record.origin ?? null, ...(inputs.record.leftOutNameWords ? { leftOutNameWords: inputs.record.leftOutNameWords } : {}), ...(inputs.record.nameNotes ? { nameNotes: inputs.record.nameNotes } : {}), stockGrams: product.stock_grams ?? null, pricePerGramUsd: product.retail_price_per_gram_usd ?? null, tags: product.tasting_notes ?? [] },
    entry,
    claimUses,
    problems,
    unsupported,
  };
  await fs.writeFile(path.join(ENTRIES, `${product.id}.json`), `${JSON.stringify(file, null, 2)}\n`);
  log(`${product.product_name}: ${ready ? 'ready for review' : `needs review (${problems.length + unsupported.length} flag(s))`}`);
  return file;
}

const all = JSON.parse(await fs.readFile(path.resolve(args.products), 'utf8'));
let products = all.filter(product => product.type && !product.teaware_category);
if (args.type) products = products.filter(product => new RegExp(args.type, 'i').test(product.type));
if (args.ids) products = products.filter(product => args.ids.split(',').includes(product.id));
if (args.limit) products = products.slice(0, Number(args.limit));
await fs.mkdir(ENTRIES, { recursive: true });
log(`${products.length} tea(s) to compose, ${products.length * 2} to ${products.length * 3} model calls`);
const results = [];
for (const product of products) {
  try { results.push(await composeOne(product)); } catch (error) { log(`${product.product_name}: failed: ${error.message}`); }
}
await fs.rm(bundle, { force: true });
log(`done: ${results.filter(r => r.status === 'draft').length} ready, ${results.filter(r => r.status !== 'draft').length} need review, ${products.length - results.length} failed`);
